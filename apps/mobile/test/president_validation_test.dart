import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/services.dart';
import 'package:mchango/ui/cycles/cycle_screen.dart';
import 'package:mchango/ui/groups/group_screen.dart';

import 'fake_backend.dart';

// Le président valide chaque paiement après le « J'ai reçu » du bénéficiaire (spec/cycles.md).

const names = {1: 'Papa Jean', 2: 'Maman Neema', 3: 'Papa Kabila'};

/// Papa Jean (m-1) est président ; Maman Neema paie Papa Kabila au tour 2.
Map<String, dynamic> group({String myRole = 'president'}) => {
  'id': 'g-1', 'name': 'Famille', 'currency': 'USD', 'contributionAmountMinor': 2000, 'frequency': 'weekly',
  'startDate': '2026-12-31', 'status': 'active', 'maxMembers': 3, 'turnOrderMode': 'chosen', 'drawSeed': null,
  'myRole': myRole, 'memberCount': 3,
  'members': [
    for (final e in names.entries)
      {
        'membershipId': 'm-${e.key}', 'userId': 'u-${e.key}', 'fullName': e.value, 'phone': '+24399000000${e.key}',
        'role': e.key == 1 ? 'president' : 'member', 'turnOrder': e.key,
      },
  ],
};

Map<String, dynamic> contribution(String status) => {
  'id': 'c-1', 'payerMembershipId': 'm-2', 'receiverMembershipId': 'm-3', 'witnessMembershipId': null,
  'amountMinor': 2000, 'method': 'airtel', 'txReference': 'XX261224.0912.P10293', 'status': status, 'isLate': false,
};

Map<String, dynamic> payment(String? myAction, List<String> waitingFor) => {
  'contributionId': 'c-1', 'cycleNumber': 2, 'amountMinor': 2000, 'method': 'airtel', 'status': 'declared',
  'payer': {'membershipId': 'm-2', 'fullName': 'Maman Neema'},
  'receiver': {'membershipId': 'm-3', 'fullName': 'Papa Kabila'},
  'txReference': 'XX261224.0912.P10293', 'myAction': myAction, 'waitingFor': waitingFor,
};

FakeBackend backend(List<Object> Function() pending, {String myRole = 'president'}) => FakeBackend()
  ..on('GET', '/groups/g-1', (_, _) => group(myRole: myRole))
  ..on('GET', '/groups/g-1/cycles', (_, _) => {'myMembershipId': myRole == 'president' ? 'm-1' : 'm-2', 'cycles': <Object>[]})
  ..on('GET', '/groups/g-1/swaps', (_, _) => <Object>[])
  ..on('GET', '/groups/g-1/payments-to-confirm', (_, _) => pending())
  ..on('POST', '/contributions/c-1/decisions', (_, _) => {...contribution('confirmed'), 'cycleStatus': 'open'});

