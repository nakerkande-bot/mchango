import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/auth/local_pin.dart';
import 'package:mchango/services.dart';
import 'package:mchango/storage/key_value_store.dart';
import 'package:mchango/ui/groups/create_group_screen.dart';
import 'package:mchango/ui/groups/edit_group_screen.dart';
import 'package:mchango/ui/groups/group_screen.dart';
import 'package:mchango/ui/groups/join_group_screen.dart';
import 'package:mchango/util/collection.dart';

import 'fake_backend.dart';
import 'terms_test.dart' show groupJson;

const _airtel = {'id': 'a-1', 'operator': 'airtel', 'phone': '+243990000011', 'holderName': 'Furaha Mbuyi'};
const _mpesa = {'id': 'a-2', 'operator': 'mpesa', 'phone': '+243810000012', 'holderName': 'Furaha M.'};
const _risk = "L'argent passe par Mama Furaha. S'il ne le remet pas, Mchango ne peut pas le rembourser.";
const _duty =
    "L'argent passera par vous. Vous devrez le remettre à chaque tour, et tout le groupe verra si c'est fait.";

/// La tontine vue par [me] (m-1 : la présidente) : le serveur cache le numéro des autres membres.
Map<String, Object?> collected({
  String me = 'm-2',
  List<Map<String, Object?>> accounts = const [_airtel, _mpesa],
  List<String> signedBy = const [],
}) {
  final json = groupJson(signedBy: signedBy);
  return {
    ...json,
    'myRole': me == 'm-1' ? 'president' : 'member',
    'payoutMode': 'president',
    'collectionAccounts': accounts,
    'members': [
      for (final m in json['members']! as List)
        {...(m as Map).cast<String, Object?>(), if (m['membershipId'] != me) 'phone': null},
    ],
    'terms': {...(json['terms']! as Map).cast<String, Object?>(), 'ready': accounts.isNotEmpty},
  };
}

