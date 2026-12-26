import 'api_client.dart';
import 'models.dart';

/// Tontines connectées (spec/reseau.md).
class NetworkApi {
  NetworkApi(this.client);

  final ApiClient client;

  Future<Network> network(String groupId) async =>
      Network.fromJson(await client.get('/groups/$groupId/network') as Json);

  Future<void> setVisible(String groupId, bool visible) =>
      client.put('/groups/$groupId/network/visibility', {'visible': visible});

  Future<List<OtherTontine>> discover(String groupId) async => [
    for (final t in await client.get('/groups/$groupId/network/tontines') as List) OtherTontine.fromJson(t as Json),
  ];

  Future<void> request(String groupId, String tontineId) =>
      client.post('/groups/$groupId/network/links', {'tontineId': tontineId});

  /// accept, decline, cancel, end
  Future<void> decideLink(String linkId, String decision) =>
      client.post('/network/links/$linkId/decision', {'decision': decision});

  Future<void> proposeOffer(String linkId, String offerId) =>
      client.post('/network/links/$linkId/offers', {'offerId': offerId});

  Future<void> dismissOffer(String id) => client.post('/network/offers/$id/dismiss', const {});

  Future<void> recommend(String linkId, String membershipId) =>
      client.post('/network/links/$linkId/recommendations', {'membershipId': membershipId});

  Future<List<MyRecommendation>> myRecommendations() async => [
    for (final r in await client.get('/me/recommendations') as List) MyRecommendation.fromJson(r as Json),
  ];

  /// agree, join (le membre) ; approve (le président) ; decline
  Future<void> decideRecommendation(String id, String decision) =>
      client.post('/network/recommendations/$id/decision', {'decision': decision});
}
