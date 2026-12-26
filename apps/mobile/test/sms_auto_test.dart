import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart' hide group;
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/services.dart';
import 'package:mchango/sms/operator_sms.dart';
import 'package:mchango/sms/sms_inbox.dart';
import 'package:mchango/ui/cycles/declare_screen.dart';
import 'package:mchango/ui/cycles/mark_cash.dart';
import 'package:mchango/ui/cycles/payment_checks.dart';
import 'package:mchango/ui/sms/received_sms.dart';

import 'fake_backend.dart';
import 'sms_paste_test.dart' show group;

// SMS lu tout seul, et espèces chez le président (spec/cycles.md).

String _today() {
  final d = DateTime.now();
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(d.year % 100)}${two(d.month)}${two(d.day)}';
}

String sent(String id, {String amount = '20.0000', String to = '990000001'}) =>
    'Trans ID: XX${_today()}.0912.$id: Vous avez envoye USD $amount a $to. Nouveau solde est: 3.10 USD.';

/// Boîte SMS simulée, au niveau du canal Android.
class Phone {
  Phone({this.granted = true, this.answer = 'granted'});

  bool granted;
  String answer;
  List<(String, String)> sms = [];
  final calls = <String>[];

  void plug() => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
    const MethodChannel('mchango/sms'),
    (call) async {
      calls.add(call.method);
      switch (call.method) {
        case 'granted':
          return granted;
        case 'request':
          granted = answer == 'granted';
          return answer;
        case 'recent':
          return [
            for (final (sender, body) in sms) {'sender': sender, 'body': body, 'at': DateTime.now().millisecondsSinceEpoch},
          ];
      }
      return null;
    },
  );
}

Map<String, dynamic> contribution(String method) => {
  'id': 'c-1', 'payerMembershipId': 'm-2', 'receiverMembershipId': 'm-1', 'witnessMembershipId': null,
  'amountMinor': 2000, 'method': method, 'txReference': 'T', 'status': 'declared', 'isLate': false,
  'offlineId': 'o', 'declaredAt': '2026-12-26T10:00:00.000Z', 'replayed': false,
};