Future<void> show(WidgetTester tester, FakeBackend server, Widget screen) async {
  tester.view.physicalSize = const Size(360, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(Services(services: server.services(), child: MaterialApp(home: screen)));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() => initializeDateFormatting('fr'));

  testWidgets('rubrique vide : visible quand même, avec une explication', (tester) async {
    await show(tester, backend(() => []), const GroupScreen(groupId: 'g-1'));
    expect(find.text('Paiements à confirmer'), findsOneWidget);
    expect(find.textContaining("Rien à confirmer pour l'instant"), findsOneWidget);
  });

  testWidgets('le bénéficiaire a reçu : le président valide, la ligne disparaît', (tester) async {
    var done = false;
    final server = backend(() => done ? [] : [payment('validate', [])]);
    server.on('POST', '/contributions/c-1/decisions', (_, _) {
      done = true;
      return {...contribution('confirmed'), 'cycleStatus': 'open'};
    });
    await show(tester, server, const GroupScreen(groupId: 'g-1'));
    expect(find.text('Maman Neema → Papa Kabila'), findsOneWidget);
    await tester.tap(find.text('Je valide'));
    await tester.pumpAndSettle();
    expect(server.bodiesOf('POST', '/contributions/c-1/decisions'), [
      {'decision': 'validate'},
    ]);
    expect(find.text('Maman Neema → Papa Kabila'), findsNothing);
  });

  testWidgets("avant « J'ai reçu » : pas de bouton, on dit qui l'on attend", (tester) async {
    await show(tester, backend(() => [payment(null, ['Papa Kabila'])]), const GroupScreen(groupId: 'g-1'));
    expect(find.text('En attente de : Papa Kabila'), findsOneWidget);
    expect(find.text('Je valide'), findsNothing);
  });

  testWidgets('un simple membre ne voit pas la rubrique', (tester) async {
    final server = backend(() => [], myRole: 'member');
    await show(tester, server, const GroupScreen(groupId: 'g-1'));
    expect(find.text('Paiements à confirmer'), findsNothing);
    expect(server.requests.where((r) => r.url.path.endsWith('payments-to-confirm')), isEmpty);
  });

  for (final president in [true, false]) {
    testWidgets('page du tour, ${president ? 'président : « Je valide »' : 'bénéficiaire : il attend le président'}', (tester) async {
      final server = backend(() => []);
      server.on('GET', '/groups/g-1/cycles/2', (_, _) => {
        'myMembershipId': president ? 'm-1' : 'm-3', 'cycleNumber': 2, 'dueDate': '2026-12-31', 'status': 'open',
        'beneficiaryMembershipId': 'm-3',
        'payers': [
          {
            'membershipId': 'm-2', 'fullName': 'Maman Neema', 'status': 'declared', 'awaitingPresident': true,
            'contribution': contribution('declared'),
            'decisions': [
              {'decision': 'confirm', 'membershipId': 'm-3'},
            ],
          },
        ],
      });
      await show(
        tester,
        server,
        CycleScreen(group: Group.fromJson(group(myRole: president ? 'president' : 'member')), cycleNumber: 2),
      );
      expect(find.textContaining('Le président doit encore valider'), findsOneWidget);
      expect(find.text('Je valide'), president ? findsOneWidget : findsNothing);
      // Le bénéficiaire a dit « J'ai reçu » : il ne conteste plus
      expect(find.text('Il y a un problème'), president ? findsOneWidget : findsNothing);
      if (!president) return;
      await tester.tap(find.text('Je valide'));
      await tester.pumpAndSettle();
      expect(server.bodiesOf('POST', '/contributions/c-1/decisions'), [
        {'decision': 'validate'},
      ]);
    });
  }

  testWidgets("tour pas encore commencé : pas de « J'ai reçu », l'écran dit pourquoi", (tester) async {
    final server = backend(() => [
      {...payment(null, ['Papa Kabila']), 'started': false},
    ]);
    server.on('GET', '/groups/g-1/cycles/2', (_, _) => {
      'myMembershipId': 'm-3', 'cycleNumber': 2, 'dueDate': '2026-12-31', 'status': 'upcoming',
      'beneficiaryMembershipId': 'm-3',
      'payers': [
        {
          'membershipId': 'm-2', 'fullName': 'Maman Neema', 'status': 'declared',
          'contribution': contribution('declared'), 'decisions': <Object>[],
        },
      ],
    });
    await show(tester, server, CycleScreen(group: Group.fromJson(group(myRole: 'member')), cycleNumber: 2));
    expect(find.text("J'ai reçu"), findsNothing);
    expect(find.byKey(const Key('not_started')), findsOneWidget);

    // Même explication dans la rubrique du président
    await tester.pumpWidget(const SizedBox());
    await show(tester, server, const GroupScreen(groupId: 'g-1'));
    expect(find.textContaining("Ce tour n'a pas encore commencé"), findsOneWidget);
    expect(find.textContaining('En attente de'), findsNothing);
  });
}
