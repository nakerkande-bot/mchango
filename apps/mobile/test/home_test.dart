import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/services.dart';
import 'package:mchango/ui/app_icons.dart';
import 'package:mchango/ui/home/home_groups.dart';
import 'package:mchango/ui/home/home_screen.dart';
import 'package:mchango/ui/home/home_widgets.dart';
import 'package:mchango/ui/wide_frame.dart';

import 'fake_backend.dart';

// L'accueil reste léger : un seul bloc pour le carnet, une ligne par tontine.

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
          'receivedMinor': 0, 'pendingCount': 0,
        },
      ],
    });
  final app = MaterialApp(theme: ThemeData(fontFamily: 'PlusJakartaSans'), home: const HomeScreen());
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
    await showHome(tester, [tontine(1)], [total('CDF', 0, 0), total('USD', 0, 0)]);
    expect(find.text("Aucun paiement confirmé pour l'instant."), findsOneWidget);
    expect(find.text("J'ai versé"), findsNothing);
  });

  testWidgets('carnet : une devise sans mouvement ne prend pas de place', (tester) async {
    await showHome(tester, [tontine(1)], [total('CDF', 0, 0), total('USD', 3000, 0)]);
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
    expect(tester.getSize(cards.first).height, lessThan(90));
    expect(find.descendant(of: cards.first, matching: find.text('En cours')), findsOneWidget);
    expect(find.descendant(of: cards.first, matching: find.byIcon(AppIcons.starFill)), findsOneWidget);
    expect(find.descendant(of: cards.last, matching: find.byIcon(AppIcons.starFill)), findsNothing);
    expect(tester.takeException(), isNull, reason: 'un nom long tient sur un petit téléphone');
  });

  testWidgets('tri par statut : seulement à partir de quatre tontines', (tester) async {
    final three = [tontine(1), tontine(2), tontine(3, status: 'draft')];
    await showHome(tester, three, []);
    expect(find.byType(GroupStatusFilter), findsNothing);
    await tester.pumpWidget(const SizedBox());
    await showHome(tester, [...three, tontine(4)], []);
    expect(find.byType(GroupStatusFilter), findsOneWidget);
    await tester.ensureVisible(find.byKey(const Key('filter_draft')));
    await tester.tap(find.byKey(const Key('filter_draft')));
    await tester.pumpAndSettle();
    expect(find.byType(GroupCard), findsOneWidget);
  });

  testWidgets('raccourcis : quatre sur une ligne, « À vérifier » toujours là, sans bandeau si rien n\'attend', (tester) async {
    await showHome(tester, [tontine(1)], []);
    final shortcuts = find.byType(HomeShortcut);
    expect(shortcuts, findsNWidgets(4));
    expect({for (var i = 0; i < 4; i++) tester.getTopLeft(shortcuts.at(i)).dy}, hasLength(1));
    expect(find.byKey(const Key('open_to_verify')), findsOneWidget);
    expect(find.byKey(const Key('to_verify_banner')), findsNothing);
  });

  testWidgets('prochain paiement : le montant en grand, à qui et quand', (tester) async {
    await showHome(tester, [tontine(1)], [], upcoming: [
      {
        'kind': 'pay', 'groupId': 'g-1', 'groupName': 'Famille', 'cycleNumber': 1, 'dueDate': '2026-12-31',
        'amountMinor': 3000, 'currency': 'USD', 'counterpart': 'Mama Neema', 'late': false,
      },
    ]);
    expect(find.text('À payer à Mama Neema'), findsOneWidget);
    expect(find.text('30,00\u00A0\$'), findsOneWidget);
    expect(find.text('Famille · le 31/12/2026'), findsOneWidget);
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
