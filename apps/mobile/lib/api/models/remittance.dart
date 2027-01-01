import 'json.dart';

/// La somme que le président qui collecte remet à la personne dont c'est le tour (spec/president-collecteur.md).
class Remittance {
  Remittance.fromJson(Json j)
    : presidentMembershipId = j['presidentMembershipId'] as String,
      amountMinor = j['amountMinor'] as int,
      ready = j['ready'] as bool,
      readySince = j['readySince'] == null ? null : DateTime.parse(j['readySince'] as String),
      late = j['late'] as bool,
      payment = j['payment'] == null ? null : RemittancePayment.fromJson(j['payment'] as Json);

  final String presidentMembershipId;

  /// Toute la somme, la part du président comprise.
  final int amountMinor;

  /// Tous les paiements sont confirmés et le tour a commencé.
  final bool ready;
  final DateTime? readySince;

  /// Prête depuis plus de 48 h, et toujours pas déclarée.
  final bool late;
  final RemittancePayment? payment;

  /// waiting, ready, late, puis ce que le président a déclaré : declared, disputed, confirmed.
  String get status =>
      payment?.status ??
      (late
          ? 'late'
          : ready
          ? 'ready'
          : 'waiting');
}

class RemittancePayment {
  RemittancePayment.fromJson(Json j)
    : id = j['id'] as String,
      method = j['method'] as String,
      txReference = j['txReference'] as String?,
      status = j['status'] as String,
      note = j['note'] as String?,
      declaredAt = DateTime.parse(j['declaredAt'] as String),
      decidedAt = j['decidedAt'] == null ? null : DateTime.parse(j['decidedAt'] as String);

  final String id;
  final String method;
  final String? txReference;

  /// declared, disputed, confirmed
  final String status;

  /// Ce que le bénéficiaire a dit en contestant.
  final String? note;
  final DateTime declaredAt;
  final DateTime? decidedAt;
}
