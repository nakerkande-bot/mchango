import 'api_client.dart';
import 'models.dart';
import 'models/purchase.dart';

export 'models/purchase.dart';

/// Appels des achats groupés (contrat : spec/achats.md).
class PurchasesApi {
  PurchasesApi(this.client);

  final ApiClient client;

  Future<List<PickupZone>> zones() async => [
    for (final z in await client.get('/zones') as List) PickupZone.fromJson(z as Json),
  ];

  Future<List<Offer>> offers({String? zoneId}) async => [
    for (final o in await client.get('/offers', query: zoneId == null ? null : {'zoneId': zoneId}) as List)
      Offer.fromJson(o as Json),
  ];

  Future<Offer> offer(String id) async => Offer.fromJson(await client.get('/offers/$id') as Json);

  /// [offlineId] : créé une fois par réservation ; la renvoyer après une coupure ne crée pas de doublon.
  Future<PurchaseOrder> reserve({
    required String offerId,
    required int quantity,
    required String pickupName,
    required String offlineId,
  }) async => PurchaseOrder.fromJson(
    await client.post('/offers/$offerId/orders', {
      'quantity': quantity,
      'pickupName': pickupName,
      'offlineId': offlineId,
    }) as Json,
  );

  Future<List<PurchaseOrder>> myOrders() async => [
    for (final o in await client.get('/me/orders') as List) PurchaseOrder.fromJson(o as Json),
  ];

  Future<PurchaseOrder> cancelOrder(String orderId) async =>
      PurchaseOrder.fromJson(await client.post('/orders/$orderId/cancel') as Json);

  /// Change la quantité, tant que l'offre est ouverte.
  Future<PurchaseOrder> updateOrder(String orderId, {required int quantity}) async =>
      PurchaseOrder.fromJson(await client.patch('/orders/$orderId', {'quantity': quantity}) as Json);

  /// « J'ai payé » : une déclaration, que la boutique doit encore confirmer.
  Future<PurchaseOrder> declareOrderPayment(String orderId, {required String method, String? txReference}) async =>
      PurchaseOrder.fromJson(
        await client.post('/orders/$orderId/payments', {'method': method, 'txReference': ?txReference}) as Json,
      );

  /// Propose l'offre à un de mes groupes : elle apparaît dans ses « Achats proposés ».
  Future<void> proposeToGroup(String offerId, String groupId) =>
      client.post('/offers/$offerId/shares', {'channel': 'group', 'groupId': groupId});

  /// Enregistre un partage WhatsApp (origine de l'invitation) ; renvoie le jeton du lien.
  Future<String> shareOnWhatsApp(String offerId) async {
    final res = await client.post('/offers/$offerId/shares', {'channel': 'whatsapp'}) as Json;
    return res['token'] as String;
  }

  /// La boutique ajoute une photo à une offre encore en brouillon (au plus 4).
  Future<void> uploadOfferPhoto(String merchantId, String offerId, List<int> bytes, String contentType) =>
      client.postBytes('/merchants/$merchantId/offers/$offerId/photos', bytes, contentType);

  /// La discussion sous une offre.
  Future<List<OfferMessage>> offerMessages(String offerId) async => [
    for (final m in await client.get('/offers/$offerId/messages') as List) OfferMessage.fromJson(m as Json),
  ];

  Future<void> postOfferMessage(String offerId, String body) => client.post('/offers/$offerId/messages', {'body': body});

  Future<List<GroupProposal>> groupProposals(String groupId) async => [
    for (final p in await client.get('/groups/$groupId/proposals') as List) GroupProposal.fromJson(p as Json),
  ];

  // ---------- Boutique ----------

  Future<List<Merchant>> myMerchants() async => [
    for (final m in await client.get('/me/merchants') as List) Merchant.fromJson(m as Json),
  ];

  Future<List<Offer>> merchantOffers(String merchantId) async => [
    for (final o in await client.get('/merchants/$merchantId/offers') as List) Offer.fromJson(o as Json),
  ];

  Future<Offer> createOffer(
    String merchantId, {
    required String title,
    required String unitLabel,
    required String currency,
    required int regularPriceMinor,
    required DateTime endsAt,
    required int pickupWindowHours,
    required List<OfferTier> tiers,
  }) async => Offer.fromJson(
    await client.post('/merchants/$merchantId/offers', {
      'title': title,
      'unitLabel': unitLabel,
      'currency': currency,
      'regularPriceMinor': regularPriceMinor,
      'endsAt': endsAt.toUtc().toIso8601String(),
      'pickupWindowHours': pickupWindowHours,
      'tiers': [
        for (final t in tiers) {'minQuantity': t.minQuantity, 'unitPriceMinor': t.unitPriceMinor},
      ],
    }) as Json,
  );

  Future<Offer> publishOffer(String merchantId, String offerId) async =>
      Offer.fromJson(await client.post('/merchants/$merchantId/offers/$offerId/publish') as Json);

  /// Retire une offre (brouillon ou ouverte) et annule ses réservations.
  Future<void> cancelOffer(String merchantId, String offerId) =>
      client.post('/merchants/$merchantId/offers/$offerId/cancel');

  /// Commandes à encaisser et à remettre (prêtes et payées).
  Future<List<MerchantOrder>> merchantOrders(String merchantId) async => [
    for (final o in await client.get('/merchants/$merchantId/orders') as List) MerchantOrder.fromJson(o as Json),
  ];

  Future<MerchantOrder> confirmPayment(String merchantId, String orderId, {required String method, String? txReference}) async =>
      MerchantOrder.fromJson(
        await client.post('/merchants/$merchantId/orders/$orderId/confirm-payment', {
          'method': method,
          'txReference': ?txReference,
        }) as Json,
      );

  Future<MerchantOrder> confirmPickup(String merchantId, String orderId, String pickupCode) async =>
      MerchantOrder.fromJson(
        await client.post('/merchants/$merchantId/orders/$orderId/confirm-pickup', {'pickupCode': pickupCode}) as Json,
      );
}
