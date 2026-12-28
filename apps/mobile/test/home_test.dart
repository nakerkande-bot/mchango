import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/services.dart';
import 'package:mchango/ui/app_icons.dart';
import 'package:mchango/ui/home/home_groups.dart';
import 'package:mchango/ui/carnet/carnet_screen.dart';
import 'package:mchango/ui/home/main_shell.dart';
import 'package:mchango/ui/home/my_groups_screen.dart';
import 'package:mchango/ui/home/home_widgets.dart';
import 'package:mchango/ui/wide_frame.dart';

import 'fake_backend.dart';

// L'accueil reste léger : la prochaine chose à faire, trois tontines, trois raccourcis. Le menu du bas
// mène au reste, toujours au même endroit.

Map<String, Object?> tontine(int n, {String status = 'active', String role = 'member', String name = 'Famille'}) => {
  'id': 'g-$n', 'name': name, 'currency': 'USD', 'contributionAmountMinor': 3000, 'frequency': 'weekly',
  'startDate': '2026-12-31', 'status': status, 'maxMembers': 5, 'turnOrderMode': 'draw', 'drawSeed': null,
  'myRole': role, 'memberCount': 3,
};

Map<String, Object?> total(String currency, int paid, int received) => {
  'currency': currency, 'paidMinor': paid, 'receivedMinor': received,
};

