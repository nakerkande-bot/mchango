import 'package:flutter_test/flutter_test.dart' hide group;
import 'package:intl/date_symbol_data_local.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/ui/app_icons.dart';
import 'package:mchango/ui/cycles/cycle_screen.dart';
import 'package:mchango/ui/groups/turn_order_screen.dart';
import 'package:mchango/ui/profile/person_card.dart';
import 'package:mchango/ui/theme.dart';

import 'president_validation_test.dart' show backend, contribution, group, show;

// Une personne dans une liste : partout la même carte (membres, tours, paiements, scores).

Map<String, dynamic> payer(int n, String name, String status) => {
  'membershipId': 'm-$n', 'fullName': name, 'status': status, 'awaitingPresident': false, 'decisions': <Object>[],
  'contribution': status == 'late' ? null : {...contribution(status), 'payerMembershipId': 'm-$n'},
};

Finder cardOf(String name) => find.byWidgetPredicate((w) => w is PersonCard && w.name == name);

void main() {
  setUpAll(() => initializeDateFormatting('fr'));

  testWidgets('paiement : le statut est écrit avec une icône, et l\'anneau le suit', (tester) async {
    final server = backend(() => [])
      ..on('GET', '/groups/g-1/cycles/2', (_, _) => {
        'cycleNumber': 2, 'dueDate': '2027-01-07', 'status': 'open', 'beneficiaryMembershipId': 'm-3',
        'myMembershipId': 'm-1', 'privateStatuses': false, 'presidentFee': null,
        'payers': [payer(1, 'Papa Jean', 'late'), payer(2, 'Maman Neema', 'confirmed')],
      });
    await show(tester, server, CycleScreen(group: Group.fromJson(group()), cycleNumber: 2));
    for (final (name, label, ring) in [('Papa Jean', 'En retard', null), ('Maman Neema', 'Payé', 100)]) {
      final card = cardOf(name);
      expect(tester.widget<PersonCard>(card).ring, ring);
      final pill = find.descendant(of: card, matching: find.widgetWithText(StatusPill, label));
      expect(tester.widget<StatusPill>(pill).icon, isNotNull);
    }
    // Le reçu : seulement pour un paiement confirmé
    expect(find.descendant(of: cardOf('Maman Neema'), matching: find.byIcon(AppIcons.receipt)), findsOneWidget);
    expect(find.descendant(of: cardOf('Papa Jean'), matching: find.byIcon(AppIcons.receipt)), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('ordre des tours : la poignée déplace la carte', (tester) async {
    await show(tester, backend(() => []), TurnOrderScreen(group: Group.fromJson(group())));
    expect(find.descendant(of: cardOf('Papa Jean'), matching: find.text('Reçoit au tour 1')), findsOneWidget);
    final handle = find.descendant(of: cardOf('Papa Jean'), matching: find.byIcon(AppIcons.dotsSixVertical));
    final gesture = await tester.startGesture(tester.getCenter(handle));
    for (var i = 0; i < 6; i++) {
      await gesture.moveBy(const Offset(0, 25));
      await tester.pump(const Duration(milliseconds: 50));
    }
    await gesture.up();
    await tester.pumpAndSettle();
    expect(find.descendant(of: cardOf('Papa Jean'), matching: find.text('Reçoit au tour 1')), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
