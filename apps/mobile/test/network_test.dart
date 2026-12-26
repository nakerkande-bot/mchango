import 'package:flutter_test/flutter_test.dart' hide group;
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/ui/network/network_screen.dart';
import 'package:mchango/ui/network/recommendation_cards.dart';

import 'fake_backend.dart';
import 'president_validation_test.dart' show group, show;

// Tontines connectées (spec/reseau.md).

Map<String, dynamic> other(String name, {String key = 'linkId', Map<String, dynamic> more = const {}}) => {
  key: 'id-$name', 'name': name, 'memberCount': 5, 'score': 92, 'level': 'excellent', ...more,
};

Map<String, dynamic> network({Map<String, dynamic> more = const {}}) => {
  'score': 88, 'level': 'good', 'credible': true, 'minScore': 75, 'visible': true,
  'connected': <Object>[], 'incoming': <Object>[], 'outgoing': <Object>[], 'offers': <Object>[],
  'recommendations': <Object>[], 'sentRecommendations': <Object>[], ...more,
};

Widget screen({String role = 'president'}) => NetworkScreen(group: Group.fromJson(group(myRole: role)));

FakeBackend backend(Map<String, dynamic> view, {List<Object> found = const []}) => FakeBackend()
  ..on('GET', '/groups/g-1/network', (_, _) => view)
  ..on('GET', '/groups/g-1/network/tontines', (_, _) => found);

void main() {
  setUpAll(() => initializeDateFormatting('fr'));

  testWidgets('pas encore crédible : la raison, et aucune action', (tester) async {
    await show(tester, backend(network(more: {'credible': false, 'visible': false, 'score': null, 'level': null})), screen());
    expect(find.byKey(const Key('not_credible')), findsOneWidget);
    expect(find.textContaining('75 ou plus'), findsOneWidget);
    expect(find.byKey(const Key('network_visible')), findsNothing);
    expect(find.text('Trouver des tontines'), findsNothing);
  });

  testWidgets('président : trouver une tontine, accepter une demande', (tester) async {
    final server = backend(network(more: {'incoming': [other('Bravo')]}), found: [other('Umoja', key: 'id')])
      ..on('POST', '/groups/g-1/network/links', (_, _) => {'linkId': 'l-9'})
      ..on('POST', '/network/links/id-Bravo/decision', (_, _) => {'status': 'accepted'});
    await show(tester, server, screen());
    await tester.tap(find.text('Accepter'));
    await tester.pumpAndSettle();
    expect(server.bodiesOf('POST', '/network/links/id-Bravo/decision'), [
      {'decision': 'accept'},
    ]);
    await tester.tap(find.text('Se connecter'));
    await tester.pumpAndSettle();
    expect(server.bodiesOf('POST', '/groups/g-1/network/links'), [
      {'tontineId': 'id-Umoja'},
    ]);
    expect(tester.takeException(), isNull);
  });

  testWidgets('connectées : recommander un membre, jamais le président', (tester) async {
    final server = backend(network(more: {
      'connected': [other('Bravo', more: {'president': {'fullName': 'Mama Zawadi', 'phone': '+243990000099'}, 'freeSeats': 2})],
    }))
      ..on('POST', '/network/links/id-Bravo/recommendations', (_, _) => {'id': 'r-1'});
    await show(tester, server, screen());
    expect(find.text('+243990000099'), findsOneWidget);
    await tester.tap(find.text('Recommander un membre'));
    // Le bouton tourne tant que la liste est ouverte : pumpAndSettle n'en finirait pas
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Papa Jean'), findsNothing);
    await tester.tap(find.text('Maman Neema'));
    await tester.pumpAndSettle();
    expect(server.bodiesOf('POST', '/network/links/id-Bravo/recommendations'), [
      {'membershipId': 'm-2'},
    ]);
  });

  testWidgets('membre : voit la connexion, ni numéro ni bouton', (tester) async {
    final view = network(more: {'connected': [other('Bravo', more: {'president': null, 'freeSeats': null})]});
    await show(tester, backend(view), screen(role: 'member'));
    expect(find.text('Bravo'), findsOneWidget);
    expect(find.text('Proposer un achat'), findsNothing);
    expect(find.text('Mettre fin à la connexion'), findsNothing);
    expect(find.byKey(const Key('network_visible')), findsNothing);
  });

  testWidgets('recommandé : je dis oui, puis je rejoins moi-même', (tester) async {
    var status = 'proposed';
    var joined = false;
    final server = FakeBackend()
      ..on('GET', '/me/recommendations', (_, _) => [
        {
          'id': 'r-1', 'status': status, 'tontine': 'Bravo', 'fromTontine': 'Famille', 'recommendedBy': 'Papa Jean',
          'presidentName': 'Mama Zawadi', 'currency': 'USD', 'contributionAmountMinor': 2000, 'frequency': 'weekly',
          'startDate': '2027-01-10', 'presidentFeeBps': 100, 'memberCount': 4, 'maxMembers': 8,
        },
      ])
      ..on('POST', '/network/recommendations/r-1/decision', (_, _) {
        status = 'approved';
        return {'id': 'r-1', 'status': status};
      });
    await show(tester, server, Scaffold(body: ListView(children: [RecommendationCards(onJoined: () => joined = true)])));
    expect(find.text('Papa Jean vous recommande à la tontine « Bravo »'), findsOneWidget);
    expect(find.text('Rejoindre la tontine'), findsNothing);
    await tester.tap(find.text('Oui, montrez mon nom'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Rejoindre la tontine'));
    await tester.pumpAndSettle();
    expect(server.bodiesOf('POST', '/network/recommendations/r-1/decision'), [
      {'decision': 'agree'},
      {'decision': 'join'},
    ]);
    expect(joined, isTrue);
  });
}
