import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/auth/local_pin.dart';
import 'package:mchango/services.dart';
import 'package:mchango/storage/key_value_store.dart';
import 'package:mchango/ui/groups/number_replacement.dart';
import 'package:mchango/ui/history/event_label.dart';

import 'fake_backend.dart';
import 'president_validation_test.dart' as v;

// Numéro du président perdu : le retirer avec son PIN, en proposer un autre, l'accepter ou le refuser
// (spec/president-collecteur.md). Papa Jean est président.

const _mpesa = {'id': 'a-1', 'operator': 'mpesa', 'phone': '+243810000012', 'holderName': 'Jean M.', 'acceptedByMe': null};
const _lost = {'operator': 'airtel', 'phone': '+243*****011', 'lostAt': '2026-12-31T08:00:00.000Z'};
const _lose = '/groups/g-1/collection-accounts/a-1/lost';
const _propose = '/groups/g-1/collection-account-proposals';
const _decide = '/collection-account-proposals/p-1/decisions';

Map<String, Object?> _proposal({String? mine}) => {
  'id': 'p-1', 'operator': 'orange', 'phone': '+243890000013', 'holderName': 'Jean Orange', 'status': 'pending',
  'accepted': mine == 'accept' ? 1 : 0, 'refused': 0, 'needed': 2, 'voters': 2, 'myDecision': mine,
};

Group _group({
  bool president = false,
  String status = 'active',
  List<Object> accounts = const [_mpesa],
  List<Object> lost = const [],
  int missing = 0,
  Object? proposal,
}) => Group.fromJson({
  ...v.group(myRole: president ? 'president' : 'member'),
  'status': status, 'payoutMode': 'president', 'collectionAccounts': accounts, 'lostCollectionAccounts': lost,
  'collectionNumbersMissing': missing, 'collectionProposal': proposal,
});

