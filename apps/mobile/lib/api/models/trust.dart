import 'package:mchango_audit/mchango_audit.dart';
import 'json.dart';

/// Demande de nouveau PIN qu'un garant peut confirmer.
class PinResetRequest {
  PinResetRequest.fromJson(Json j)
    : requestId = j['requestId'] as String,
      fullName = j['fullName'] as String,
      phone = j['phone'] as String,
      groupName = j['groupName'] as String,
      createdAt = DateTime.parse(j['createdAt'] as String);

  final String requestId;
  final String fullName;
  final String phone;
  final String groupName;
  final DateTime createdAt;
}

/// Un événement du journal : la partie hachée (vérifiable) et le nom de l'auteur (affichage).
class HistoryEvent {
  HistoryEvent.fromJson(Json j) : audit = AuditEvent.fromJson(j), actorName = j['actor_name'] as String?;

  final AuditEvent audit;
  final String? actorName;
}

/// Chiffres d'une attestation de régularité (GET /me/attestation-stats, ou contenu figé).
class AttestationStats {
  AttestationStats.fromJson(Json j)
    : memberSince = j['memberSince'] as String,
      tontinesJoined = (j['tontines'] as Json)['joined'] as int,
      tontinesCompleted = (j['tontines'] as Json)['completed'] as int,
      confirmed = (j['contributions'] as Json)['confirmed'] as int,
      onTime = (j['contributions'] as Json)['onTime'] as int,
      late = (j['contributions'] as Json)['late'] as int,
      rejected = (j['contributions'] as Json)['rejected'] as int,
      onTimeRatePercent = j['onTimeRatePercent'] as int?,
      turnsReceived = j['turnsReceived'] as int;

  final String memberSince;
  final int tontinesJoined;
  final int tontinesCompleted;
  final int confirmed;
  final int onTime;
  final int late;
  final int rejected;
  final int? onTimeRatePercent;
  final int turnsReceived;
}

/// Attestation émise : contenu figé, code de vérification, QR (spec/attestations.md).
class Attestation {
  Attestation.fromJson(Json j)
    : id = j['id'] as String,
      code = j['code'] as String,
      status = j['status'] as String,
      holderName = ((j['content'] as Json)['holder'] as Json)['fullName'] as String,
      stats = AttestationStats.fromJson(j['content'] as Json),
      contentHash = j['contentHash'] as String,
      qrPayload = j['qrPayload'] as String,
      issuedAt = DateTime.parse(j['issuedAt'] as String),
      expiresAt = DateTime.parse(j['expiresAt'] as String);

  final String id;
  final String code;

  /// valid, expired, revoked
  final String status;
  final String holderName;
  final AttestationStats stats;
  final String contentHash;
  final String qrPayload;
  final DateTime issuedAt;
  final DateTime expiresAt;

  /// « K7MPQ2XWAB » → « K7MPQ-2XWAB » : plus facile à dicter.
  String get displayCode => '${code.substring(0, 5)}-${code.substring(5)}';
}

/// Travailleurs : chaîne privée d'une cotisation (un payeur, un tour), lisible seulement par le
/// payeur, le bénéficiaire, le témoin et le président (db/024_private_slot_chains.sql).
class PrivateChain {
  PrivateChain.fromJson(Json j)
    : chainId = j['chainId'] as String,
      cycleNumber = j['cycleNumber'] as int,
      payerName = (j['payer'] as Json)['fullName'] as String,
      events = [for (final e in j['events'] as List) HistoryEvent.fromJson(e as Json)];

  final String chainId;
  final int cycleNumber;
  final String payerName;
  final List<HistoryEvent> events;
}
