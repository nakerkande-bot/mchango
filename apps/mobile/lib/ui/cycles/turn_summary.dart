import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../profile/member_avatar.dart';
import '../profile/person_card.dart';
import '../theme.dart';

/// En tête d'un tour : la personne qui reçoit, en grand, combien, et où en sont les paiements.
class TurnSummary extends StatelessWidget {
  const TurnSummary({super.key, required this.group, required this.cycle, required this.beneficiary});

  final Group group;
  final CycleDetail cycle;
  final Member? beneficiary;

  @override
  Widget build(BuildContext context) {
    int count(bool Function(String) test) => cycle.payers.where((p) => test(p.status)).length;
    final total = cycle.payers.length;
    final paid = count((s) => s == 'confirmed');
    final toCheck = count((s) => s == 'declared' || s == 'disputed');
    // Travailleurs : on ne compte pas ce que je n'ai pas le droit de voir
    final hidden = count((s) => s == 'private') > 0;
    final cancelled = cycle.status == 'cancelled';
    final b = beneficiary;
    return Column(
      key: const Key('current_cycle'),
      children: [
        if (b != null && !cancelled)
          ProgressRing(
            value: hidden || total == 0 ? 0 : 100 * paid ~/ total,
            color: Brand.green,
            track: Brand.mint,
            size: 124,
            child: MemberAvatar(name: b.fullName, photo: b.photo, radius: 53),
          ),
        const SizedBox(height: 10),
        Text(
          cancelled
              ? t('Tour {n}', {'n': cycle.cycleNumber})
              : t('Tour {n} · reçoit le {date}', {'n': cycle.cycleNumber, 'date': formatShortDay(cycle.dueDate)}),
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 15, color: Brand.muted),
        ),
        Text(
          cancelled
              ? t('Annulé')
              : cycle.iAmBeneficiary
              ? t('Vous recevez ce tour')
              : b?.fullName ?? '',
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 22, height: 1.25, letterSpacing: -0.3, fontWeight: FontWeight.w700),
        ),
        if (!cancelled)
          Text(
            // Le président qui collecte ajoute sa part à la remise : il ne se paie pas lui-même
            formatAmount(cycle.remittance?.amountMinor ?? group.contributionAmountMinor * total, group.currency),
            style: const TextStyle(fontSize: 19, height: 1.4, fontWeight: FontWeight.w700, color: Brand.green),
          ),
        if (cycle.status != 'open') ...[
          const SizedBox(height: 8),
          StatusPill(
            cycleStatusLabels[cycle.status] ?? cycle.status,
            icon: switch (cycle.status) {
              'completed' => AppIcons.checkCircleFill,
              'cancelled' => AppIcons.prohibit,
              _ => AppIcons.calendarBlank,
            },
            color: cycle.status == 'completed' ? Brand.success : Brand.muted,
            background: cycle.status == 'completed' ? Brand.successBg : Brand.neutral,
          ),
        ],
        if (cancelled)
          Padding(
            key: const Key('cycle_cancelled'),
            padding: const EdgeInsets.only(top: 10),
            child: Text(
              t("Ce tour est annulé : la personne n'est plus dans la tontine. Personne n'a à payer."),
              textAlign: TextAlign.center,
            ),
          )
        else if (!hidden && total > 0) ...[
          const SizedBox(height: 14),
          PaymentSegments(paid: paid, toCheck: toCheck, waiting: total - paid - toCheck),
          const SizedBox(height: 8),
          Text(
            t('Payé : {paid} · À vérifier : {check} · En attente : {wait}', {
              'paid': paid,
              'check': toCheck,
              'wait': total - paid - toCheck,
            }),
            key: const Key('turn_counts'),
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 14, color: Brand.muted),
          ),
        ],
      ],
    );
  }
}

/// Un segment par personne : payé (vert), à vérifier (doré), en attente (gris). Le détail est écrit dessous.
class PaymentSegments extends StatelessWidget {
  const PaymentSegments({super.key, required this.paid, required this.toCheck, required this.waiting});

  final int paid;
  final int toCheck;
  final int waiting;

  @override
  Widget build(BuildContext context) {
    final parts = [(paid, Brand.green), (toCheck, Brand.gold), (waiting, Brand.ink.withValues(alpha: 0.12))];
    // Au-delà de 12 personnes, une barre par état : des segments trop fins ne se voient plus
    final many = paid + toCheck + waiting > 12;
    Widget bar(Color color, int flex) => Expanded(
      flex: flex,
      child: Container(
        height: 7,
        margin: const EdgeInsets.symmetric(horizontal: 2),
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(4)),
      ),
    );
    return Row(
      children: [
        for (final (n, color) in parts)
          if (many) ...[if (n > 0) bar(color, n)] else for (var i = 0; i < n; i++) bar(color, 1),
      ],
    );
  }
}
