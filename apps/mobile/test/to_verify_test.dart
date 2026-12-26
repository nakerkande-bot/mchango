import 'package:flutter_test/flutter_test.dart' hide group;
import 'package:material_ui/material_ui.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:mchango/ui/cycles/cycle_screen.dart';
import 'package:mchango/ui/cycles/to_verify_screen.dart';
import 'package:mchango/ui/home/home_screen.dart';

import 'fake_backend.dart';
import 'president_validation_test.dart' show backend, contribution, payment, show;

// Menu « À vérifier » : les paiements qui attendent ma réponse (spec/cycles.md).

Map<String, dynamic> toVerify(String action, {String method = 'airtel', String kind = 'contribution'}) => {
  ...payment(action, [])..remove('waitingFor'),
  'kind': kind, 'groupId': 'g-1', 'groupName': 'Famille', 'currency': 'USD', 'started': true, 'method': method,
};

FakeBackend server(List<Object> Function() list) =>
    backend(() => [])..on('GET', '/me/payments-to-verify', (_, _) => list());

void main() {
  setUpAll(() => initializeDateFormatting('fr'));

  testWidgets('accueil : le menu est là même vide, et dit combien de réponses sont attendues', (tester) async {
    var list = <Object>[];
    final s = server(() => list)..on('GET', '/groups', (_, _) => <Object>[]);
    await show(tester, s, const HomeScreen());
    final semantics = tester.ensureSemantics();
    expect(find.bySemanticsLabel("À vérifier, Aucun paiement n'attend votre réponse."), findsOneWidget);
    expect(find.byKey(const Key('to_verify_banner')), findsNothing);
    semantics.dispose();

    list = [toVerify('confirm'), toVerify('validate')];
    await tester.tap(find.byKey(const Key('open_to_verify')));
    await tester.pumpAndSettle();
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.text('2 paiements attendent votre réponse'), findsOneWidget);
    expect(find.descendant(of: find.byKey(const Key('open_to_verify')), matching: find.text('2')), findsOneWidget);
  });

  testWidgets('bénéficiaire : on lui dit de regarder son compte, puis on ouvre le tour', (tester) async {
    final s = server(() => [toVerify('confirm')])
      ..on('GET', '/groups/g-1/cycles/2', (_, _) => {
        'cycleNumber': 2, 'dueDate': '2027-01-07', 'status': 'open', 'beneficiaryMembershipId': 'm-3',
        'myMembershipId': 'm-3', 'payers': <Object>[],
      });
    await show(tester, s, const ToVerifyScreen());
    expect(find.text('20,00 \$ de Maman Neema : est-ce bien arrivé dans votre compte Mobile Money ?'), findsOneWidget);
    // Pas de « J'ai reçu » direct : le tour montre d'abord les vérifications
    expect(find.text("J'ai reçu"), findsNothing);
    await tester.tap(find.text('Ouvrir et répondre'));
    await tester.pumpAndSettle();
    expect(find.byType(CycleScreen), findsOneWidget);
  });

  testWidgets('président : il valide ici, et le paiement quitte la liste', (tester) async {
    var done = false;
    final s = server(() => done ? [] : [toVerify('validate')])
      ..on('POST', '/contributions/c-1/decisions', (_, _) {
        done = true;
        return {...contribution('confirmed'), 'cycleStatus': 'open'};
      });
    await show(tester, s, const ToVerifyScreen());
    expect(find.textContaining("Papa Kabila a confirmé avoir reçu l'argent"), findsOneWidget);
    await tester.tap(find.text('Je valide'));
    await tester.pumpAndSettle();
    expect(find.text("Un paiement apparaît ici quand c'est à vous de répondre."), findsOneWidget);
  });

  testWidgets('espèces et part du président : la bonne question', (tester) async {
    final s = server(() => [toVerify('witness', method: 'cash')]);
    await show(tester, s, const ToVerifyScreen());
    expect(find.text('Avez-vous vu Maman Neema remettre 20,00 \$ à Papa Kabila ?'), findsOneWidget);
    expect(find.text("J'ai vu la remise"), findsOneWidget);

    final fee = server(() => [toVerify('confirm', method: 'cash', kind: 'presidentFee')]);
    await show(tester, fee, ToVerifyScreen(key: UniqueKey()));
    expect(find.text('Avez-vous bien reçu 20,00 \$ de Maman Neema ?'), findsOneWidget);
    expect(find.text('Part du président'), findsOneWidget);
  });
}
