import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/services.dart';
import 'package:mchango/ui/cycles/cycle_screen.dart';
import 'package:mchango/ui/profile/member_avatar.dart';

import 'fake_backend.dart';

// Quand le bénéficiaire a confirmé avoir tout reçu, le profil du prochain apparaît.

Map<String, dynamic> member(int n, String name) => {
  'membershipId': 'm-$n', 'userId': 'u-$n', 'fullName': name, 'phone': '+24399000000$n',
  'role': n == 1 ? 'president' : 'member', 'turnOrder': n, 'photo': '/users/u-$n/photo?v=1',
};

final group = Group.fromJson({
  'id': 'g-1', 'name': 'Famille', 'currency': 'USD', 'contributionAmountMinor': 2000, 'frequency': 'weekly',
  'startDate': '2026-12-31', 'status': 'active', 'maxMembers': 2, 'turnOrderMode': 'draw', 'drawSeed': null,
  'myRole': 'president', 'memberCount': 2,
  'members': [member(1, 'Papa Jean'), member(2, 'Maman Neema')],
});

/// Papa Jean (moi) reçoit le tour 1 ; Maman Neema a déclaré son paiement.
FakeBackend backend({required bool lastTurn, bool declared = true}) {
  var confirmed = false;
  Map<String, dynamic> cycle(int n) => {
    'myMembershipId': 'm-1',
    'cycleNumber': n,
    'dueDate': '2026-12-31',
    'status': n == 1 && confirmed ? 'completed' : 'open',
    'beneficiaryMembershipId': 'm-$n',
    'payers': [
      if (n == 1)
        {
          'membershipId': 'm-2',
          'fullName': 'Maman Neema',
          'status': !declared ? 'expected' : confirmed ? 'confirmed' : 'declared',
          'decisions': <Object>[],
          'contribution': !declared ? null : {
            'id': 'c-1', 'payerMembershipId': 'm-2', 'receiverMembershipId': 'm-1', 'witnessMembershipId': null,
            'amountMinor': 2000, 'method': 'airtel', 'txReference': 'XX261224.0912.P10293',
            'status': confirmed ? 'confirmed' : 'declared', 'isLate': false,
          },
        },
    ],
  };
  Map<String, dynamic> summary(int n, String name, String status) => {
    'cycleNumber': n, 'dueDate': '2026-12-31', 'status': status,
    'beneficiary': {'membershipId': 'm-$n', 'fullName': name}, 'confirmedCount': 0, 'expectedCount': 1,
  };
  return FakeBackend()
    ..on('GET', '/groups/g-1/cycles/1', (_, _) => cycle(1))
    ..on('GET', '/groups/g-1/cycles/2', (_, _) => cycle(2))
    ..on('GET', '/groups/g-1/cycles', (_, _) => {
      'myMembershipId': 'm-1',
      'cycles': [summary(1, 'Papa Jean', 'completed'), if (!lastTurn) summary(2, 'Maman Neema', 'open')],
    })
    ..on('POST', '/contributions/c-1/decisions', (_, _) {
      confirmed = true;
      return {
        'id': 'c-1', 'payerMembershipId': 'm-2', 'receiverMembershipId': 'm-1', 'witnessMembershipId': null,
        'amountMinor': 2000, 'method': 'airtel', 'txReference': 'XX261224.0912.P10293', 'status': 'confirmed',
        'isLate': false, 'cycleStatus': 'completed',
      };
    });
}

Future<void> confirmReceived(WidgetTester tester, FakeBackend server) async {
  tester.view.physicalSize = const Size(400, 1400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    Services(services: server.services(), child: MaterialApp(home: CycleScreen(group: group, cycleNumber: 1))),
  );
  await tester.pumpAndSettle();
  expect(find.byKey(const Key('confirm_hint')), findsNothing, reason: 'tout est déclaré');
  expect(find.byKey(const Key('next_turn')), findsNothing, reason: 'le tour n\'est pas fini');
  await tester.tap(find.text("J'ai reçu"));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() => initializeDateFormatting('fr'));

  testWidgets("« J'ai reçu » termine le tour : photo et nom du prochain, puis son tour", (tester) async {
    await confirmReceived(tester, backend(lastTurn: false));
    final card = find.byKey(const Key('next_turn'));
    expect(find.descendant(of: card, matching: find.text('Prochain à recevoir')), findsOneWidget);
    expect(find.descendant(of: card, matching: find.text('Tour 2 : Maman Neema')), findsOneWidget);
    final avatar = tester.widget<MemberAvatar>(find.descendant(of: card, matching: find.byType(MemberAvatar)));
    expect(avatar.photo, '/users/u-2/photo?v=1');

    await tester.tap(card);
    await tester.pumpAndSettle();
    expect(find.text('Tour 2 · reçoit le 31 décembre'), findsOneWidget);
    expect(find.text('Maman Neema'), findsOneWidget);
  });

  testWidgets('après le dernier tour, personne ne suit', (tester) async {
    await confirmReceived(tester, backend(lastTurn: true));
    expect(find.byKey(const Key('next_turn')), findsNothing);
  });

  testWidgets("rien de déclaré : pas de bouton « J'ai reçu », mais l'explication", (tester) async {
    final server = backend(lastTurn: false, declared: false);
    await tester.pumpWidget(
      Services(services: server.services(), child: MaterialApp(home: CycleScreen(group: group, cycleNumber: 1))),
    );
    await tester.pumpAndSettle();
    expect(find.text("J'ai reçu"), findsNothing);
    expect(find.byKey(const Key('confirm_hint')), findsOneWidget);
  });
}