Future<void> show(WidgetTester tester, FakeBackend backend, Widget screen) async {
  tester.view.physicalSize = const Size(1080, 3600);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(Services(services: backend.services(), child: MaterialApp(home: screen)));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() => initializeDateFormatting('fr_FR'));

  final members = [
    ...group.members,
    Member.fromJson({'membershipId': 'm-3', 'userId': 'u-3', 'fullName': 'Maman Neema', 'phone': '+243990000003', 'role': 'member', 'turnOrder': 3}),
  ];
  Widget declare() => DeclareScreen(group: group, cycleNumber: 1, beneficiary: group.members.first);

  test('ne propose que le bon paiement : montant, destinataire, sens, date', () {
    FoundSms f(String text) => FoundSms(sms: parseOperatorSms(text)!, method: null, receivedAt: DateTime.now());
    final good = f(sent('P10001'));
    final all = [
      good,
      good, // le même SMS reçu deux fois
      f(sent('P10002', amount: '15.0000')),
      f(sent('P10003', to: '990000009')),
      f('Trans ID: XX240101.0912.P10004: Vous avez envoye USD 20.0000 a 990000001.'),
      f('Trans ID: XX${_today()}.0912.P10005: Vous avez recu USD 20.0000 de 990000001.'),
      f('TID:CO${_today()}.1034.T00551. Vous avez retire 20.0000 USD chez AGENT 990000001.'),
    ];
    expect(matchingSent(all, amountMinor: 2000, currency: 'USD', toPhone: '+243990000001'), [good]);
    expect(matchingSent(all, amountMinor: 2000, currency: 'CDF', toPhone: '+243990000001'), isEmpty);
    // Un envoi ne prouve pas une réception
    expect(receivedWithId(all, good.sms.txId!), isNull);
    expect(receivedWithId(all, 'xx${_today()}.0912.p10005'), all[5]);
  });

  test("l'opérateur vient du nom de l'expéditeur", () {
    expect(['M-PESA', 'AirtelMoney', 'Orange Money', '1234'].map(methodOfSender), ['mpesa', 'airtel', 'orange', null]);
  });

  testWidgets('payeur : le SMS est trouvé, un seul geste déclare', (tester) async {
    Phone()
      ..sms = [('M-PESA', 'Vous avez envoye 20,00 USD a MAMA FURAHA. ID: AB12CD34EF. Solde: 5,00 USD')]
      ..plug();
    Object? body;
    final backend = FakeBackend()
      ..on('POST', '/groups/g-1/cycles/1/contributions', (_, b) {
        body = b;
        return contribution('mpesa');
      });
    await show(tester, backend, declare());
    await tester.tap(find.text("Oui, c'est ça"));
    await tester.pumpAndSettle();
    final sentBody = body is String ? jsonDecode(body! as String) as Map : body! as Map;
    expect(sentBody['method'], 'mpesa');
    expect(sentBody['txReference'], 'AB12CD34EF');
    expect(sentBody['smsCheck'], {'pasted': true, 'format': 'generic', 'amountMatches': true});
    // Le texte du SMS ne part jamais
    expect('$sentBody', isNot(contains('Solde')));
  });

  testWidgets('accord demandé avec une explication ; refusé, on peut toujours coller', (tester) async {
    final phone = Phone(granted: false, answer: 'blocked')..plug();
    await show(tester, FakeBackend(), declare());
    expect(find.textContaining('lit seulement les SMS de paiement'), findsOneWidget);
    expect(phone.calls, isNot(contains('request')), reason: "rien n'est demandé avant le geste");
    await tester.tap(find.text("Oui, j'autorise"));
    await tester.pumpAndSettle();
    expect(phone.calls, isNot(contains('recent')));
    await tester.tap(find.text('Ouvrir les réglages'));
    await tester.pumpAndSettle();
    expect(phone.calls, contains('settings'));
    await tester.tap(find.byKey(const Key('method_airtel')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('paste_sms')), findsOneWidget);
  });

  testWidgets("retour dans l'app après avoir payé : le SMS est cherché de nouveau", (tester) async {
    final phone = Phone()..plug();
    await show(tester, FakeBackend(), declare());
    expect(find.byKey(const Key('sms_none')), findsOneWidget);
    phone.sms = [('AirtelMoney', sent('P10001'))];
    for (final s in [AppLifecycleState.inactive, AppLifecycleState.resumed]) {
      tester.binding.handleAppLifecycleStateChanged(s);
    }
    await tester.pumpAndSettle();
    expect(find.text("Oui, c'est ça"), findsOneWidget);
  });

  testWidgets('bénéficiaire : le SMS trouvé aide, sans jamais confirmer', (tester) async {
    Phone()
      ..sms = [('M-PESA', 'Vous avez recu 20,00 USD. ID: AB12CD34EF. Solde: 25,00 USD')]
      ..plug();
    Widget received(String id, int amount) => Scaffold(
      body: ReceivedSms(key: UniqueKey(), txReference: id, amountMinor: amount, currency: 'USD'),
    );
    final backend = FakeBackend();
    await show(tester, backend, received('AB12CD34EF', 2000));
    expect(find.byKey(const Key('sms_received_ok')), findsOneWidget);
    await show(tester, backend, received('AB12CD34EF', 3000));
    expect(find.byKey(const Key('sms_received_amount')), findsOneWidget);
    await show(tester, backend, received('ZZ99ZZ99ZZ', 2000));
    expect(find.byKey(const Key('sms_received_none')), findsOneWidget);
  });

  testWidgets('risque élevé : le SMS reçu est retrouvé sans rien coller', (tester) async {
    Phone()
      ..sms = [('M-PESA', 'Vous avez recu 20,00 USD. ID: AB12CD34EF. Solde: 25,00 USD')]
      ..plug();
    final c = Contribution.fromJson({
      ...contribution('mpesa'), 'txReference': 'AB12CD34EF', 'risk': {'level': 'red', 'reasons': <Object>[]},
    });
    ({String? receivedTxReference})? answer;
    await show(
      tester,
      FakeBackend(),
      Builder(builder: (context) => TextButton(onPressed: () async => answer = await riskCheck(context, c), child: const Text('go'))),
    );
    await tester.tap(find.text('go'));
    await tester.pumpAndSettle();
    // Le SMS ne suffit pas : la personne coche et répond elle-même
    expect(tester.widget<FilledButton>(find.byKey(const Key('risk_confirm'))).onPressed, isNull);
    await tester.tap(find.byKey(const Key('risk_checked')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('risk_confirm')));
    await tester.pumpAndSettle();
    expect(answer?.receivedTxReference, 'AB12CD34EF');
  });

  testWidgets('espèces : on paie chez le président, sans choisir de témoin', (tester) async {
    Object? body;
    final backend = FakeBackend()
      ..on('POST', '/groups/g-1/cycles/1/contributions', (_, b) {
        body = b;
        return contribution('cash');
      });
    final g = Group.fromJson({
      'id': 'g-1', 'name': 'Kwetu', 'currency': 'USD', 'contributionAmountMinor': 2000, 'frequency': 'weekly',
      'startDate': '2026-11-02', 'status': 'active', 'maxMembers': 10, 'turnOrderMode': 'chosen', 'drawSeed': null,
      'myRole': 'member', 'memberCount': 3,
      'members': [
        for (final m in members)
          {'membershipId': m.membershipId, 'userId': m.userId, 'fullName': m.fullName, 'phone': m.phone, 'role': m.role, 'turnOrder': m.turnOrder},
      ],
    });
    await show(tester, backend, DeclareScreen(group: g, cycleNumber: 1, beneficiary: members[2]));
    await tester.tap(find.byKey(const Key('method_cash')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('cash_president')), findsOneWidget);
    expect(find.text('Touchez la personne qui a vu :'), findsNothing);
    await tester.tap(find.text('Déclarer le paiement'));
    await tester.pumpAndSettle();
    expect('$body', contains('m-1'));
  });

  testWidgets('président : il marque les espèces, après avoir dit oui', (tester) async {
    Object? body;
    var marked = 0;
    final backend = FakeBackend()
      ..on('POST', '/groups/g-1/cycles/1/contributions', (_, b) {
        body = b;
        return contribution('cash');
      });
    await show(
      tester,
      backend,
      Scaffold(
        body: MarkCashButton(group: group, cycleNumber: 1, payer: members[1], beneficiaryName: 'Maman Neema', onMarked: () => marked++),
      ),
    );
    await tester.tap(find.text('A payé en espèces chez moi'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Annuler'));
    await tester.pumpAndSettle();
    expect(body, isNull);

    await tester.tap(find.text('A payé en espèces chez moi'));
    await tester.pumpAndSettle();
    await tester.tap(find.text("Oui, j'ai l'argent"));
    await tester.pumpAndSettle();
    expect('$body', allOf(contains('payerMembershipId'), contains('m-2'), contains('cash')));
    expect(marked, 1);
  });
}
