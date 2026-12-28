import 'json.dart';

class Member {
  Member({
    required this.membershipId,
    required this.userId,
    required this.fullName,
    required this.phone,
    required this.role,
    required this.turnOrder,
    this.photo,
  });

  factory Member.fromJson(Json j) => Member(
    membershipId: j['membershipId'] as String,
    userId: j['userId'] as String,
    fullName: j['fullName'] as String,
    phone: j['phone'] as String,
    role: j['role'] as String,
    turnOrder: j['turnOrder'] as int?,
    photo: j['photo'] as String?,
  );

  final String membershipId;
  final String userId;
  final String fullName;
  final String phone;
  final String role;
  final int? turnOrder;

  /// Adresse de la photo de profil (null : pas encore ajoutée).
  final String? photo;
}

class Group {
  Group({
    required this.id,
    required this.name,
    required this.currency,
    required this.contributionAmountMinor,
    required this.frequency,
    required this.startDate,
    required this.status,
    required this.maxMembers,
    required this.turnOrderMode,
    required this.drawSeed,
    required this.myRole,
    required this.memberCount,
    required this.members,
    this.terms,
    this.category = 'community',
    this.payday,
    this.paydayShift,
    this.presidentFeeBps = 0,
    this.relaunched = false,
    this.nextGroupId,
    this.canDelete = false,
  });

  factory Group.fromJson(Json j) => Group(
    id: j['id'] as String,
    name: j['name'] as String,
    currency: j['currency'] as String,
    contributionAmountMinor: j['contributionAmountMinor'] as int,
    frequency: j['frequency'] as String,
    startDate: j['startDate'] as String,
    status: j['status'] as String,
    maxMembers: j['maxMembers'] as int,
    turnOrderMode: j['turnOrderMode'] as String?,
    drawSeed: j['drawSeed'] as String?,
    myRole: j['myRole'] as String? ?? 'member',
    memberCount: j['memberCount'] as int? ?? 0,
    members: [for (final m in (j['members'] as List? ?? const [])) Member.fromJson(m as Json)],
    terms: j['terms'] == null ? null : GroupTerms.fromJson(j['terms'] as Json),
    // Absente d'une ancienne réponse : « communautaire » (la tontine d'avant les catégories)
    category: j['category'] as String? ?? 'community',
    payday: j['payday'] as int?,
    paydayShift: j['paydayShift'] as String?,
    presidentFeeBps: j['presidentFeeBps'] as int? ?? 0,
    relaunched: j['relaunched'] as bool? ?? false,
    nextGroupId: j['nextGroupId'] as String?,
    canDelete: j['canDelete'] as bool? ?? false,
  );

  final String id;
  final String name;
  final String category;
  final String currency;
  final int contributionAmountMinor;
  final String frequency;
  final String startDate;
  final String status;
  final int maxMembers;
  final String? turnOrderMode;
  final String? drawSeed;
  final String myRole;
  final int memberCount;
  final List<Member> members;

  /// Signatures du règlement, tant que le groupe est en préparation (null ensuite).
  final GroupTerms? terms;

  /// Travailleurs : jour de paie (1 à 31) ; l'échéance est avancée (before) ou reportée (after)
  /// si elle tombe un dimanche ou un jour férié. null pour les autres tontines.
  final int? payday;
  final String? paydayShift;

  /// Part du président en points de base (500 = 5 %), de 0 à 1000. Payée par le bénéficiaire de
  /// chaque tour, sauf au tour du président.
  final int presidentFeeBps;

  /// Tontine terminée dont le cycle suivant existe ; [nextGroupId] seulement si j'en fais partie.
  final bool relaunched;
  final String? nextGroupId;

  /// Le président peut encore supprimer sa tontine : aucun paiement déclaré.
  final bool canDelete;

  bool get isPresident => myRole == 'president';

  Member? member(String membershipId) => members.where((m) => m.membershipId == membershipId).firstOrNull;
  bool get isDraft => status == 'draft';
  bool get hasCompleteOrder => members.length >= 2 && members.every((m) => m.turnOrder != null);
}

class GroupPreview {
  GroupPreview.fromJson(Json j)
    : name = j['name'] as String,
      currency = j['currency'] as String,
      contributionAmountMinor = j['contributionAmountMinor'] as int,
      frequency = j['frequency'] as String,
      startDate = j['startDate'] as String,
      memberCount = j['memberCount'] as int,
      maxMembers = j['maxMembers'] as int,
      presidentName = j['presidentName'] as String?,
      presidentFeeBps = j['presidentFeeBps'] as int? ?? 0,
      firstDueDate = j['firstDueDate'] as String?,
      lastDueDate = j['lastDueDate'] as String?;

  final String name;
  final String currency;
  final int contributionAmountMinor;
  final String frequency;
  final String startDate;
  final int memberCount;
  final int maxMembers;
  final String? presidentName;

  /// Part du président : vue avant d'accepter de rejoindre.
  final int presidentFeeBps;

  /// Dates du premier et du dernier tour si le groupe est complet.
  final String? firstDueDate;
  final String? lastDueDate;
}

class Invitation {
  Invitation.fromJson(Json j)
    : code = j['code'] as String,
      expiresAt = DateTime.parse(j['expiresAt'] as String),
      shareText = j['shareText'] as String;

  final String code;
  final DateTime expiresAt;
  final String shareText;
}

class TurnOrderEntry {
  TurnOrderEntry.fromJson(Json j)
    : turn = j['turn'] as int,
      membershipId = j['membershipId'] as String,
      fullName = j['fullName'] as String;

  final int turn;
  final String membershipId;
  final String fullName;
}

class DrawResult {
  DrawResult.fromJson(Json j)
    : seed = j['seed'] as String,
      order = [for (final o in j['order'] as List) TurnOrderEntry.fromJson(o as Json)];

  final String seed;
  final List<TurnOrderEntry> order;
}

/// Le règlement que chaque membre signe avant le démarrage (montant, date, ordre des tours).
class GroupTerms {
  GroupTerms({
    required this.hash,
    required this.ready,
    required this.signedBy,
    required this.missing,
    required this.allSigned,
    this.dueDates = const {},
  });

  factory GroupTerms.fromJson(Json j) => GroupTerms(
    hash: j['hash'] as String,
    ready: j['ready'] as bool,
    signedBy: [for (final m in j['signedBy'] as List) m as String],
    missing: [for (final m in j['missing'] as List) (m as Json)['fullName'] as String],
    allSigned: j['allSigned'] as bool,
    dueDates: {for (final e in ((j['dueDates'] as Json?) ?? const {}).entries) e.key: e.value as String},
  );

  /// Empreinte du règlement : signer, c'est approuver exactement ce règlement-là.
  final String hash;

  /// Ordre des tours fixé pour tous : le règlement peut être signé.
  final bool ready;
  final List<String> signedBy;

  /// Noms des membres qui n'ont pas encore signé.
  final List<String> missing;
  final bool allSigned;

  /// Date à laquelle chaque adhésion recevra (clé : identifiant d'adhésion).
  final Map<String, String> dueDates;
}