void main() {
  setUpAll(() => initializeDateFormatting('fr_FR'));

  void tall(WidgetTester tester) {
    tester.view.physicalSize = const Size(1080, 4200);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
  }

  Future<void> tap(WidgetTester tester, String key) async {
    await tester.ensureVisible(find.byKey(Key(key)));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(Key(key)));
    await tester.pumpAndSettle();
  }

  Future<void> number(WidgetTester tester, int i, String phone, String holder) async {
    await tester.enterText(find.byKey(Key('number_phone_$i')), phone);
    await tester.enterText(find.byKey(Key('number_holder_$i')), holder);
  }

  Future<FakeBackend> show(WidgetTester tester, Widget screen, Map<String, Object?> json, {String user = 'u-2'}) async {
    tall(tester);
    final backend = FakeBackend()
      ..on('GET', '/groups/g-1', (_, _) => json)
      ..on('POST', '/groups', (_, _) => json)
      ..on('PATCH', '/groups/g-1', (_, _) => json)
      ..on('POST', '/groups/preview', (_, _) => json);
    final store = MemoryKeyValueStore();
    await tester.runAsync(() async => store.data['pin_hash'] = await LocalPin.hash('482915'));
    final services = backend.services(store)..auth.userId = user;
    await tester.pumpWidget(Services(services: services, child: MaterialApp(home: screen)));
    await tester.pumpAndSettle();
    return backend;
  }

  /// Nouvelle tontine, jusqu'à la question « À qui va l'argent ? ».
  Future<FakeBackend> askWho(WidgetTester tester) async {
    final backend = await show(tester, const CreateGroupScreen(), collected(me: 'm-1'), user: 'u-1');
    await tester.enterText(find.byKey(const Key('group_name')), 'Kwetu');
    await tap(tester, 'next');
    await tester.enterText(find.byKey(const Key('group_amount')), '20000');
    await tap(tester, 'next');
    await tap(tester, 'next');
    expect(find.text("À qui va l'argent ?"), findsOneWidget);
    return backend;
  }

  test('numéro : mêmes écritures acceptées que le serveur', () {
    for (final ok in ['0990000011', '990000011', '243990000011', '00243990000011', '+243 99 000 0011']) {
      expect(normalizePhone(ok), '+243990000011', reason: ok);
    }
    for (final bad in ['', '099', '0190000011', '+33612345678', '09900000111']) {
      expect(normalizePhone(bad), isNull, reason: bad);
    }
  });

  testWidgets('sans rien toucher : paiement direct, aucun numéro demandé ni envoyé', (tester) async {
    final backend = await askWho(tester);
    expect(find.byKey(const Key('number_phone_0')), findsNothing);
    await tap(tester, 'next');
    await tester.tap(find.text('Créer la tontine'));
    await tester.pumpAndSettle();
    final sent = backend.bodiesOf('POST', '/groups').single;
    expect(sent['payoutMode'], 'direct_to_beneficiary');
    expect(sent.containsKey('collectionAccounts'), isFalse);
  });

  testWidgets('le président collecte : averti, puis son numéro part au format international', (tester) async {
    final backend = await askWho(tester);
    await tap(tester, 'payout_president');
    expect(find.text(_duty), findsOneWidget);
    await number(tester, 0, '081 000 00 12', ' Furaha M. ');
    await tap(tester, 'next');
    expect(find.textContaining('Chaque membre paie sur votre numéro'), findsOneWidget);
    await tester.tap(find.text('Créer la tontine'));
    await tester.pumpAndSettle();
    final sent = backend.bodiesOf('POST', '/groups').single;
    expect(sent['payoutMode'], 'president');
    expect(sent['collectionAccounts'], [
      {'operator': 'mpesa', 'phone': '+243810000012', 'holderName': 'Furaha M.'},
    ]);
  });

  testWidgets('numéro faux, nom vide, même opérateur, même numéro : on reste sur la question', (tester) async {
    final backend = await askWho(tester);
    await tap(tester, 'payout_president');
    await tap(tester, 'next');
    expect(find.text("Ce numéro n'est pas correct. Exemple : 099 123 4567."), findsOneWidget);
    expect(find.text('Écrivez le nom inscrit sur le compte.'), findsOneWidget);

    await number(tester, 0, '0990000011', 'Furaha');
    await tap(tester, 'add_number');
    await number(tester, 1, '+243990000011', 'Furaha');
    await tap(tester, 'next');
    expect(find.text('Les deux numéros doivent être différents.'), findsOneWidget);

    await number(tester, 1, '0810000012', 'Furaha');
    await tap(tester, 'number_operator_1');
    await tester.tap(find.text('M-Pesa').last);
    await tester.pumpAndSettle();
    await tap(tester, 'next');
    expect(find.text('Choisissez un autre opérateur que le premier.'), findsOneWidget);
    expect(find.text('4 sur 5'), findsOneWidget);

    // Un seul numéro suffit
    await tap(tester, 'remove_number');
    await tap(tester, 'next');
    expect(find.text('5 sur 5'), findsOneWidget);
    expect(backend.bodiesOf('POST', '/groups'), isEmpty);
  });

  testWidgets('avant de rejoindre : numéros masqués et risque annoncé', (tester) async {
    await show(tester, const JoinGroupScreen(), {
      ...collected(),
      'memberCount': 3,
      'presidentName': 'Mama Furaha',
      'collectionAccounts': [
        {'operator': 'airtel', 'phone': '+24399*****11'},
      ],
    });
    await tester.enterText(find.byKey(const Key('invite_code')), 'K7MP-Q2XW');
    await tester.tap(find.text('Voir la tontine'));
    await tester.pumpAndSettle();
    expect(find.text('+24399*****11'), findsOneWidget);
    expect(find.textContaining('Au nom de'), findsNothing);
    expect(find.text(_risk), findsOneWidget);
    expect(find.textContaining('paie directement le bénéficiaire'), findsNothing);
  });

  testWidgets('un membre voit numéros, noms et risque avant de signer', (tester) async {
    await show(tester, const GroupScreen(groupId: 'g-1'), collected());
    await tap(tester, 'sign_terms');
    expect(find.text('Airtel Money'), findsOneWidget);
    expect(find.text('+243990000011'), findsOneWidget);
    expect(find.text('Au nom de Furaha Mbuyi'), findsOneWidget);
    expect(find.text('+243810000012'), findsOneWidget);
    expect(find.text(_risk), findsOneWidget);
    expect(
      tester.getTopLeft(find.text(_risk)).dy,
      lessThan(tester.getTopLeft(find.text('Cotisation par tour')).dy),
      reason: 'le risque se lit en premier, même sur un petit écran',
    );
    expect(find.textContaining('sur le numéro du président'), findsOneWidget);
    expect(find.textContaining('directement au bénéficiaire'), findsNothing);
  });

  testWidgets('le président signe son propre engagement : tout remettre', (tester) async {
    await show(tester, const GroupScreen(groupId: 'g-1'), collected(me: 'm-1'), user: 'u-1');
    await tap(tester, 'sign_terms');
    expect(find.text(_duty), findsOneWidget);
    expect(find.textContaining("Je m'engage à remettre à chaque tour toute la somme"), findsOneWidget);
    expect(find.text(_risk), findsNothing);
  });

  testWidgets('paiement direct : ni numéro ni avertissement dans le règlement', (tester) async {
    await show(tester, const GroupScreen(groupId: 'g-1'), groupJson(signedBy: const []));
    await tap(tester, 'sign_terms');
    expect(find.byKey(const Key('collection_warning')), findsNothing);
    expect(find.textContaining('directement au bénéficiaire'), findsOneWidget);
  });

  testWidgets('tontine relancée sans numéro : personne ne signe, chacun sait pourquoi', (tester) async {
    await show(tester, const GroupScreen(groupId: 'g-1'), collected(accounts: const []));
    expect(find.byKey(const Key('sign_terms')), findsNothing);
    expect(
      find.text('Le règlement pourra être signé quand le président aura donné son numéro Mobile Money.'),
      findsOneWidget,
    );

    await tester.pumpWidget(const SizedBox());
    await show(tester, const GroupScreen(groupId: 'g-1'), collected(me: 'm-1', accounts: const []), user: 'u-1');
    expect(find.byKey(const Key('sign_terms')), findsNothing);
    expect(find.textContaining('sans lui, personne ne peut signer'), findsOneWidget);
    expect(find.textContaining('Pour démarrer : donnez votre numéro'), findsOneWidget);
  });

  testWidgets('les membres au numéro caché s\'affichent quand même', (tester) async {
    await show(tester, const GroupScreen(groupId: 'g-1'), collected());
    await tester.tap(find.text('Membres').first);
    await tester.pumpAndSettle();
    expect(find.text('Mama Neema'), findsWidgets);
    expect(find.textContaining('null'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('modifier : les numéros sont déjà là ; revenir au paiement direct les retire', (tester) async {
    final json = collected(me: 'm-1');
    final backend = await show(
      tester,
      EditGroupScreen(group: Group.fromJson({...json, 'startDate': '2030-01-10'})),
      json,
      user: 'u-1',
    );
    expect(find.text('+243990000011'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('number_phone_0')), '123');
    await tester.ensureVisible(find.text('Enregistrer'));
    await tester.tap(find.text('Enregistrer'));
    await tester.pumpAndSettle();
    expect(backend.bodiesOf('PATCH', '/groups/g-1'), isEmpty, reason: 'numéro faux : rien ne part');

    await tap(tester, 'payout_direct_to_beneficiary');
    await tester.ensureVisible(find.text('Enregistrer'));
    await tester.tap(find.text('Enregistrer'));
    await tester.pumpAndSettle();
    final sent = backend.bodiesOf('PATCH', '/groups/g-1').single;
    expect(sent['payoutMode'], 'direct_to_beneficiary');
    expect(sent.containsKey('collectionAccounts'), isFalse);
  });
}
