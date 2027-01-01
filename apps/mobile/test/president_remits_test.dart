import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/services.dart';
import 'package:mchango/ui/cycles/cycle_screen.dart';
import 'package:mchango/ui/cycles/to_verify_screen.dart';
import 'package:mchango/ui/history/event_label.dart';
import 'package:mchango/ui/receipts/receipt_screen.dart';
import 'package:mchango/util/collection.dart';

import 'fake_backend.dart';
import 'president_validation_test.dart' as v;

// Le président collecte : payer sur son numéro, il confirme, il remet, le bénéficiaire confirme
// (spec/president-collecteur.md). Papa Jean (m-1) est président ; Papa Kabila (m-3) reçoit le tour 2.

const _mpesa = {'id': 'a-1', 'operator': 'mpesa', 'phone': '+243810000012', 'holderName': 'Jean M.', 'acceptedByMe': null};
const _airtel = {'id': 'a-2', 'operator': 'airtel', 'phone': '+243990000011', 'holderName': 'Jean Mbuyi', 'acceptedByMe': null};
const _tour = '/groups/g-1/cycles/2';

Map<String, Object?> _group(int me, List<Object> accounts) => {
  ...v.group(myRole: me == 1 ? 'president' : 'member'),
  'payoutMode': 'president',
  'collectionAccounts': accounts,
  'members': [
    for (final m in v.group()['members'] as List)
      {
        ...(m as Map).cast<String, Object?>(),
        // Chacun voit son numéro ; le président voit aussi celui du bénéficiaire
        if (m['membershipId'] != 'm-$me' && !(me == 1 && m['membershipId'] == 'm-3')) 'phone': null,
      },
  ],
};

Map<String, Object?> _paid(String status, {int hoursAgo = 1}) => {
  ...v.contribution(status), 'receiverMembershipId': 'm-1', 'method': 'mpesa', 'collectionAccountId': 'a-1',
  'declaredAt': DateTime.now().subtract(Duration(hours: hoursAgo)).toUtc().toIso8601String(),
};

Map<String, Object?> _remittance({bool ready = false, bool late = false, String? status, String? note}) => {
  'presidentMembershipId': 'm-1', 'amountMinor': 4000, 'ready': ready, 'late': late,
  'readySince': ready ? '2026-12-28T08:00:00.000Z' : null,
  'payment': status == null
      ? null
      : {
          'id': 'r-1', 'payerMembershipId': 'm-1', 'receiverMembershipId': 'm-3', 'amountMinor': 4000, 'method': 'mpesa',
          'txReference': 'XX261231.0912.R1', 'status': status, 'note': note, 'declaredAt': '2026-12-31T08:00:00.000Z',
          'decidedAt': status == 'declared' ? null : '2026-12-31T09:00:00.000Z',
        },
};

Map<String, Object?> _cycle(
  int me, {
  String payer = 'expected',
  Map<String, Object?>? contribution,
  Map<String, Object?>? remittance,
  String status = 'open',
}) => {
  'cycleNumber': 2, 'dueDate': '2027-01-07', 'status': status, 'myMembershipId': 'm-$me',
  'beneficiaryMembershipId': 'm-3', 'receiverMembershipId': 'm-1', 'remittance': remittance ?? _remittance(),
  'payers': [
    {'membershipId': 'm-2', 'fullName': 'Maman Neema', 'status': payer, 'contribution': contribution, 'decisions': <Object>[]},
  ],
};

