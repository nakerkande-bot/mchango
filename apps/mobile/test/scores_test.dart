import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:mchango/ui/groups/group_screen.dart';
import 'package:mchango/ui/scores/score_widgets.dart';
import 'package:mchango/ui/wide_frame.dart';

import 'president_validation_test.dart' show backend, show;

// Score de la tontine et des participants (spec/scores.md).

Map<String, dynamic> score(String id, int? value, String? level) => {
  'membershipId': id, 'score': value, 'level': level,
};

Map<String, dynamic> scores(List<Object> members, {bool private = false}) => {
  'tontine': {'score': 81, 'level': 'good'}, 'privateScores': private, 'members': members,
  'mine': {'onTime': 5, 'late': 1, 'missed': 0, 'rejected': 0},
};

void main() {
  setUpAll(() => initializeDateFormatting('fr'));

  testWidgets('score de la tontine et de chaque membre, avec son libellé', (tester) async {
    final server = backend(() => [])
      ..on('GET', '/groups/g-1/scores', (_, _) => scores([
        score('m-1', 92, 'excellent'), score('m-2', 40, 'low'), score('m-3', null, null),
      ]));
    await show(tester, server, const GroupScreen(groupId: 'g-1'));
    await tester.tap(find.byKey(const Key('part_1')));
    await tester.pumpAndSettle();
    // Toujours le nombre et son libellé
    for (final text in ['81', 'Régulier', '92', 'Très régulier', '40', 'À améliorer', 'Nouveau']) {
      expect(find.descendant(of: find.byKey(const Key('scores')), matching: find.text(text)), findsOneWidget, reason: text);
    }
    for (final (key, count, label) in [
      ('mine_on_time', '5', 'À temps'),
      ('mine_late', '1', 'En retard'),
      ('mine_missed', '0', 'Manquées'),
      ('mine_rejected', '0', 'Rejetées'),
    ]) {
      expect(find.descendant(of: find.byKey(Key(key)), matching: find.text(count)), findsOneWidget);
      expect(find.descendant(of: find.byKey(Key(key)), matching: find.text(label)), findsOneWidget);
    }
    expect(find.textContaining('ni un score de crédit'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('travailleurs : seulement mon score, et la raison', (tester) async {
    final server = backend(() => [], myRole: 'member')
      ..on('GET', '/groups/g-1/scores', (_, _) => scores([score('m-2', 92, 'excellent')], private: true));
    await show(tester, server, const GroupScreen(groupId: 'g-1'));
    await tester.tap(find.byKey(const Key('part_1')));
    await tester.pumpAndSettle();
    // Chaque membre est là une fois ; le score des autres n'y est pas
    expect(find.byType(MemberScoreCard), findsNWidgets(3));
    expect(find.text('Papa Kabila'), findsOneWidget);
    expect(find.byType(ScorePill), findsOneWidget);
    expect(find.text('92'), findsOneWidget);
    expect(find.textContaining('Seul le président voit'), findsOneWidget);
  });

  testWidgets('serveur injoignable : « Réessayer » recharge les scores', (tester) async {
    final server = backend(() => []);
    await show(tester, server, const GroupScreen(groupId: 'g-1'));
    await tester.tap(find.byKey(const Key('part_1')));
    await tester.pumpAndSettle();
    server.on('GET', '/groups/g-1/scores', (_, _) => scores([]));
    await tester.tap(find.text('Réessayer'));
    await tester.pumpAndSettle();
    expect(find.text('81'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('tontine toute neuve : pas de nombre, et quand le score viendra', (tester) async {
    final server = backend(() => [])
      ..on('GET', '/groups/g-1/scores', (_, _) => {
        ...scores([score('m-1', null, null)]),
        'tontine': {'score': null, 'level': null},
      });
    await show(tester, server, const GroupScreen(groupId: 'g-1'));
    await tester.tap(find.byKey(const Key('part_1')));
    await tester.pumpAndSettle();
    expect(find.text('Le score apparaît après 3 cotisations.'), findsOneWidget);
    expect(find.text('Nouveau'), findsNWidgets(2));
    expect(find.text('/ 100'), findsNothing);
  });

  testWidgets('grand écran : le contenu reste dans une colonne centrée', (tester) async {
    tester.view.physicalSize = const Size(1800, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(builder: (_, child) => WideFrame(child: child!), home: const Scaffold(key: Key('page'))),
    );
    expect(tester.getSize(find.byKey(const Key('page'))).width, WideFrame.maxWidth);
    expect(tester.getCenter(find.byKey(const Key('page'))).dx, 900);
  });
}