Future<void> showHome(
  WidgetTester tester,
  List<Object> groups,
  List<Object> totals, {
  List<Object> waiting = const [],
  List<Object> upcoming = const [],
  Map<String, Object?> mine = const {},
  Widget screen = const MainShell(),
}) async {
  tester.view.physicalSize = const Size(360, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final backend = FakeBackend()
    ..on('GET', '/groups', (_, _) => groups)
    ..on('GET', '/me/payments-to-verify', (_, _) => waiting)
    ..on('GET', '/me/carnet', (_, _) => {
      'totals': totals,
      'upcoming': upcoming,
      'groups': [
        {
          'groupId': 'g-1', 'name': 'Famille', 'status': 'active', 'currency': 'USD', 'contributionAmountMinor': 3000,
          'frequency': 'weekly', 'myTurn': null, 'paidCount': 0, 'paidMinor': 0, 'receivedCount': 0,
          'receivedMinor': 0, 'pendingCount': 0, ...mine,
        },
      ],
    });
  final app = MaterialApp(theme: ThemeData(fontFamily: 'PlusJakartaSans'), navigatorObservers: [MainShell.routes], home: screen);
  await tester.pumpWidget(Services(services: backend.services(), child: app));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() async {
    await initializeDateFormatting('fr_FR');
    // La vraie police : celle des tests est bien plus large et fausserait les hauteurs
    await (FontLoader('PlusJakartaSans')..addFont(rootBundle.load('assets/fonts/PlusJakartaSans.ttf'))).load();
  });

  testWidgets('carnet vide : une phrase, pas de zéros', (tester) async {
    await showHome(tester, [tontine(1)], [total('CDF', 0, 0), total('USD', 0, 0)], screen: const CarnetScreen());
    expect(find.text("Aucun paiement confirmé pour l'instant."), findsOneWidget);
    expect(find.text("J'ai versé"), findsNothing);
  });

  testWidgets('carnet : une devise sans mouvement ne prend pas de place', (tester) async {
    await showHome(tester, [tontine(1)], [total('CDF', 0, 0), total('USD', 3000, 0)], screen: const CarnetScreen());
    expect(find.text("J'ai versé"), findsOneWidget);
    expect(find.text('30,00 \$'), findsOneWidget);
    expect(find.text('0 FC'), findsNothing);
  });

  testWidgets('tontine : une carte basse, avec le statut et l\'étoile du président', (tester) async {
    await showHome(tester, [
      tontine(1, role: 'president'),
      tontine(2, status: 'draft', name: 'Les mamans du marché de la Kenya'),
    ], []);
    final cards = find.byType(GroupCard);
    expect(cards, findsNWidgets(2));
    expect(tester.getSize(cards.first).height, lessThan(100));
    expect(find.descendant(of: cards.first, matching: find.text('En cours')), findsOneWidget);
    expect(find.descendant(of: cards.first, matching: find.byIcon(AppIcons.starFill)), findsOneWidget);
    expect(find.descendant(of: cards.last, matching: find.byIcon(AppIcons.starFill)), findsNothing);
    expect(tester.takeException(), isNull, reason: 'un nom long tient sur un petit téléphone');
  });

  testWidgets('tri par statut : seulement à partir de quatre tontines', (tester) async {
    final three = [tontine(1), tontine(2), tontine(3, status: 'draft')];
    await showHome(tester, three, [], screen: const MyGroupsScreen());
    expect(find.byType(GroupStatusFilter), findsNothing);
    await tester.pumpWidget(const SizedBox());
    await showHome(tester, [...three, tontine(4)], [], screen: const MyGroupsScreen());
    expect(find.byType(GroupStatusFilter), findsOneWidget);
    await tester.ensureVisible(find.byKey(const Key('filter_draft')));
    await tester.tap(find.byKey(const Key('filter_draft')));
    await tester.pumpAndSettle();
    expect(find.byType(GroupCard), findsOneWidget);
  });

  testWidgets('tontine en cours : combien ont payé, et quand vient mon tour', (tester) async {
    await showHome(tester, [tontine(1)], [], mine: {
      'myTurn': {'cycleNumber': 2, 'dueDate': '2027-01-11', 'status': 'upcoming'},
      'openTurn': {'cycleNumber': 1, 'confirmedCount': 1, 'expectedCount': 3},
    });
    expect(find.text('1 sur 3'), findsOneWidget);
    expect(find.text('ont payé'), findsOneWidget);
    expect(find.text('Mon tour : 11 janvier'), findsOneWidget);
  });

  testWidgets('accueil : trois tontines au plus, « Tout voir » mène aux autres', (tester) async {
    await showHome(tester, [for (var i = 1; i <= 5; i++) tontine(i)], []);
    expect(find.byType(GroupCard), findsNWidgets(3));
    final shortcuts = find.byType(HomeShortcut);
    expect(shortcuts, findsNWidgets(3));
    expect({for (var i = 0; i < 3; i++) tester.getTopLeft(shortcuts.at(i)).dy}, hasLength(1));
    await tester.tap(find.byKey(const Key('all_groups')));
    await tester.pumpAndSettle();
    expect(find.byType(GroupCard), findsNWidgets(5));
  });

  testWidgets('menu du bas : cinq pages, et « retour » ramène à l\'accueil', (tester) async {
    await showHome(tester, [tontine(1)], []);
    for (final (tab, title) in [
      ('groups', 'Mes tontines'),
      ('verify', "Aucun paiement n'attend votre réponse."),
      ('carnet', 'Mon carnet'),
      ('me', 'Se déconnecter de ce téléphone'),
    ]) {
      await tester.tap(find.byKey(Key('tab_$tab')));
      await tester.pumpAndSettle();
      expect(find.text(title), findsOneWidget, reason: tab);
      expect(tester.getSize(find.byKey(Key('tab_$tab'))).height, greaterThanOrEqualTo(48));
    }
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Bonjour'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('se déconnecter : on demande d\'abord', (tester) async {
    await showHome(tester, [], []);
    await tester.tap(find.byKey(const Key('tab_me')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('menu_forget')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('confirm_forget')), findsOneWidget);
    await tester.tap(find.text('Annuler'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('menu_forget')), findsOneWidget);
  });

  testWidgets('prochain paiement : le montant en grand, à qui et quand', (tester) async {
    await showHome(tester, [tontine(1)], [], upcoming: [
      {
        'kind': 'pay', 'groupId': 'g-1', 'groupName': 'Famille', 'cycleNumber': 1, 'dueDate': '2026-12-31',
        'amountMinor': 3000, 'currency': 'USD', 'counterpart': 'Mama Neema', 'late': false,
      },
    ]);
    expect(find.text('À payer avant le jeudi 31 décembre'), findsOneWidget);
    expect(find.text('À Mama Neema'), findsOneWidget);
    expect(find.text('30,00\u00A0\$'), findsOneWidget);
    expect(find.descendant(of: find.byKey(const Key('next_step')), matching: find.text("J'ai payé")), findsOneWidget);
  });

  testWidgets('barre du bas d\'Android : le contenu s\'arrête au-dessus', (tester) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    tester.view.padding = const FakeViewPadding(bottom: 48);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        builder: (_, child) => WideFrame(child: child!),
        home: const Scaffold(body: SizedBox.expand(key: Key('page'))),
      ),
    );
    expect(tester.getBottomLeft(find.byKey(const Key('page'))).dy, 752);
  });
}
