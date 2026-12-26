import 'json.dart';
import 'score.dart';

/// Une autre tontine : ce que l'on a le droit d'en voir (spec/reseau.md).
class OtherTontine {
  OtherTontine.fromJson(Json j)
    : id = (j['linkId'] ?? j['id']) as String,
      name = j['name'] as String,
      memberCount = j['memberCount'] as int,
      score = Score.fromJson(j),
      presidentName = (j['president'] as Json?)?['fullName'] as String?,
      presidentPhone = (j['president'] as Json?)?['phone'] as String?,
      freeSeats = j['freeSeats'] as int? ?? 0;

  /// La connexion ou la demande ; dans la liste des tontines à découvrir, la tontine.
  final String id;
  final String name;
  final int memberCount;
  final Score score;

  /// Seulement entre présidents connectés.
  final String? presidentName;
  final String? presidentPhone;

  /// Places libres, si elle prépare un nouveau cycle.
  final int freeSeats;
}

class NetworkOffer {
  NetworkOffer.fromJson(Json j)
    : id = j['id'] as String,
      offerId = j['offerId'] as String,
      title = j['title'] as String,
      tontine = j['tontine'] as String,
      endsAt = DateTime.parse(j['endsAt'] as String);

  final String id;
  final String offerId;
  final String title;
  final String tontine;
  final DateTime endsAt;
}

/// Membre recommandé, vu par un président.
class RecommendedMember {
  RecommendedMember.fromJson(Json j)
    : id = j['id'] as String,
      fullName = j['fullName'] as String,
      tontine = j['tontine'] as String,
      score = Score.fromJson(j),
      status = j['status'] as String?;

  final String id;
  final String fullName;
  final String tontine;
  final Score score;

  /// pending, joined, declined : seulement pour mes propres recommandations.
  final String? status;
}

/// Tontines connectées à la mienne (GET /groups/:id/network).
class Network {
  Network.fromJson(Json j)
    : score = Score.fromJson(j),
      credible = j['credible'] as bool,
      minScore = j['minScore'] as int,
      visible = j['visible'] as bool,
      connected = _list(j['connected'], OtherTontine.fromJson),
      incoming = _list(j['incoming'], OtherTontine.fromJson),
      outgoing = _list(j['outgoing'], OtherTontine.fromJson),
      offers = _list(j['offers'], NetworkOffer.fromJson),
      recommendations = _list(j['recommendations'], RecommendedMember.fromJson),
      sent = _list(j['sentRecommendations'], RecommendedMember.fromJson);

  final Score score;
  final bool credible;
  final int minScore;
  final bool visible;
  final List<OtherTontine> connected;
  final List<OtherTontine> incoming;
  final List<OtherTontine> outgoing;
  final List<NetworkOffer> offers;
  final List<RecommendedMember> recommendations;
  final List<RecommendedMember> sent;

  static List<T> _list<T>(Object? items, T Function(Json) read) => [for (final i in items! as List) read(i as Json)];
}

/// Une tontine à laquelle un président me recommande (GET /me/recommendations).
class MyRecommendation {
  MyRecommendation.fromJson(Json j)
    : id = j['id'] as String,
      status = j['status'] as String,
      tontine = j['tontine'] as String,
      fromTontine = j['fromTontine'] as String,
      recommendedBy = j['recommendedBy'] as String,
      presidentName = j['presidentName'] as String,
      currency = j['currency'] as String,
      contributionAmountMinor = (j['contributionAmountMinor'] as num).toInt(),
      frequency = j['frequency'] as String,
      startDate = j['startDate'] as String,
      presidentFeeBps = j['presidentFeeBps'] as int,
      memberCount = j['memberCount'] as int,
      maxMembers = j['maxMembers'] as int;

  final String id;

  /// proposed, agreed, approved
  final String status;
  final String tontine;
  final String fromTontine;
  final String recommendedBy;
  final String presidentName;
  final String currency;
  final int contributionAmountMinor;
  final String frequency;
  final String startDate;
  final int presidentFeeBps;
  final int memberCount;
  final int maxMembers;
}
