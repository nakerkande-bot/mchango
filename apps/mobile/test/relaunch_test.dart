import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:mchango/services.dart';
import 'package:mchango/ui/groups/group_screen.dart';

import 'fake_backend.dart';

Map<String, Object?> group(String id, String status, {String role = 'president', bool relaunched = false}) => {
  'id': id,
  'name': 'Kwetu',
  'currency': 'CDF',
  'contributionAmountMinor': 20000,
  'frequency': 'weekly',
  'startDate': '2026-11-02',
  'status': status,
  'maxMembers': 10,
  'turnOrderMode': 'chosen',
  'drawSeed': null,
  'myRole': role,
  'memberCount': 3,
  'relaunched': relaunched,
  'nextGroupId': relaunched ? 'g-2' : null,
  'members': [
    for (final (i, name) in ['Mama Furaha', 'Papa Jean', 'Mama Neema'].indexed)
      {
        'membershipId': 'm-${i + 1}',
        'userId': 'u-${i + 1}',
        'fullName': name,
        'phone': '+24399000000$i',
        'role': i == 0 ? 'president' : 'member',
        'turnOrder': i + 1,
      },
  ],
};

Map<String, Object?> cycle(int n, String status, {int confirmed = 2}) => {
  'cycleNumber': n,
  'dueDate': '2026-11-0$n',
  'status': status,
  'beneficiary': {'membershipId': 'm-$n', 'fullName': 'Membre $n', 'goal': null},
  'confirmedCount': confirmed,
  'declaredCount': confirmed,
  'expectedCount': 2,
};

Map<String, Object?> payer(int n, String name, String status) => {
  'membershipId': 'm-$n',
  'fullName': name,
  'status': status,
  'contribution': null,
  'decisions': <Object>[],
};

Future<void> open(WidgetTester tester, FakeBackend backend) async {
  tester.view.physicalSize = const Size(1080, 3200);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    Services(services: backend.services(), child: const MaterialApp(home: GroupScreen(groupId: 'g-1'))),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() => initializeDateFormatting('fr_FR'));

  testWidgets('tontine terminée : le président relance sans un membre, le nouveau cycle s\'ouvre', (tester) async {
    var done = false;
    final backend = FakeBackend()
      ..on('GET', '/groups/g-1', (_, _) => group('g-1', 'closed', relaunched: done))
      ..on('GET', '/groups/g-1/cycles', (_, _) => {
        'myMembershipId': 'm-1',
        'cycles': [for (var i = 1; i <= 3; i++) cycle(i, 'completed')],
      })
      ..on('GET', '/groups/g-1/swaps', (_, _) => <Object>[])
      ..on('POST', '/groups/g-1/relaunch', (_, _) {
        done = true;
        return {'id': 'g-2'};
      })
      ..on('GET', '/groups/g-2', (_, _) => group('g-2', 'draft'));
    await open(tester, backend);

    await tester.tap(find.byKey(const Key('relaunch')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('keep_m-2')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('confirm_relaunch')));
    await tester.pumpAndSettle();

    final body = backend.bodiesOf('POST', '/groups/g-1/relaunch').single as Map;
    expect(body['membershipIds'], ['m-1', 'm-3']);
    expect(body['startDate'], matches(RegExp(r'^\d{4}-\d{2}-\d{2}$')));
    expect(find.byKey(const Key('start_checklist')), findsOneWidget, reason: 'la nouvelle tontine, en préparation');

    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('relaunch')), findsNothing);
    expect(find.byKey(const Key('open_next_group')), findsOneWidget);
  });

  testWidgets('le point : les noms pour le président, jamais dans le texte à partager', (tester) async {
    final backend = FakeBackend()
      ..on('GET', '/groups/g-1', (_, _) => group('g-1', 'active'))
      ..on('GET', '/groups/g-1/cycles', (_, _) => {
        'myMembershipId': 'm-1',
        'cycles': [cycle(1, 'open', confirmed: 1), cycle(2, 'upcoming', confirmed: 0), cycle(3, 'upcoming', confirmed: 0)],
      })
      ..on('GET', '/groups/g-1/swaps', (_, _) => <Object>[])
      ..on('GET', '/groups/g-1/cycles/1', (_, _) => {
        'myMembershipId': 'm-1',
        'cycleNumber': 1,
        'dueDate': '2026-11-01',
        'status': 'open',
        'beneficiaryMembershipId': 'm-1',
        'payers': [payer(2, 'Papa Jean', 'late'), payer(3, 'Mama Neema', 'confirmed')],
      });
    await open(tester, backend);
    await tester.tap(find.byKey(const Key('group_menu')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('round_summary')));
    await tester.pumpAndSettle();

    expect(find.descendant(of: find.byKey(const Key('summary_late')), matching: find.text('Papa Jean')), findsOneWidget);
    final public = tester.widget<Text>(find.byKey(const Key('summary_public'))).data!;
    expect(public, contains('Payé : 1 sur 2'));
    expect(public, contains('20 000 FC'));
    expect(public, isNot(contains('Papa Jean')));
    expect(public.toLowerCase(), isNot(contains('retard')));
  });

  testWidgets('échange : la compensation doit être décrite, puis part avec la demande', (tester) async {
    final backend = FakeBackend()
      ..on('GET', '/groups/g-1', (_, _) => group('g-1', 'active', role: 'member'))
      ..on('GET', '/groups/g-1/cycles', (_, _) => {
        'myMembershipId': 'm-2',
        'cycles': [for (var i = 1; i <= 3; i++) cycle(i, i == 1 ? 'open' : 'upcoming', confirmed: 0)],
      })
      ..on('GET', '/groups/g-1/swaps', (_, _) => <Object>[])
      ..on('POST', '/groups/g-1/swaps', (_, _) => {
        'id': 's-1',
        'requester': {'membershipId': 'm-2', 'fullName': 'Papa Jean'},
        'target': {'membershipId': 'm-3', 'fullName': 'Mama Neema'},
        'requesterCycleNumber': 2,
        'targetCycleNumber': 3,
        'status': 'pending',
        'expiresAt': '2026-11-24T08:00:00.000Z',
      });
    await open(tester, backend);
    await tester.tap(find.byKey(const Key('group_menu')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('round_summary')), findsNothing, reason: 'réservé au président');
    await tester.tapAt(const Offset(5, 5));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('part_2')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('request_swap')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('compensation_gift')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('swap_with_3')));
    await tester.pumpAndSettle();
    expect(find.text('Écrivez ce que vous donnez.'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('compensation_note')), 'Un pagne');
    await tester.tap(find.byKey(const Key('swap_with_3')));
    await tester.pumpAndSettle();
    expect(backend.bodiesOf('POST', '/groups/g-1/swaps').single, {
      'targetMembershipId': 'm-3',
      'compensation': {'kind': 'gift', 'note': 'Un pagne'},
    });
  });
}
