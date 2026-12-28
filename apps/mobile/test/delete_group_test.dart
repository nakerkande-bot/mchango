import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/services.dart';
import 'package:mchango/ui/groups/group_screen.dart';

import 'fake_backend.dart';
import 'relaunch_test.dart' as fixtures;

/// Supprimer une tontine avant tout paiement (spec/suppression.md).
void main() {
  setUpAll(() => initializeDateFormatting('fr_FR'));

  FakeBackend backend({required bool canDelete, String role = 'president', String status = 'active'}) => FakeBackend()
    ..on('GET', '/groups/g-1', (_, _) => {...fixtures.group('g-1', status, role: role), 'canDelete': canDelete})
    ..on('GET', '/groups/g-1/cycles', (_, _) => {
      'myMembershipId': 'm-1',
      'cycles': [for (var i = 1; i <= 3; i++) fixtures.cycle(i, i == 1 ? 'open' : 'upcoming', confirmed: 0)],
    })
    ..on('POST', '/groups/g-1/delete', (_, _) => {'deleted': true});

  Future<void> openGroup(WidgetTester tester, FakeBackend backend) async {
    tester.view.physicalSize = const Size(1080, 3200);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      Services(
        services: backend.services(),
        child: MaterialApp(
          home: Builder(
            builder: (context) => TextButton(
              onPressed: () => Navigator.push<void>(
                context,
                MaterialPageRoute(builder: (_) => const GroupScreen(groupId: 'g-1')),
              ),
              child: const Text('mes tontines'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('mes tontines'));
    await tester.pumpAndSettle();
  }

  Future<void> openInfos(WidgetTester tester, FakeBackend backend) async {
    await openGroup(tester, backend);
    await tester.tap(find.text('Infos'));
    await tester.pumpAndSettle();
  }

  testWidgets("le président supprime après confirmation, l'écran se ferme", (tester) async {
    final b = backend(canDelete: true);
    await openInfos(tester, b);

    await tester.tap(find.byKey(const Key('delete_group')));
    await tester.pumpAndSettle();
    expect(find.text('Supprimer « Kwetu » ?'), findsOneWidget);
    await tester.tap(find.text('Annuler'));
    await tester.pumpAndSettle();
    expect(b.bodiesOf('POST', '/groups/g-1/delete'), isEmpty);

    await tester.tap(find.byKey(const Key('delete_group')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('confirm_delete')));
    await tester.pumpAndSettle();
    expect(b.bodiesOf('POST', '/groups/g-1/delete'), hasLength(1));
    expect(find.text('mes tontines'), findsOneWidget);
  });

  testWidgets('en préparation : le bouton est dès le premier onglet, pour le président seulement', (tester) async {
    final b = backend(canDelete: true, status: 'draft');
    await openGroup(tester, b);
    await tester.tap(find.byKey(const Key('delete_draft')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('confirm_delete')));
    await tester.pumpAndSettle();
    expect(b.bodiesOf('POST', '/groups/g-1/delete'), hasLength(1));

    await tester.pumpWidget(const SizedBox());
    await openGroup(tester, backend(canDelete: false, role: 'member', status: 'draft'));
    expect(find.byKey(const Key('delete_draft')), findsNothing);
  });

  testWidgets('paiement déclaré : le président lit pourquoi, sans bouton', (tester) async {
    await openInfos(tester, backend(canDelete: false));
    expect(find.byKey(const Key('delete_group')), findsNothing);
    expect(find.byKey(const Key('delete_blocked')), findsOneWidget);
  });

  testWidgets('un membre ne voit ni le bouton ni l\'explication', (tester) async {
    await openInfos(tester, backend(canDelete: false, role: 'member'));
    expect(find.byKey(const Key('delete_group')), findsNothing);
    expect(find.byKey(const Key('delete_blocked')), findsNothing);
  });
}
