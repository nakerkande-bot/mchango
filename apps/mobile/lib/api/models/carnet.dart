import 'json.dart';

/// Carnet personnel (GET /me/carnet) : montants constatés, pas un solde.
class Carnet {
  Carnet({required this.totals, required this.upcoming, required this.groups});

  factory Carnet.fromJson(Json j) => Carnet(
    totals: [for (final t in j['totals'] as List) CarnetTotal.fromJson(t as Json)],
    upcoming: [for (final u in j['upcoming'] as List) CarnetStep.fromJson(u as Json)],
    groups: [for (final g in j['groups'] as List) CarnetGroup.fromJson(g as Json)],
  );

  final List<CarnetTotal> totals;
  final List<CarnetStep> upcoming;
  final List<CarnetGroup> groups;
}

class CarnetTotal {
  CarnetTotal({required this.currency, required this.paidMinor, required this.receivedMinor});

  factory CarnetTotal.fromJson(Json j) => CarnetTotal(
    currency: j['currency'] as String,
    paidMinor: j['paidMinor'] as int,
    receivedMinor: j['receivedMinor'] as int,
  );

  final String currency;
  final int paidMinor;
  final int receivedMinor;
}

/// Prochaine étape : un paiement à faire (pay) ou mon tour de recevoir (receive).
class CarnetStep {
  CarnetStep({
    required this.kind,
    required this.groupId,
    required this.groupName,
    required this.cycleNumber,
    required this.dueDate,
    required this.amountMinor,
    required this.currency,
    required this.counterpart,
    required this.late,
    this.counterpartPhoto,
  });

  factory CarnetStep.fromJson(Json j) => CarnetStep(
    kind: j['kind'] as String,
    groupId: j['groupId'] as String,
    groupName: j['groupName'] as String,
    cycleNumber: j['cycleNumber'] as int,
    dueDate: j['dueDate'] as String,
    amountMinor: j['amountMinor'] as int,
    currency: j['currency'] as String,
    counterpart: j['counterpart'] as String?,
    late: j['late'] as bool,
    counterpartPhoto: j['counterpartPhoto'] as String?,
  );

  final String kind;
  final String groupId;
  final String groupName;
  final int cycleNumber;
  final String dueDate;
  final int amountMinor;
  final String currency;
  final String? counterpart;
  final bool late;

  /// Photo de la personne à payer : on la reconnaît avant d'envoyer l'argent.
  final String? counterpartPhoto;

  bool get isPayment => kind == 'pay';
}

class CarnetGroup {
  CarnetGroup({
    required this.groupId,
    required this.name,
    required this.status,
    required this.currency,
    required this.contributionAmountMinor,
    required this.myTurnCycle,
    required this.myTurnDate,
    required this.myTurnStatus,
    required this.paidCount,
    required this.paidMinor,
    required this.receivedCount,
    required this.receivedMinor,
    required this.pendingCount,
    this.goal,
    this.openConfirmed = 0,
    this.openExpected,
  });

  factory CarnetGroup.fromJson(Json j) {
    final turn = j['myTurn'] as Json?;
    final open = j['openTurn'] as Json?;
    return CarnetGroup(
      groupId: j['groupId'] as String,
      name: j['name'] as String,
      status: j['status'] as String,
      currency: j['currency'] as String,
      contributionAmountMinor: j['contributionAmountMinor'] as int,
      myTurnCycle: turn?['cycleNumber'] as int?,
      myTurnDate: turn?['dueDate'] as String?,
      myTurnStatus: turn?['status'] as String?,
      paidCount: j['paidCount'] as int,
      paidMinor: j['paidMinor'] as int,
      receivedCount: j['receivedCount'] as int,
      receivedMinor: j['receivedMinor'] as int,
      pendingCount: j['pendingCount'] as int,
      goal: j['goal'] == null ? null : GoalProgress.fromJson(j['goal'] as Json),
      openConfirmed: open?['confirmedCount'] as int? ?? 0,
      openExpected: open?['expectedCount'] as int?,
    );
  }

  final String groupId;
  final String name;
  final String status;
  final String currency;
  final int contributionAmountMinor;
  final int? myTurnCycle;
  final String? myTurnDate;
  final String? myTurnStatus;
  final int paidCount;
  final int paidMinor;
  final int receivedCount;
  final int receivedMinor;
  final int pendingCount;

  /// Mon objectif d'épargne dans cette tontine et sa progression.
  final GoalProgress? goal;

  /// Tour en cours : paiements confirmés, sur combien (null : aucun tour en cours).
  final int openConfirmed;
  final int? openExpected;
}

/// Objectif montré au groupe par un bénéficiaire (tableau des tours).
class SharedGoal {
  SharedGoal.fromJson(Json j) : kind = j['kind'] as String, label = j['label'] as String;

  final String kind;
  final String label;
}

/// Mon objectif d'épargne dans une tontine (spec/goals.md).
class SavingsGoal {
  SavingsGoal({
    required this.kind,
    required this.label,
    this.targetAmountMinor,
    this.targetDate,
    this.sharedWithGroup = false,
  });

  factory SavingsGoal.fromJson(Json j) => SavingsGoal(
    kind: j['kind'] as String,
    label: j['label'] as String,
    targetAmountMinor: j['targetAmountMinor'] as int?,
    targetDate: j['targetDate'] as String?,
    sharedWithGroup: j['sharedWithGroup'] as bool? ?? false,
  );

  final String kind;
  final String label;
  final int? targetAmountMinor;
  final String? targetDate;
  final bool sharedWithGroup;
}

/// Objectif et progression (carnet) : la mise reçue par rapport au montant visé.
class GoalProgress extends SavingsGoal {
  GoalProgress.fromJson(Json j)
    : effectiveTargetMinor = j['effectiveTargetMinor'] as int,
      progressMinor = j['progressMinor'] as int,
      progressPercent = j['progressPercent'] as int,
      reached = j['reached'] as bool,
      super(
        kind: j['kind'] as String,
        label: j['label'] as String,
        targetAmountMinor: j['targetAmountMinor'] as int?,
        targetDate: j['targetDate'] as String?,
        sharedWithGroup: j['sharedWithGroup'] as bool? ?? false,
      );

  final int effectiveTargetMinor;
  final int progressMinor;
  final int progressPercent;
  final bool reached;
}
