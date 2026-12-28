import 'package:flutter_test/flutter_test.dart' hide group;
import 'package:material_ui/material_ui.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:mchango/ui/cycles/to_verify_screen.dart';
import 'package:mchango/ui/home/main_shell.dart';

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

  testWidgets('menu du bas : toujours là, avec le nombre de réponses attendues', (tester) async {
    var list = <Object>[];
    final s = server(() => list)..on('GET', '/groups', (_, _) => <Object>[]);
    await show(tester, s, const MainShell());
    final tab = find.byKey(const Key('tab_verify'));
    expect(find.descendant(of: tab, matching: find.text('0')), findsNothing);

    list = [toVerify('confirm'), toVerify('validate')];
    await tester.tap(tab);
    await tester.pumpAndSettle();
    expect(find.descendant(of: tab, matching: find.text('2')), findsOneWidget);
    final semantics = tester.ensureSemantics();
    expect(find.bySemanticsLabel('À vérifier, 2 paiements attendent votre réponse'), findsOneWidget);
    semantics.dispose();
  });

  /// Le tour 2, avec le paiement de Maman Neema et son score de risque.
  Map<String, Object?> cycle(String risk) => {
    'cycleNumber': 2, 'dueDate': '2027-01-07', 'status': 'open', 'beneficiaryMembershipId': 'm-3',
    'myMembershipId': 'm-3',
    'payers': [
      {
        'membershipId': 'm-2', 'fullName': 'Maman Neema', 'status': 'declared', 'decisions': <Object>[],
        'contribution': {...contribution('declared'), 'risk': {'level': risk, 'reasons': <Object>[]}},
      },
    ],
  };

  testWidgets('bénéficiaire : « Oui, j\'ai reçu » répond depuis la liste', (tester) async {
    var done = false;
    final s = server(() => done ? [] : [toVerify('confirm')])
      ..on('GET', '/groups/g-1/cycles/2', (_, _) => cycle('green'))
      ..on('POST', '/contributions/c-1/decisions', (_, _) {
        done = true;
        return {...contribution('declared'), 'cycleStatus': 'open'};
      });
    await show(tester, s, const ToVerifyScreen());
    expect(find.text('20,00 \$ de Maman Neema : est-ce bien arrivé dans votre compte Mobile Money\u00A0?'), findsOneWidget);
    await tester.tap(find.text("Oui, j'ai reçu"));
    await tester.pumpAndSettle();
    expect(s.bodiesOf('POST', '/contributions/c-1/decisions'), [
      {'decision': 'confirm'},
    ]);
    expect(find.text("Aucun paiement n'attend votre réponse."), findsOneWidget);
  });

  /// Le bouton tourne tant que la question est ouverte : on attend la fenêtre, pas le calme.
  Future<void> dialog(WidgetTester tester) async {
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  testWidgets('paiement inhabituel : la vérification reste obligatoire depuis la liste', (tester) async {
    final s = server(() => [toVerify('confirm')])..on('GET', '/groups/g-1/cycles/2', (_, _) => cycle('orange'));
    await show(tester, s, const ToVerifyScreen());
    await tester.tap(find.text("Oui, j'ai reçu"));
    await dialog(tester);
    expect(find.byKey(const Key('risk_dialog')), findsOneWidget);
    await tester.tap(find.text('Annuler'));
    await tester.pumpAndSettle();
    expect(s.bodiesOf('POST', '/contributions/c-1/decisions'), isEmpty);
  });

  testWidgets('« Non » : il faut dire pourquoi, sinon rien ne part', (tester) async {
    final s = server(() => [toVerify('confirm')])
      ..on('GET', '/groups/g-1/cycles/2', (_, _) => cycle('green'))
      ..on('POST', '/contributions/c-1/decisions', (_, _) => {...contribution('disputed'), 'cycleStatus': 'open'});
    await show(tester, s, const ToVerifyScreen());
    await tester.tap(find.text('Non'));
    await dialog(tester);
    await tester.tap(find.text('Annuler'));
    await tester.pumpAndSettle();
    expect(s.bodiesOf('POST', '/contributions/c-1/decisions'), isEmpty);
    await tester.tap(find.text('Non'));
    await dialog(tester);
    await tester.enterText(find.byType(TextField), 'Rien reçu');
    await tester.tap(find.text('Il y a un problème').last);
    await tester.pumpAndSettle();
    expect(s.bodiesOf('POST', '/contributions/c-1/decisions').single, {'decision': 'dispute', 'note': 'Rien reçu'});
  });

  testWidgets('président : il valide ici, et le paiement quitte la liste', (tester) async {
    var done = false;
    final s = server(() => done ? [] : [toVerify('validate')])
      ..on('GET', '/groups/g-1/cycles/2', (_, _) => cycle('green'))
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
    expect(find.text('Avez-vous vu Maman Neema remettre 20,00 \$ à Papa Kabila\u00A0?'), findsOneWidget);
    expect(find.text("Oui, j'ai vu"), findsOneWidget);

    final fee = server(() => [toVerify('confirm', method: 'cash', kind: 'presidentFee')]);
    await show(tester, fee, ToVerifyScreen(key: UniqueKey()));
    expect(find.text('Avez-vous bien reçu 20,00 \$ de Maman Neema\u00A0?'), findsOneWidget);
    expect(find.text('Part du président'), findsOneWidget);
  });
}
