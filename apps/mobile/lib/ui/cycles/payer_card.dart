import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../profile/person_card.dart';
import '../sms/received_sms.dart';
import '../theme.dart';
import 'mark_cash.dart';
import 'payment_checks.dart';

/// Un payeur d'un tour : où en est son paiement, et ce que je peux répondre.
class PayerCard extends StatelessWidget {
  const PayerCard({
    super.key,
    required this.group,
    required this.cycle,
    required this.row,
    required this.onDecide,
    required this.onReceipt,
    required this.onMarked,
  });

  final Group group;
  final CycleDetail cycle;
  final PayerRow row;
  final void Function(Contribution c, String decision) onDecide;
  final void Function(String contributionId) onReceipt;
  final VoidCallback onMarked;

  @override
  Widget build(BuildContext context) {
    final p = row;
    final style = contributionStatusStyles[p.status]!;
    final c = p.contribution;
    final me = cycle.myMembershipId;
    final open = p.status == 'declared' || p.status == 'disputed';
    final canConfirm =
        cycle.canConfirmPayments && open && c != null && !p.hasDecision(me, 'confirm');
    final canWitness =
        c != null && c.method == 'cash' && c.witnessMembershipId == me && open && !p.hasDecision(me, 'witness');
    final canValidate = c != null && group.isPresident && p.awaitingPresident;
    final canDispute =
        p.status == 'declared' &&
        // Après « J'ai reçu », on ne conteste plus
        ((cycle.iReceivePayments && !p.hasDecision(me, 'confirm')) || c?.witnessMembershipId == me || canValidate);

    final payer = group.member(p.membershipId);
    // Espèces payées chez le président : lui aussi peut marquer, sauf quand c'est lui qui reçoit
    final canMark = group.isPresident && !cycle.iReceivePayments && payer != null && p.membershipId != me &&
        (cycle.status == 'open' || cycle.status == 'upcoming') && (p.status == 'expected' || p.status == 'late');

    // Le président qui collecte ne répond pas depuis 48 h : le payeur le signale au groupe
    final canReport =
        group.presidentCollects && p.membershipId == me && c != null && c.canReport &&
        !p.hasDecision(cycle.receiverMembershipId, 'confirm');

    final details = <String>[
      if (c != null) methodLabels[c.method] ?? c.method,
      if (c?.txReference != null) 'ID ${c!.txReference}',
      if (c?.witnessMembershipId != null)
        t('témoin : {name}', {'name': group.member(c!.witnessMembershipId!)?.fullName ?? '?'}),
      if (c?.isLate == true) t('en retard'),
    ];

    return PersonCard(
      name: p.fullName,
      photo: group.member(p.membershipId)?.photo,
      title: p.membershipId == me ? t('{name} (vous)', {'name': p.fullName}) : null,
      // Anneau plein : payé ; à moitié : déclaré, pas encore confirmé
      ring: switch (p.status) {
        'confirmed' => 100,
        'declared' || 'disputed' => 50,
        _ => null,
      },
      color: style.color,
      track: style.background,
      details: [if (details.isNotEmpty) details.join(' · ')],
      pill: StatusPill(style.label, icon: style.icon, color: style.color, background: style.background),
      trailing: p.status == 'confirmed'
          ? IconButton(
              tooltip: t('Reçu'),
              style: roundIconStyle,
              icon: const Icon(AppIcons.receipt),
              onPressed: () => onReceipt(c!.id),
            )
          : null,
      children: [
        if (c?.risk != null && open) RiskBadge(risk: c!.risk!),
        if (p.awaitingPresident) Text(t('Le bénéficiaire a confirmé avoir reçu. Le président doit encore valider.')),
        if (canMark)
          MarkCashButton(
            group: group,
            cycleNumber: cycle.cycleNumber,
            payer: payer,
            beneficiaryName: group.member(cycle.receiverMembershipId)?.fullName ?? '',
            onMarked: onMarked,
          ),
        if (canConfirm && c.txReference != null)
          ReceivedSms(txReference: c.txReference!, amountMinor: c.amountMinor, currency: group.currency),
        if (canReport) ...[
          Text(t("Le président n'a pas répondu depuis plus de 48 heures.")),
          OutlinedButton.icon(
            key: const Key('report_payment'),
            icon: const Icon(AppIcons.warningOctagon),
            label: Text(t('Il y a un problème')),
            onPressed: () => onDecide(c, 'report'),
          ),
        ],
        if (canConfirm || canWitness || canValidate || canDispute)
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (canConfirm)
                FilledButton.icon(
                  icon: const Icon(AppIcons.check),
                  label: Text(t("J'ai reçu")),
                  onPressed: () => onDecide(c, 'confirm'),
                ),
              if (canConfirm && c.txReference != null)
                OutlinedButton.icon(
                  key: const Key('check_sms'),
                  icon: const Icon(AppIcons.clipboardText),
                  label: Text(t('Vérifier avec mon SMS')),
                  onPressed: () => checkWithSms(context, c, group.currency),
                ),
              if (canValidate)
                FilledButton.icon(
                  icon: const Icon(AppIcons.sealCheck),
                  label: Text(t('Je valide')),
                  onPressed: () => onDecide(c, 'validate'),
                ),
              if (canWitness)
                FilledButton.icon(
                  icon: const Icon(AppIcons.eye),
                  label: Text(t("J'ai vu la remise")),
                  onPressed: () => onDecide(c, 'witness'),
                ),
              if (canDispute)
                OutlinedButton.icon(
                  icon: const Icon(AppIcons.warningOctagon),
                  label: Text(t('Il y a un problème')),
                  onPressed: () => onDecide(c!, 'dispute'),
                ),
            ],
          ),
      ],
    );
  }
}
