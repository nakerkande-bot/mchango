import 'json.dart';
import 'carnet.dart';
import 'remittance.dart';

class CycleSummary {
  CycleSummary.fromJson(Json j)
    : cycleNumber = j['cycleNumber'] as int,
      dueDate = j['dueDate'] as String,
      status = j['status'] as String,
      beneficiaryMembershipId = (j['beneficiary'] as Json)['membershipId'] as String,
      beneficiaryName = (j['beneficiary'] as Json)['fullName'] as String,
      beneficiaryGoal = (j['beneficiary'] as Json)['goal'] == null
          ? null
          : SharedGoal.fromJson((j['beneficiary'] as Json)['goal'] as Json),
      confirmedCount = j['confirmedCount'] as int,
      // Absent d'une ancienne réponse : on retombe sur les confirmés
      declaredCount = j['declaredCount'] as int? ?? j['confirmedCount'] as int,
      expectedCount = j['expectedCount'] as int;

  final int cycleNumber;
  final String dueDate;
  final String status;
  final String beneficiaryMembershipId;
  final String beneficiaryName;

  /// Objectif du bénéficiaire, s'il a choisi de le montrer au groupe.
  final SharedGoal? beneficiaryGoal;
  final int confirmedCount;

  /// Paiements déclarés, confirmés ou non. Dès le premier, le tour ne s'échange plus.
  final int declaredCount;
  final int expectedCount;
}

class Board {
  /// Le tour en cours (null : aucun).
  CycleSummary? get openCycle => cycles.where((c) => c.status == 'open').firstOrNull;

  Board.fromJson(Json j)
    : myMembershipId = j['myMembershipId'] as String,
      cycles = [for (final c in j['cycles'] as List) CycleSummary.fromJson(c as Json)];

  final String myMembershipId;
  final List<CycleSummary> cycles;
}

class Contribution {
  Contribution.fromJson(Json j)
    : id = j['id'] as String,
      payerMembershipId = j['payerMembershipId'] as String,
      receiverMembershipId = j['receiverMembershipId'] as String,
      witnessMembershipId = j['witnessMembershipId'] as String?,
      amountMinor = j['amountMinor'] as int,
      method = j['method'] as String,
      txReference = j['txReference'] as String?,
      status = j['status'] as String,
      isLate = j['isLate'] as bool,
      declaredAt = DateTime.tryParse(j['declaredAt'] as String? ?? ''),
      cycleStatus = j['cycleStatus'] as String?,
      risk = j['risk'] == null ? null : ContributionRisk.fromJson(j['risk'] as Json);

  final String id;
  final String payerMembershipId;
  final String receiverMembershipId;
  final String? witnessMembershipId;
  final int amountMinor;
  final String method;
  final String? txReference;
  final String status;
  final bool isLate;
  final DateTime? declaredAt;

  /// Le payeur peut signaler : 48 h sans réponse, comme le serveur.
  bool get canReport =>
      status == 'declared' &&
      declaredAt != null &&
      DateTime.now().difference(declaredAt!) >= const Duration(hours: 48);

  /// Renseigné après une confirmation : `completed` si le tour vient de se clore.
  final String? cycleStatus;

  /// Score de risque de la déclaration : visible du bénéficiaire et du témoin seulement.
  final ContributionRisk? risk;
}

/// Vert : rien d'inhabituel. Orange : vérifier son solde avant de confirmer.
/// Rouge : confirmer seulement avec le SMS de l'argent reçu.
class ContributionRisk {
  ContributionRisk.fromJson(Json j)
    : level = j['level'] as String,
      reasons = [for (final r in j['reasons'] as List) r as String];

  final String level;
  final List<String> reasons;
}

class Decision {
  Decision.fromJson(Json j) : decision = j['decision'] as String, membershipId = j['membershipId'] as String;

  final String decision;
  final String membershipId;
}

class PayerRow {
  PayerRow.fromJson(Json j)
    : membershipId = j['membershipId'] as String,
      fullName = j['fullName'] as String,
      status = j['status'] as String,
      contribution = j['contribution'] == null ? null : Contribution.fromJson(j['contribution'] as Json),
      awaitingPresident = j['awaitingPresident'] as bool? ?? false,
      decisions = [for (final d in j['decisions'] as List) Decision.fromJson(d as Json)];

  final String membershipId;
  final String fullName;