void main() {
  late int changed;

  Future<FakeBackend> open(WidgetTester tester, Group group, {FakeBackend? backend}) async {
    changed = 0;
    final server = backend ?? FakeBackend();
    for (final path in [_lose, _propose, _decide]) {
      server.routes.putIfAbsent('POST $path', () => (_, _) => <String, Object?>{});
    }
    tester.view.physicalSize = const Size(360, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final store = MemoryKeyValueStore();
    await tester.runAsync(() async => store.data['pin_hash'] = await LocalPin.hash('482915'));
    await tester.pumpWidget(
      Services(
        services: server.services(store),
        child: MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(child: PresidentAccounts(group: group, onChanged: () => changed++)),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return server;
  }

  Future<void> tap(WidgetTester tester, String key) async {
    await tester.ensureVisible(find.byKey(Key(key)));
    await tester.tap(find.byKey(Key(key)));
    await tester.pumpAndSettle();
  }

  /// Le PIN se vérifie pour de vrai : on laisse le calcul se faire.
  Future<void> pin(WidgetTester tester, String value) async {
    await tap(tester, 'lose_a-1');
    await tester.enterText(find.byKey(const Key('confirm_pin')), value);
    await tester.runAsync(() async {
      await tester.tap(find.byKey(const Key('confirm_action')));
      await Future<void>.delayed(const Duration(seconds: 2));
    });
    await tester.pumpAndSettle();
  }

  int sent(FakeBackend s, String path) => s.requests.where((r) => r.url.path == path).length;

  testWidgets('président : bon PIN, le numéro est retiré', (tester) async {
    final server = await open(tester, _group(president: true));
    await pin(tester, '482915');
    expect(sent(server, _lose), 1);
    expect(changed, 1);
    expect(find.byKey(const Key('confirm_pin')), findsNothing);
  });

  testWidgets('président : PIN faux, rien ne part', (tester) async {
    final server = await open(tester, _group(president: true));
    await pin(tester, '111222');
    expect(find.text('PIN incorrect.'), findsOneWidget);
    expect(sent(server, _lose), 0);
    expect(changed, 0);
  });

  testWidgets('président : annuler ne retire rien', (tester) async {
    final server = await open(tester, _group(president: true));
    await tap(tester, 'lose_a-1');
    expect(find.textContaining('tout de suite et pour toujours'), findsOneWidget);
    await tester.tap(find.text('Annuler'));
    await tester.pumpAndSettle();
    expect(sent(server, _lose), 0);
    expect(changed, 0);
  });

  testWidgets('refus du serveur : le message reste dans la boîte', (tester) async {
    final server = FakeBackend()
      ..on('POST', _lose, (_, _) => http.Response.bytes('{"message":"Ce numéro est déjà retiré."}'.codeUnits, 409, headers: {'content-type': 'application/json; charset=latin1'}));
    await open(tester, _group(president: true), backend: server);
    await pin(tester, '482915');
    expect(find.byKey(const Key('confirm_pin')), findsOneWidget);
    expect(changed, 0);
  });

  testWidgets('un membre ne peut ni retirer ni proposer', (tester) async {
    await open(tester, _group(lost: [_lost], missing: 1));
    expect(find.byKey(const Key('lose_a-1')), findsNothing);
    expect(find.byKey(const Key('propose_number')), findsNothing);
    expect(find.textContaining('ne payez plus dessus'), findsOneWidget);
  });

  testWidgets('président : rien à proposer sans perte, ni quand tout est remplacé ou la tontine suspendue', (tester) async {
    for (final g in [
      _group(president: true),
      _group(president: true, lost: [_lost]),
      _group(president: true, lost: [_lost], missing: 1, status: 'suspended'),
    ]) {
      await open(tester, g);
      expect(find.byKey(const Key('propose_number')), findsNothing);
    }
  });

  testWidgets('président : numéro faux, rien ne part ; puis le bon part au format international', (tester) async {
    final server = await open(tester, _group(president: true, lost: [_lost], missing: 1));
    await tap(tester, 'open_proposal');
    await tester.enterText(find.byKey(const Key('number_phone_0')), '099');
    await tap(tester, 'send_proposal');
    expect(find.textContaining("Ce numéro n'est pas correct"), findsOneWidget);
    expect(find.text('Écrivez le nom inscrit sur le compte.'), findsOneWidget);
    expect(sent(server, _propose), 0);

    // M-Pesa sert déjà : l'app part sur le premier opérateur libre
    await tester.enterText(find.byKey(const Key('number_phone_0')), '099 000 00 14');
    await tester.enterText(find.byKey(const Key('number_holder_0')), ' Jean Mbuyi ');
    await tap(tester, 'send_proposal');
    expect(server.bodiesOf('POST', _propose).single, {
      'operator': 'airtel',
      'phone': '+243990000014',
      'holderName': 'Jean Mbuyi',
    });
    expect(changed, 1);
  });

  testWidgets('membre : il doit dire qu’il a appelé avant d’accepter', (tester) async {
    final server = await open(tester, _group(accounts: [], lost: [_lost], missing: 1, proposal: _proposal()));
    expect(find.textContaining("Appelez Papa Jean avant d'accepter."), findsOneWidget);
    expect(find.textContaining('+243*****011'), findsWidgets);
    expect(find.text('Accords reçus : 0. Il en faut 2.'), findsOneWidget);
    await tap(tester, 'accept_number');
    expect(sent(server, _decide), 0);
    await tap(tester, 'called_president');
    await tap(tester, 'accept_number');
    expect(server.bodiesOf('POST', _decide).single, {'decision': 'accept'});
    expect(changed, 1);
  });

  testWidgets('membre : il peut refuser sans appeler', (tester) async {
    final server = await open(tester, _group(accounts: [], lost: [_lost], missing: 1, proposal: _proposal()));
    await tap(tester, 'refuse_number');
    expect(server.bodiesOf('POST', _decide).single, {'decision': 'refuse'});
  });

  testWidgets('déjà répondu, ou président : plus de boutons', (tester) async {
    await open(tester, _group(accounts: [], lost: [_lost], missing: 1, proposal: _proposal(mine: 'accept')));
    expect(find.text('Vous avez accepté ce numéro.'), findsOneWidget);
    expect(find.byKey(const Key('accept_number')), findsNothing);
    await open(tester, _group(president: true, accounts: [], lost: [_lost], missing: 1, proposal: _proposal()));
    expect(find.text('Vous avez proposé un nouveau numéro'), findsOneWidget);
    expect(find.byKey(const Key('accept_number')), findsNothing);
    expect(find.byKey(const Key('propose_number')), findsNothing, reason: 'une seule proposition à la fois');
  });

  test('onglet Tour : seulement ce qui presse', () {
    expect(NumberReplacement.urgent(_group(lost: [_lost], missing: 1)), isFalse);
    expect(NumberReplacement.urgent(_group(proposal: _proposal())), isTrue);
    expect(NumberReplacement.urgent(_group(accounts: [], lost: [_lost], missing: 1)), isTrue);
    expect(NumberReplacement.urgent(_group(accounts: [], status: 'closed')), isFalse);
  });

  test('historique : chaque étape se lit en clair', () {
    const number = '"operator":"airtel","phone":"+243*****011"';
    String label(String action, String payload) => describeEvent(action, '{$payload}', 'Papa Jean');
    expect(label('collection_accounts.update', '$number,"status":"lost"'), contains('déclaré perdu'));
    expect(label('collection_accounts.update', '$number,"status":"removed"'), contains('retiré'));
    expect(label('collection_account_proposals.insert', number), startsWith('Papa Jean a proposé un nouveau numéro'));
    expect(label('collection_account_proposals.update', '"status":"accepted"'), contains('accepté par la majorité'));
    expect(label('collection_account_proposals.update', '"status":"cancelled"'), contains('annulée'));
    expect(label('collection_account_votes.insert', '"accepted":true'), 'Papa Jean a accepté le nouveau numéro');
    expect(label('collection_account_votes.insert', '"accepted":false'), 'Papa Jean a refusé le nouveau numéro');
  });
}
