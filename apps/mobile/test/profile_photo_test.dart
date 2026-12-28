import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:mchango/api/api_client.dart';
import 'package:mchango/services.dart';
import 'package:mchango/storage/key_value_store.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/ui/cycles/declare_screen.dart';
import 'package:mchango/ui/cycles/turn_summary.dart';
import 'package:mchango/ui/profile/member_avatar.dart';
import 'package:mchango/ui/profile/photo_screen.dart';

import 'fake_backend.dart';

// Photo de profil : demandée à l'ouverture, envoyée, puis montrée à la place des initiales.

final pixel = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
);

Widget host(AppServices services, Widget child) =>
    Services(services: services, child: MaterialApp(home: child));

void main() {
  setUpAll(() => initializeDateFormatting('fr'));

  testWidgets("sans photo, l'app la demande avant l'accueil ; « Plus tard » laisse passer", (tester) async {
    final backend = FakeBackend()..on('GET', '/me', (_, _) => {'id': 'u-1', 'photo': null});
    await tester.pumpWidget(host(backend.services(), const PhotoGate(child: Text('Accueil'))));
    await tester.pumpAndSettle();
    expect(find.text('Ajoutez votre photo'), findsOneWidget);
    expect(find.text('Accueil'), findsNothing);

    await tester.scrollUntilVisible(find.byKey(const Key('photo_later')), 200);
    await tester.tap(find.byKey(const Key('photo_later')));
    await tester.pumpAndSettle();
    expect(find.text('Accueil'), findsOneWidget);
  });

  testWidgets("photo retirée par l'équipe : le membre lit pourquoi", (tester) async {
    final backend = FakeBackend()..on('GET', '/me', (_, _) => {'photo': null, 'photoRemoved': 'not_you'});
    await tester.pumpWidget(host(backend.services(), const PhotoGate(child: Text('Accueil'))));
    await tester.pumpAndSettle();
    expect(find.textContaining('elle montre une autre personne'), findsOneWidget);
  });

  testWidgets('avec une photo, ou sans réseau, on arrive directement à l’accueil', (tester) async {
    for (final reply in [
      {'id': 'u-1', 'photo': '/users/u-1/photo?v=abc'},
      error(500, 'panne'),
    ]) {
      final backend = FakeBackend()..on('GET', '/me', (_, _) => reply);
      await tester.pumpWidget(host(backend.services(), PhotoGate(key: UniqueKey(), child: const Text('Accueil'))));
      await tester.pumpAndSettle();
      expect(find.text('Accueil'), findsOneWidget);
    }
  });

  testWidgets('choisir puis enregistrer : la photo part telle quelle', (tester) async {
    late http.Request sent;
    final upload = AppServices(
      client: ApiClient('http://api', client: MockClient((r) async {
        sent = r;
        return http.Response('{"photo":"/users/u-1/photo?v=def"}', 201);
      })),
      store: MemoryKeyValueStore(),
      biometric: FakeBiometric(available: false),
    );
    await tester.pumpWidget(host(upload, Builder(
      builder: (context) => TextButton(
        onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => PhotoScreen(pick: (_) async => pixel))),
        child: const Text('Ouvrir'),
      ),
    )));
    await tester.tap(find.text('Ouvrir'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('save_photo')), findsNothing);
    await tester.tap(find.byKey(const Key('choose_photo')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('photo_preview')), findsOneWidget);
    await tester.tap(find.byKey(const Key('save_photo')));
    await tester.pumpAndSettle();
    expect(sent.url.path, '/me/photo');
    expect(sent.headers['Content-Type'], startsWith('image/png'));
    expect(sent.bodyBytes, pixel);
    expect(upload.photos.mine, '/users/u-1/photo?v=def');
    expect(find.text('Ouvrir'), findsOneWidget);
  });

  testWidgets('le rond montre les initiales, puis la photo du membre', (tester) async {
    final backend = FakeBackend()..on('GET', '/users/u-2/photo', (_, _) => http.Response.bytes(pixel, 200));
    ImageProvider? image() => tester.widget<CircleAvatar>(find.byType(CircleAvatar)).foregroundImage;
    await tester.pumpWidget(host(backend.services(), const MemberAvatar(name: 'Maman Neema', photo: null)));
    expect(find.text('MN'), findsOneWidget);
    expect(image(), isNull);
    await tester.pumpWidget(host(backend.services(), const MemberAvatar(name: 'Maman Neema', photo: '/users/u-2/photo?v=1')));
    await tester.pumpAndSettle();
    expect(image(), isA<MemoryImage>());
  });

  group('on voit la photo de la personne qui reçoit', () {
    const photo = '/users/u-2/photo?v=1';
    const name = 'Fils Kernel Mulumba Kande wa Kabongo';

    /// Petit téléphone : un nom long ne doit rien faire déborder.
    Future<void> showOnSmallPhone(WidgetTester tester, Widget child) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final backend = FakeBackend()..on('GET', '/users/u-2/photo', (_, _) => http.Response.bytes(pixel, 200));
      await tester.pumpWidget(host(backend.services(), child));
      await tester.pumpAndSettle();
    }

    void expectPhoto(WidgetTester tester) {
      expect(tester.widget<MemberAvatar>(find.byType(MemberAvatar)).photo, photo);
      expect(tester.widget<CircleAvatar>(find.byType(CircleAvatar)).foregroundImage, isA<MemoryImage>());
      expect(tester.takeException(), isNull);
    }

    testWidgets('sur la carte du tour en cours', (tester) async {
      final group = Group.fromJson({
        'id': 'g-1', 'name': 'Famille', 'currency': 'USD', 'contributionAmountMinor': 2000, 'frequency': 'weekly',
        'startDate': '2026-12-31', 'status': 'active', 'maxMembers': 3, 'turnOrderMode': 'draw', 'drawSeed': null,
        'myRole': 'member', 'memberCount': 1,
        'members': [
          {'membershipId': 'm-2', 'userId': 'u-2', 'fullName': name, 'phone': '+243990000002', 'role': 'member', 'turnOrder': 1, 'photo': photo},
        ],
      });
      final cycle = CycleDetail.fromJson({
        'myMembershipId': 'm-1', 'cycleNumber': 1, 'dueDate': '2026-12-31', 'status': 'open',
        'beneficiaryMembershipId': 'm-2',
        'payers': [
          for (var i = 0; i < 14; i++)
            {'membershipId': 'p-$i', 'fullName': 'P', 'status': i < 3 ? 'confirmed' : 'expected', 'decisions': <Object>[]},
        ],
      });
      await showOnSmallPhone(
        tester,
        Scaffold(
          body: ListView(
            children: [TurnSummary(group: group, cycle: cycle, beneficiary: group.members.single)],
          ),
        ),
      );
      expect(find.text('Payé : 3 · À vérifier : 0 · En attente : 11'), findsOneWidget);
      expectPhoto(tester);
    });

    testWidgets("sur l'écran « J'ai payé », avant de déclarer", (tester) async {
      final group = Group.fromJson({
        'id': 'g-1', 'name': 'Famille', 'currency': 'USD', 'contributionAmountMinor': 2000, 'frequency': 'weekly',
        'startDate': '2026-12-31', 'status': 'active', 'maxMembers': 3, 'turnOrderMode': 'draw', 'drawSeed': null,
        'myRole': 'member', 'memberCount': 1,
        'members': [
          {'membershipId': 'm-2', 'userId': 'u-2', 'fullName': name, 'phone': '+243990000002', 'role': 'member', 'turnOrder': 1, 'photo': photo},
        ],
      });
      await showOnSmallPhone(tester, DeclareScreen(group: group, cycleNumber: 1, beneficiary: group.members.single));
      expectPhoto(tester);
    });
  });
}