  /// expected, late, declared, disputed, confirmed
  final String status;
  final Contribution? contribution;
  final List<Decision> decisions;

  /// Le bénéficiaire a confirmé ; le président doit encore valider.
  final bool awaitingPresident;

  bool hasDecision(String membershipId, String decision) =>
      decisions.any((d) => d.membershipId == membershipId && d.decision == decision);
}

/// Une ligne de la rubrique « Paiements à confirmer » du président (spec/cycles.md).
class PaymentToConfirm {
  PaymentToConfirm.fromJson(Json j)
    : contributionId = j['contributionId'] as String,
      cycleNumber = j['cycleNumber'] as int,
      started = j['started'] as bool? ?? true,
      payerMembershipId = (j['payer'] as Json)['membershipId'] as String,
      payerName = (j['payer'] as Json)['fullName'] as String,
      receiverName = (j['receiver'] as Json)['fullName'] as String,
      amountMinor = j['amountMinor'] as int,
      method = j['method'] as String,
      txReference = j['txReference'] as String?,
      status = j['status'] as String,
      myAction = j['myAction'] as String?,
      waitingFor = [for (final n in j['waitingFor'] as List? ?? const []) n as String];

  final String contributionId;
  final int cycleNumber;

  /// Le tour a commencé : avant, le bénéficiaire ne peut pas encore dire « J'ai reçu ».
  final bool started;
  final String payerMembershipId;
  final String payerName;
  final String receiverName;
  final int amountMinor;
  final String method;
  final String? txReference;
  final String status;

  /// confirm, witness, validate, ou null : c'est à quelqu'un d'autre de répondre.
  final String? myAction;
  final List<String> waitingFor;
}

/// Un paiement qui attend ma réponse, dans l'une de mes tontines (GET /me/payments-to-verify).
class PaymentToVerify {
  PaymentToVerify.fromJson(Json j)
    : payment = PaymentToConfirm.fromJson(j),
      groupId = j['groupId'] as String,
      groupName = j['groupName'] as String,
      currency = j['currency'] as String,
      payerPhoto = (j['payer'] as Json)['photo'] as String?,
      isPresidentFee = j['kind'] == 'presidentFee',
      isRemittance = j['kind'] == 'remittance';

  final PaymentToConfirm payment;
  final String groupId;
  final String groupName;
  final String currency;
  final String? payerPhoto;
  final bool isPresidentFee;

  /// La somme que le président qui collecte dit m'avoir remise.
  final bool isRemittance;
}

class CycleDetail {
  CycleDetail.fromJson(Json j)
    : myMembershipId = j['myMembershipId'] as String,
      cycleNumber = j['cycleNumber'] as int,
      dueDate = j['dueDate'] as String,
      status = j['status'] as String,
      beneficiaryMembershipId = j['beneficiaryMembershipId'] as String,
      receiverMembershipId = j['receiverMembershipId'] as String? ?? j['beneficiaryMembershipId'] as String,
      remittance = j['remittance'] == null ? null : Remittance.fromJson(j['remittance'] as Json),
      privateStatuses = j['privateStatuses'] as bool? ?? false,
      presidentFee = j['presidentFee'] == null ? null : CycleFee.fromJson(j['presidentFee'] as Json),
      payers = [for (final p in j['payers'] as List) PayerRow.fromJson(p as Json)];

  final String myMembershipId;
  final int cycleNumber;
  final String dueDate;
  final String status;
  final String beneficiaryMembershipId;

  /// Celui que les membres paient et qui dit « J'ai reçu » : le bénéficiaire, ou le président s'il collecte.
  final String receiverMembershipId;

  /// null : paiement direct, ou tour du président.
  final Remittance? remittance;

  /// Travailleurs : l'état des cotisations des collègues est masqué (statut « private »).
  final bool privateStatuses;

  /// Part du président pour ce tour (null : aucune, ou c'est le tour du président).
  final CycleFee? presidentFee;
  final List<PayerRow> payers;

  bool get iAmBeneficiary => myMembershipId == beneficiaryMembershipId;

  bool get iReceivePayments => myMembershipId == receiverMembershipId;

  /// « J'ai reçu » est possible : le tour a commencé. Le président qui collecte répond même avant.
  bool get canConfirmPayments =>
      iReceivePayments && (status != 'upcoming' || receiverMembershipId != beneficiaryMembershipId);

  bool get isClosed => status == 'completed' || status == 'cancelled';

