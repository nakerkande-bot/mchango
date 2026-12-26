import 'president_fee_card.dart';

import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../profile/member_avatar.dart';
import '../profile/person_card.dart';
import '../theme.dart';
import '../receipts/receipt_screen.dart';
import '../sms/received_sms.dart';
import 'declare_screen.dart';
import 'mark_cash.dart';
import 'next_turn_card.dart';
import 'payment_checks.dart';
import '../../l10n/l10n.dart';

/// Un tour : qui reçoit, qui a payé, et ce que j'ai à faire (payer, confirmer, témoigner).
class CycleScreen extends StatefulWidget {
  const CycleScreen({super.key, required this.group, required this.cycleNumber});

  final Group group;
  final int cycleNumber;

  @override
  State<CycleScreen> createState() => _CycleScreenState();
}

class _CycleScreenState extends State<CycleScreen> {
  int _version = 0;

  Group get g => widget.group;

  Member? _member(String membershipId) {
    for (final m in g.members) {
      if (m.membershipId == membershipId) return m;
    }
    return null;
  }

  void _reload() => setState(() => _version++);

  Future<void> _push(Widget screen) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    _reload();
  }

  Future<void> _decide(Contribution c, String decision) async {
    String? note;
    bool? riskAcknowledged;
    String? receivedTxReference;
    if (decision == 'dispute') {
      note = await askReason(context);
      if (note == null || !mounted) return;
    }
    // Score orange ou rouge : vérification avant « J'ai reçu » (le serveur l'exige aussi)
    final level = c.risk?.level;
    if (decision == 'confirm' && (level == 'orange' || level == 'red')) {
      final check = await riskCheck(context, c);
      if (check == null) return;
      riskAcknowledged = true;
      receivedTxReference = check.receivedTxReference;
    }
    if (!mounted) return;
    final result = await Services.of(context).api.decide(
      c.id,
      decision,
      note: note,
      riskAcknowledged: riskAcknowledged,
      receivedTxReference: receivedTxReference,
    );
    if (!mounted) return;
    showInfo(context, switch (result.status) {
      'confirmed' =>
        result.cycleStatus == 'completed'
            ? t('Cotisation confirmée. Tous ont payé : le tour est terminé.')
            : t('Cotisation confirmée.'),
      'disputed' => t('Contestation enregistrée. Le groupe la voit.'),
      _ => t('Réponse enregistrée. En attente des autres confirmations.'),
    });
    _reload();
  }

  /// Dernier tour chargé : ce que le bouton « Écouter » lit.
  CycleDetail? _cycle;

  /// Qui reçoit, quand, ce que je dois faire, où en sont les paiements.
  String _speech() {
    final c = _cycle;
    if (c == null) return t('Tour {n}', {'n': widget.cycleNumber});
    final mine = c.myRow;
    final paid = c.payers.where((p) => p.status == 'confirmed').length;
    return spoken([
      t('Tour {n}', {'n': c.cycleNumber}),
      if (c.status == 'cancelled')
        t("Ce tour est annulé : la personne n'est plus dans la tontine. Personne n'a à payer.")
      else
        c.iAmBeneficiary
            ? t('Vous recevez ce tour')
            : t('Qui reçoit : {name}', {'name': _member(c.beneficiaryMembershipId)?.fullName}),
      '${t('Date du tour')} : ${formatDate(c.dueDate)}',
      if (mine != null) '${t('Vous')} : ${contributionStatusStyles[mine.status]?.label ?? ''}',
      if (c.status != 'cancelled') t('Payé : {done} sur {total}', {'done': paid, 'total': c.payers.length}),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(t('Tour {n}', {'n': widget.cycleNumber})),
        actions: [ListenButton(text: _speech)],
      ),
      body: Loader<CycleDetail>(
        key: ValueKey(_version),
        load: () async => _cycle = await Services.of(context).api.cycle(g.id, widget.cycleNumber),
        builder: (context, cycle, reload) {
          final beneficiary = _member(cycle.beneficiaryMembershipId);
          final myRow = cycle.myRow;
          final cancelled = cycle.status == 'cancelled';
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (cycle.status == 'completed')
                  NextTurnCard(
                    group: g,
                    onOpen: (n) => Navigator.pushReplacement(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => CycleScreen(group: g, cycleNumber: n),
                      ),
                    ),
                  ),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            if (beneficiary != null) ...[
                              MemberAvatar(name: beneficiary.fullName, photo: beneficiary.photo, radius: 44),
                              const SizedBox(width: 12),
                            ],
                            Expanded(
                              child: Text(
                                cancelled
                                    ? t('Annulé')
                                    : cycle.iAmBeneficiary
                                    ? t('Vous recevez ce tour')
                                    : t('Qui reçoit : {name}', {'name': beneficiary?.fullName}),
                                style: Theme.of(context).textTheme.titleLarge,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        InfoRow(t("Date du tour"), formatDate(cycle.dueDate), icon: AppIcons.calendarBlank),
                        InfoRow(t('Statut'), cycleStatusLabels[cycle.status] ?? cycle.status, icon: AppIcons.flag),
                        if (cancelled)
                          Padding(
                            key: const Key('cycle_cancelled'),
                            padding: const EdgeInsets.only(top: 8),
                            child: Text(
                              t("Ce tour est annulé : la personne n'est plus dans la tontine. Personne n'a à payer."),
                            ),
                          )
                        else
                          InfoRow(
                            t('Chaque membre verse'),
                            formatAmount(g.contributionAmountMinor, g.currency),
                            icon: AppIcons.money,
                          ),
                      ],
                    ),
                  ),
                ),
                if (myRow != null && beneficiary != null) _myPart(context, cycle, myRow, beneficiary),
                if (cycle.presidentFee != null)
                  PresidentFeeCard(
                    groupId: g.id,
                    cycleNumber: cycle.cycleNumber,
                    fee: cycle.presidentFee!,
                    myMembershipId: cycle.myMembershipId,
                    currency: g.currency,
                    onChanged: reload,
                  ),
                if (!cancelled) const SizedBox(height: 16),
                if (!cancelled) Text(t('Paiements'), style: Theme.of(context).textTheme.titleMedium),
                if (cycle.privateStatuses)
                  Padding(
                    key: const Key('private_statuses_note'),
                    padding: const EdgeInsets.only(top: 4, bottom: 4),
                    child: Text(
                      t(
                        'Tontine de travailleurs : seuls le payeur, le bénéficiaire et le président voient où en est chaque paiement.',
                      ),
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ),
                // Sans déclaration, rien à confirmer : on le dit, au lieu de laisser chercher le bouton
                if (cycle.iAmBeneficiary &&
                    cycle.status == 'open' &&
                    cycle.payers.any((p) => p.status == 'expected' || p.status == 'late'))
                  Padding(
                    key: const Key('confirm_hint'),
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Text(
                      t(
                        "Le bouton « J'ai reçu » apparaît ici quand un membre déclare son paiement avec « J'ai payé ».",
                      ),
                    ),
                  ),
                if (cycle.iAmBeneficiary && cycle.status == 'upcoming')
                  Padding(
                    key: const Key('not_started'),
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Text(
                      t(
                        "Ce tour n'a pas encore commencé. « J'ai reçu » apparaîtra quand le tour précédent sera terminé.",
                      ),
                    ),
                  ),
                for (final p in cycle.payers) _payerTile(context, cycle, p),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _myPart(BuildContext context, CycleDetail cycle, PayerRow me, Member beneficiary) {
    final closed = cycle.status == 'completed' || cycle.status == 'cancelled';
    return Card(
      color: Theme.of(context).colorScheme.secondaryContainer,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: switch (me.status) {
            'expected' || 'late' when !closed => [
              Text(
                t('Payez {amount} à {name}', {
                  'amount': formatAmount(g.contributionAmountMinor, g.currency),
                  'name': beneficiary.fullName,
                }),
                style: Theme.of(context).textTheme.titleMedium,
              ),
              Text(t('Numéro : {phone}', {'phone': beneficiary.phone})),
              if (me.status == 'late') Text(t("⚠ La date est passée")),
              const SizedBox(height: 12),
              BusyButton(
                label: t("J'ai payé"),
                icon: AppIcons.check,
                onPressed: () =>
                    _push(DeclareScreen(group: g, cycleNumber: cycle.cycleNumber, beneficiary: beneficiary)),
              ),
            ],
            'declared' => [Text(t('Votre paiement est déclaré. En attente de confirmation.'))],
            'disputed' => [Text(t('Votre paiement est contesté. Parlez-en avec le bénéficiaire.'))],
            'confirmed' => [
              Text(t('Votre paiement est confirmé.')),
              const SizedBox(height: 8),
              BusyButton(
                label: t('Voir mon reçu'),
                icon: AppIcons.receipt,
                outlined: true,
                onPressed: () => _push(ReceiptScreen(contributionId: me.contribution!.id)),
              ),
            ],
            _ => [Text(t('Ce tour est clos.'))],
          },
        ),
      ),
    );
  }

  Widget _payerTile(BuildContext context, CycleDetail cycle, PayerRow p) {
    final style = contributionStatusStyles[p.status]!;
    final c = p.contribution;
    final me = cycle.myMembershipId;
    final open = p.status == 'declared' || p.status == 'disputed';
    final canConfirm =
        cycle.iAmBeneficiary && cycle.status != 'upcoming' && open && c != null && !p.hasDecision(me, 'confirm');
    final canWitness =
        c != null && c.method == 'cash' && c.witnessMembershipId == me && open && !p.hasDecision(me, 'witness');
    final canValidate = c != null && g.isPresident && p.awaitingPresident;
    final canDispute =
        p.status == 'declared' &&
        // Après « J'ai reçu », le bénéficiaire ne conteste plus
        ((cycle.iAmBeneficiary && !p.hasDecision(me, 'confirm')) || c?.witnessMembershipId == me || canValidate);

    final payer = _member(p.membershipId);
    // Espèces payées chez le président : lui aussi peut marquer, sauf quand c'est lui qui reçoit
    final canMark = g.isPresident && !cycle.iAmBeneficiary && payer != null && p.membershipId != me &&
        (cycle.status == 'open' || cycle.status == 'upcoming') && (p.status == 'expected' || p.status == 'late');

    final details = <String>[
      if (c != null) methodLabels[c.method] ?? c.method,
      if (c?.txReference != null) 'ID ${c!.txReference}',
      if (c?.witnessMembershipId != null)
        t('témoin : {name}', {'name': _member(c!.witnessMembershipId!)?.fullName ?? '?'}),
      if (c?.isLate == true) t('en retard'),
    ];

    return PersonCard(
      name: p.fullName,
      photo: _member(p.membershipId)?.photo,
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
              onPressed: () => _push(ReceiptScreen(contributionId: c!.id)),
            )
          : null,
      children: [
        if (c?.risk != null && open) RiskBadge(risk: c!.risk!),
        if (p.awaitingPresident) Text(t('Le bénéficiaire a confirmé avoir reçu. Le président doit encore valider.')),
        if (canMark)
          MarkCashButton(
            group: g,
            cycleNumber: cycle.cycleNumber,
            payer: payer,
            beneficiaryName: _member(cycle.beneficiaryMembershipId)?.fullName ?? '',
            onMarked: _reload,
          ),
        if (canConfirm && c.txReference != null)
          ReceivedSms(txReference: c.txReference!, amountMinor: c.amountMinor, currency: g.currency),
        if (canConfirm || canWitness || canValidate || canDispute)
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (canConfirm)
                FilledButton.icon(
                  icon: const Icon(AppIcons.check),
                  label: Text(t("J'ai reçu")),
                  onPressed: () => _guard(() => _decide(c, 'confirm')),
                ),
              if (canConfirm && c.txReference != null)
                OutlinedButton.icon(
                  key: const Key('check_sms'),
                  icon: const Icon(AppIcons.clipboardText),
                  label: Text(t('Vérifier avec mon SMS')),
                  onPressed: () => checkWithSms(context, c, g.currency),
                ),
              if (canValidate)
                FilledButton.icon(
                  icon: const Icon(AppIcons.sealCheck),
                  label: Text(t('Je valide')),
                  onPressed: () => _guard(() => _decide(c, 'validate')),
                ),
              if (canWitness)
                FilledButton.icon(
                  icon: const Icon(AppIcons.eye),
                  label: Text(t("J'ai vu la remise")),
                  onPressed: () => _guard(() => _decide(c, 'witness')),
                ),
              if (canDispute)
                OutlinedButton.icon(
                  icon: const Icon(AppIcons.warningOctagon),
                  label: Text(t('Il y a un problème')),
                  onPressed: () => _guard(() => _decide(c!, 'dispute')),
                ),
            ],
          ),
      ],
    );
  }

  Future<void> _guard(Future<void> Function() action) async {
    try {
      await action();
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }
}