void main() {
  setUpAll(() => initializeDateFormatting('fr'));

  /// Ouvre le tour 2, vu par le membre [me].
  Future<FakeBackend> open(WidgetTester tester, int me, Map<String, Object?> cycle, {List<Object> accounts = const [_mpesa, _airtel]}) async {
    final group = _group(me, accounts);
    final server = FakeBackend()
      ..on('GET', _tour, (_, _) => cycle)
      ..on('POST', '$_tour/contributions', (_, _) => _paid('declared'))
      ..on('POST', '$_tour/remittance', (_, _) => <String, Object?>{})
      ..on('POST', '/remittances/r-1/decisions', (_, _) => <String, Object?>{})
      ..on('POST', '/contributions/c-1/report', (_, _) => <String, Object?>{})
      ..on('POST', '/contributions/c-1/decisions', (_, _) => {..._paid('confirmed'), 'cycleStatus': 'open'});
    tester.view.physicalSize = const Size(360, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final services = server.services()..auth.userId = 'u-$me';
    await tester.pumpWidget(
      Services(
        services: services,
        child: MaterialApp(home: CycleScreen(group: Group.fromJson(group), cycleNumber: 2)),
      ),
    );
    await tester.pumpAndSettle();
    return server;
  }

  Future<void> tap(WidgetTester tester, Finder finder) async {
    // Le bouton tourne tant que la feuille ou la question est ouverte : on attend un peu, pas le calme
    await tester.ensureVisible(finder);
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(finder);
    for (var i = 0; i < 8; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  testWidgets('membre : il paie le président, sur le numéro choisi', (tester) async {
    final server = await open(tester, 2, _cycle(2));
    expect(find.textContaining('à Papa Jean'), findsOneWidget);
    expect(find.text("Vérifiez le nom avant d'envoyer."), findsOneWidget);
    await tap(tester, find.byKey(const Key('pay')));
    expect(find.text('À Papa Jean'), findsOneWidget);
    expect(find.text('Au nom de Jean M.'), findsOneWidget);
    expect(find.text('Copier'), findsNWidgets(2));
    expect(find.byKey(const Key('method_orange')), findsNothing, reason: 'le président n’a pas de numéro Orange');
    await tap(tester, find.byKey(const Key('account_a-2')));
    await tester.enterText(find.byKey(const Key('tx_reference')), 'XX261231.0912.P1');
    await tap(tester, find.text('Déclarer le paiement'));
    final sent = server.bodiesOf('POST', '$_tour/contributions').single as Map;
    expect(sent['method'], 'airtel');
    expect(sent['collectionAccountId'], 'a-2');
    expect(sent['witnessMembershipId'], isNull);
  });

  testWidgets('membre : en espèces, un témoin qui n’est pas le président', (tester) async {
    final server = await open(tester, 2, _cycle(2));
    await tap(tester, find.byKey(const Key('pay')));
    await tap(tester, find.byKey(const Key('method_cash')));
    expect(find.textContaining('en plus du président'), findsOneWidget);
    await tap(tester, find.text('Papa Kabila').last);
    await tap(tester, find.text('Déclarer le paiement'));
    final sent = server.bodiesOf('POST', '$_tour/contributions').single as Map;
    expect(sent['witnessMembershipId'], 'm-3');
    expect(sent.containsKey('collectionAccountId'), isFalse);
  });

  testWidgets('aucun numéro valable : seulement les espèces ; numéro pas accepté : averti', (tester) async {
    await open(tester, 2, _cycle(2), accounts: const []);
    await tap(tester, find.byKey(const Key('pay')));
    expect(find.byKey(const Key('no_president_number')), findsOneWidget);
    expect(find.byKey(const Key('method_cash')), findsOneWidget);
    expect(find.byKey(const Key('method_mpesa')), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await open(tester, 2, _cycle(2), accounts: [{..._mpesa, 'acceptedByMe': false}]);
    expect(find.textContaining("vous ne l'avez pas accepté"), findsOneWidget);
  });

  testWidgets('président : « J\'ai reçu » pour lui, même avant le début du tour ; rien pour le bénéficiaire', (tester) async {
    final cycle = _cycle(1, payer: 'declared', contribution: _paid('declared'), status: 'upcoming');
    final server = await open(tester, 1, cycle);
    await tap(tester, find.text("J'ai reçu"));
    expect(server.bodiesOf('POST', '/contributions/c-1/decisions'), [
      {'decision': 'confirm'},
    ]);
    await tester.pumpWidget(const SizedBox());
    await open(tester, 3, {...cycle, 'myMembershipId': 'm-3'});
    expect(find.text("J'ai reçu"), findsNothing);
  });

  testWidgets('payeur : il signale après 48 h sans réponse, pas avant', (tester) async {
    await open(tester, 2, _cycle(2, payer: 'declared', contribution: _paid('declared', hoursAgo: 47)));
    expect(find.byKey(const Key('report_payment')), findsNothing);
    await tester.pumpWidget(const SizedBox());
    final server = await open(tester, 2, _cycle(2, payer: 'declared', contribution: _paid('declared', hoursAgo: 49)));
    await tap(tester, find.byKey(const Key('report_payment')));
    await tester.enterText(find.byType(TextField), 'Payé lundi, pas de réponse');
    await tap(tester, find.descendant(of: find.byType(AlertDialog), matching: find.byType(FilledButton)));
    expect(server.bodiesOf('POST', '/contributions/c-1/report'), [
      {'note': 'Payé lundi, pas de réponse'},
    ]);
  });

  testWidgets('remise : pas de bouton tant que tout n’est pas confirmé', (tester) async {
    await open(tester, 1, _cycle(1));
    expect(find.text('Remise à Papa Kabila'), findsOneWidget);
    expect(find.text('Pas encore'), findsOneWidget);
    expect(find.text('Paiements reçus : 0 sur 1'), findsOneWidget);
    expect(find.byKey(const Key('give_remittance')), findsNothing);
  });

  testWidgets('président : il remet toute la somme, sa part comprise', (tester) async {
    final done = _cycle(1, payer: 'confirmed', contribution: _paid('confirmed'), remittance: _remittance(ready: true));
    final server = await open(tester, 1, done);
    expect(find.textContaining('Votre part est comprise'), findsOneWidget);
    expect(find.text('+243990000003'), findsOneWidget, reason: 'le numéro du bénéficiaire, à qui remettre');
    await tap(tester, find.byKey(const Key('give_remittance')));
    await tap(tester, find.byKey(const Key('transfer_method_cash')));
    await tap(tester, find.byKey(const Key('send_transfer')));
    final sent = server.bodiesOf('POST', '$_tour/remittance').single as Map;
    expect(sent['method'], 'cash');
    expect(sent['offlineId'], isNotNull);
    expect(sent.containsKey('amountMinor'), isFalse, reason: 'le montant vient du serveur');
  });

  testWidgets('en retard : le groupe le voit ; seul le président peut dire « J\'ai remis »', (tester) async {
    final late = _cycle(2, payer: 'confirmed', contribution: _paid('confirmed'), remittance: _remittance(ready: true, late: true));
    await open(tester, 2, late);
    expect(find.text('Remise en retard'), findsOneWidget);
    expect(find.textContaining('confirmés depuis le'), findsOneWidget);
    expect(find.byKey(const Key('give_remittance')), findsNothing);
  });

  testWidgets('bénéficiaire : il confirme, ou dit ce qui ne va pas ; les autres attendent', (tester) async {
    Map<String, Object?> seen(int me, String status, {String? note}) => _cycle(
      me, payer: 'confirmed', contribution: _paid('confirmed'), remittance: _remittance(ready: true, status: status, note: note),
    );
    var server = await open(tester, 3, seen(3, 'declared'));
    expect(find.text('Remise à Papa Kabila (vous)'), findsOneWidget);
    await tap(tester, find.byKey(const Key('dispute_remittance')));
    await tester.enterText(find.byType(TextField), 'Rien reçu');
    await tap(tester, find.descendant(of: find.byType(AlertDialog), matching: find.byType(FilledButton)));
    expect(server.bodiesOf('POST', '/remittances/r-1/decisions'), [
      {'decision': 'dispute', 'note': 'Rien reçu'},
    ]);

    // Contestée : il peut encore confirmer, pas contester deux fois
    await tester.pumpWidget(const SizedBox());
    server = await open(tester, 3, seen(3, 'disputed', note: 'Rien reçu'));
    expect(find.byKey(const Key('dispute_remittance')), findsNothing);
    await tap(tester, find.byKey(const Key('confirm_remittance')));
    expect(server.bodiesOf('POST', '/remittances/r-1/decisions'), [
      {'decision': 'confirm'},
    ]);

    // Le président ne confirme jamais à sa place
    await tester.pumpWidget(const SizedBox());
    await open(tester, 1, seen(1, 'declared'));
    expect(find.byKey(const Key('confirm_remittance')), findsNothing);
    expect(find.text("Papa Kabila doit encore dire « J'ai reçu »."), findsOneWidget);
  });

  testWidgets('« À vérifier » : la remise a sa propre réponse', (tester) async {
    final server = FakeBackend()
      ..on('GET', '/me/payments-to-verify', (_, _) => [
        {
          ...v.payment('confirm', [])..remove('waitingFor'),
          'contributionId': 'r-1', 'kind': 'remittance', 'groupId': 'g-1', 'groupName': 'Famille', 'currency': 'USD',
        },
      ])
      ..on('POST', '/remittances/r-1/decisions', (_, _) => <String, Object?>{});
    await v.show(tester, server, const ToVerifyScreen());
    expect(find.text('Toute la somme de votre tour, remise par le président'), findsOneWidget);
    await tap(tester, find.text("Oui, j'ai reçu"));
    expect(server.bodiesOf('POST', '/remittances/r-1/decisions'), [
      {'decision': 'confirm'},
    ]);
  });

  testWidgets('reçu : le président a reçu, pour le tour du bénéficiaire', (tester) async {
    final receipt = Receipt.fromJson({
      'receiptNumber': 'MCH-00000001', 'groupName': 'Famille', 'cycleNumber': 2, 'currency': 'USD', 'amountMinor': 2000,
      'method': 'mpesa', 'txReference': 'P1', 'isLate': false, 'payer': {'fullName': 'Maman Neema'},
      'beneficiary': {'fullName': 'Papa Kabila'}, 'receivedBy': {'fullName': 'Papa Jean'}, 'witness': null,
      'declaredAt': '2026-12-31T08:00:00.000Z', 'confirmedAt': '2026-12-31T09:00:00.000Z',
      'audit': {'seq': 1, 'hash': '0123456789abcdef0123'}, 'qrPayload': 'x',
    });
    tester.view.physicalSize = const Size(400, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(home: SingleChildScrollView(child: ReceiptCard(receipt: receipt))));
    expect(find.text('Maman Neema à Papa Jean'), findsOneWidget);
    expect(find.text('Pour le tour de'), findsOneWidget);
    expect(find.textContaining('confirmé par le président'), findsOneWidget);
  });

  test('SMS trouvé : on retrouve le numéro du président payé, ou on le demande', () {
    final both = CollectionAccount.listFrom(const [_mpesa, _airtel]);
    expect(accountPaid(both, null, 'airtel')?.id, 'a-2');
    expect(accountPaid(both, 'a-1', 'airtel')?.id, 'a-1', reason: 'le choix de la personne passe avant');
    expect(accountPaid(both, null, null), isNull);
    expect(accountPaid(both.take(1).toList(), null, null)?.id, 'a-1');
    expect(accountPaid(const [], null, 'mpesa'), isNull);
  });

  testWidgets('remise déclarée : pas encore de reçu', (tester) async {
    await open(tester, 2, _cycle(2, remittance: _remittance(ready: true, status: 'declared')));
    expect(find.byKey(const Key('remittance_receipt')), findsNothing);
  });

  testWidgets('remise confirmée : son reçu s’ouvre, pour tout le groupe', (tester) async {
    final server = await open(tester, 2, _cycle(2, status: 'completed', remittance: _remittance(ready: true, status: 'confirmed')));
    server.on('GET', '/remittances/r-1/receipt', (_, _) => {
      'receiptNumber': 'MCH-00000007', 'remittanceId': 'r-1', 'groupName': 'Famille', 'cycleNumber': 2, 'currency': 'USD',
      'amountMinor': 4000, 'method': 'mpesa', 'txReference': 'XX261231.0912.R1', 'witness': null,
      'payer': {'fullName': 'Papa Jean'}, 'beneficiary': {'fullName': 'Papa Kabila'}, 'receivedBy': {'fullName': 'Papa Kabila'},
      'declaredAt': '2026-12-31T08:00:00.000Z', 'confirmedAt': '2026-12-31T09:00:00.000Z',
      'audit': {'seq': 9, 'hash': 'a' * 64}, 'qrPayload': 'MCHANGO1|MCH-00000007|r-1|g-1|9|aa',
    });
    await tap(tester, find.byKey(const Key('remittance_receipt')));
    await tester.pumpAndSettle();
    expect(find.text('MCH-00000007'), findsOneWidget);
    expect(find.textContaining('remise par le président à la personne'), findsOneWidget);
    expect(find.text('Papa Jean à Papa Kabila'), findsOneWidget);
    expect(find.textContaining('la remise a été déclarée par le président et confirmée par le bénéficiaire'), findsOneWidget);
    expect(find.text('Pour le tour de'), findsNothing);
  });

  test('historique : numéro du reçu, et un avis de l’équipe ne ferme pas le litige', () {
    expect(describeEvent('remittances.update', '{"status":"confirmed","receipt_number":7}', 'Papa Kabila'), contains('MCH-00000007'));
    expect(describeEvent('disputes.update', '{"status":"open"}', 'Agent'), 'Litige mis à jour');
    expect(describeEvent('disputes.update', '{"status":"resolved_confirmed"}', 'Papa Kabila'), 'Litige clos');
    expect(describeEvent('staff.dispute_note', '{"note":"Nous avons appelé"}', 'Agent'), contains('« Nous avons appelé »'));
  });
}