  /// Je n'ai pas encore payé, et le tour l'attend.
  bool get iMustPay => !isClosed && (myRow?.status == 'expected' || myRow?.status == 'late');
  PayerRow? get myRow {
    for (final p in payers) {
      if (p.membershipId == myMembershipId) return p;
    }
    return null;
  }
}

/// Part du président pour un tour, et où en est son paiement (spec/president-fee.md).
class CycleFee {
  CycleFee.fromJson(Json j)
    : bps = j['bps'] as int,
      amountMinor = j['amountMinor'] as int,
      payerMembershipId = j['payerMembershipId'] as String,
      presidentMembershipId = j['presidentMembershipId'] as String,
      payment = j['payment'] == null ? null : FeePayment.fromJson(j['payment'] as Json);

  final int bps;
  final int amountMinor;
  final String payerMembershipId;
  final String presidentMembershipId;
  final FeePayment? payment;
}

class FeePayment {
  FeePayment.fromJson(Json j)
    : id = j['id'] as String,
      status = j['status'] as String,
      method = j['method'] as String,
      txReference = j['txReference'] as String?;

  final String id;

  /// declared, confirmed, disputed, rejected
  final String status;
  final String method;
  final String? txReference;
}

class Receipt {
  Receipt.fromJson(Json j)
    : receiptNumber = j['receiptNumber'] as String,
      isRemittance = j['remittanceId'] != null,
      groupName = j['groupName'] as String,
      cycleNumber = j['cycleNumber'] as int,
      currency = j['currency'] as String,
      amountMinor = j['amountMinor'] as int,
      method = j['method'] as String,
      txReference = j['txReference'] as String?,
      isLate = j['isLate'] as bool? ?? false,
      payerName = (j['payer'] as Json)['fullName'] as String,
      beneficiaryName = (j['beneficiary'] as Json)['fullName'] as String,
      receivedByName = ((j['receivedBy'] ?? j['beneficiary']) as Json)['fullName'] as String,
      witnessName = (j['witness'] as Json?)?['fullName'] as String?,
      declaredAt = DateTime.parse(j['declaredAt'] as String),
      confirmedAt = DateTime.parse(j['confirmedAt'] as String),
      auditSeq = (j['audit'] as Json)['seq'] as int,
      auditHash = (j['audit'] as Json)['hash'] as String,
      qrPayload = j['qrPayload'] as String;

  final String receiptNumber;

  /// Somme remise par le président au bénéficiaire ; sinon, cotisation d'un membre.
  final bool isRemittance;
  final String groupName;
  final int cycleNumber;
  final String currency;
  final int amountMinor;
  final String method;
  final String? txReference;
  final bool isLate;
  final String payerName;
  final String beneficiaryName;

  /// Le président s'il collecte, sinon le bénéficiaire.
  final String receivedByName;
  final String? witnessName;
  final DateTime declaredAt;
  final DateTime confirmedAt;
  final int auditSeq;
  final String auditHash;
  final String qrPayload;
}

/// Demande d'échange de tour entre deux membres (spec/swaps.md).
class TurnSwap {
  TurnSwap.fromJson(Json j)
    : id = j['id'] as String,
      requesterMembershipId = (j['requester'] as Json)['membershipId'] as String,
      requesterName = (j['requester'] as Json)['fullName'] as String? ?? '',
      targetMembershipId = (j['target'] as Json)['membershipId'] as String,
      targetName = (j['target'] as Json)['fullName'] as String? ?? '',
      requesterCycleNumber = j['requesterCycleNumber'] as int,
      targetCycleNumber = j['targetCycleNumber'] as int,
      reason = j['reason'] as String?,
      compensationKind = (j['compensation'] as Json?)?['kind'] as String? ?? 'none',
      compensationNote = (j['compensation'] as Json?)?['note'] as String?,
      status = j['status'] as String,
      expiresAt = DateTime.parse(j['expiresAt'] as String);

  final String id;
  final String requesterMembershipId;
  final String requesterName;
  final String targetMembershipId;
  final String targetName;
  final int requesterCycleNumber;
  final int targetCycleNumber;
  final String? reason;

  /// none, money, gift, service : ce que le demandeur offre en échange. Une mention, pas un paiement.
  final String compensationKind;
  final String? compensationNote;

  /// pending, accepted, declined, cancelled, expired
  final String status;
  final DateTime expiresAt;

  bool get isPending => status == 'pending';
}
