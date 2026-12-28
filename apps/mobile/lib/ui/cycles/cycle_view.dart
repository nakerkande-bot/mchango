import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../bottom_action.dart';
import '../common.dart';
import '../receipts/receipt_screen.dart';
import '../theme.dart';
import 'cycle_screen.dart';
import 'decide_payment.dart';
import 'declare_screen.dart';
import 'next_turn_card.dart';
import 'payee_number.dart';
import 'payer_card.dart';
import 'president_fee_card.dart';
import 'turn_summary.dart';

/// Un tour, de haut en bas : qui reçoit, où en sont les paiements, chaque payeur ; « J'ai payé » fixe en bas.
/// Sert à la page d'un tour et à l'onglet « Tour » d'une tontine, qui ajoute ses rubriques autour.
class CycleView extends StatefulWidget {
  const CycleView({
    super.key,
    required this.group,
    required this.cycleNumber,
    this.before = const [],
    this.after = const [],
    this.refresh,
    this.onChanged,
    this.onLoaded,
  });

  final Group group;
  final int cycleNumber;

  /// Rubriques de la tontine, montrées même si le tour ne se charge pas.
  final List<Widget> before;
  final List<Widget> after;
  final Listenable? refresh;

  /// Un paiement a changé. Sans lui, la vue se recharge seule.
  final VoidCallback? onChanged;
  final ValueChanged<CycleDetail>? onLoaded;

  @override
  State<CycleView> createState() => _CycleViewState();
}

class _CycleViewState extends State<CycleView> with Refreshed {
  Future<CycleDetail>? _cycle;

  Group get g => widget.group;

  @override
  Listenable? get refresh => widget.refresh;

  Future<CycleDetail> _load() async {
    final cycle = await Services.of(context).api.cycle(g.id, widget.cycleNumber);
    widget.onLoaded?.call(cycle);
    return cycle;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _cycle ??= _load();
  }

  @override
  Future<void> reload() async {
    final next = _load();
    setState(() {
      _cycle = next;
    });
    await next.then<void>((_) {}, onError: (_) {});
  }

  void _changed() {
    if (!mounted) return;
    widget.onChanged == null ? reload() : widget.onChanged!();
  }

  Future<void> _push(Widget screen) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    _changed();
  }

  Future<void> _decide(Contribution c, String decision) async {
    try {
      if (await decidePayment(context, c, decision)) _changed();
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<CycleDetail>(
    future: _cycle,
    builder: (context, snapshot) {
      final cycle = snapshot.data;
      final beneficiary = cycle == null ? null : g.member(cycle.beneficiaryMembershipId);
      return Column(
        children: [
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async => _changed(),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
                children: [
                  ...widget.before,
                  if (snapshot.hasError)
                    LoadError(error: snapshot.error!, onRetry: reload)
                  else if (cycle == null)
                    const Padding(padding: EdgeInsets.symmetric(vertical: 60), child: Waiting())
                  else
                    ..._content(cycle, beneficiary),
                  ...widget.after,
                ],
              ),
            ),
          ),
          if (cycle != null && !snapshot.hasError && cycle.iMustPay && beneficiary != null)
            BottomAction(
              child: FilledButton.icon(
                key: const Key('pay'),
                icon: const Icon(AppIcons.check),
                label: Text(
                  t("J'ai payé {amount}", {'amount': formatAmount(g.contributionAmountMinor, g.currency)}),
                  textAlign: TextAlign.center,
                ),
                onPressed: () =>
                    _push(DeclareScreen(group: g, cycleNumber: cycle.cycleNumber, beneficiary: beneficiary)),
              ),
            ),
        ],
      );
    },
  );

  List<Widget> _content(CycleDetail cycle, Member? beneficiary) {
    final myRow = cycle.myRow;
    final cancelled = cycle.status == 'cancelled';
    Widget hint(String key, String text) => Padding(
      key: Key(key),
      padding: const EdgeInsets.only(top: 6),
      child: Text(text, style: TextStyle(color: Brand.muted)),
    );
    return [
      if (cycle.status == 'completed')
        NextTurnCard(
          group: g,
          onOpen: (n) => Navigator.pushReplacement(
            context,
            MaterialPageRoute<void>(builder: (_) => CycleScreen(group: g, cycleNumber: n)),
          ),
        ),
      TurnSummary(group: g, cycle: cycle, beneficiary: beneficiary),
      if (myRow != null && beneficiary != null) ...[
        const SizedBox(height: 18),
        _MyPart(
          group: g,
          cycle: cycle,
          me: myRow,
          beneficiary: beneficiary,
          onReceipt: () => _push(ReceiptScreen(contributionId: myRow.contribution!.id)),
        ),
      ],
      if (cycle.presidentFee != null)
        PresidentFeeCard(
          groupId: g.id,
          cycleNumber: cycle.cycleNumber,
          fee: cycle.presidentFee!,
          myMembershipId: cycle.myMembershipId,
          currency: g.currency,
          onChanged: () async => _changed(),
        ),
      if (!cancelled) ...[
        const SizedBox(height: 20),
        Text(t('Paiements'), style: Theme.of(context).textTheme.titleLarge),
      ],
      if (cycle.privateStatuses)
        hint(
          'private_statuses_note',
          t(
            'Tontine de travailleurs : seuls le payeur, le bénéficiaire et le président voient où en est chaque paiement.',
          ),
        ),
      // Sans déclaration, rien à confirmer : on le dit, au lieu de laisser chercher le bouton
      if (cycle.iAmBeneficiary &&
          cycle.status == 'open' &&
          cycle.payers.any((p) => p.status == 'expected' || p.status == 'late'))
        hint(
          'confirm_hint',
          t("Le bouton « J'ai reçu » apparaît ici quand un membre déclare son paiement avec « J'ai payé »."),
        ),
      if (cycle.iAmBeneficiary && cycle.status == 'upcoming')
        hint(
          'not_started',
          t("Ce tour n'a pas encore commencé. « J'ai reçu » apparaîtra quand le tour précédent sera terminé."),
        ),
      for (final p in cycle.payers)
        PayerCard(
          group: g,
          cycle: cycle,
          row: p,
          onDecide: _decide,
          onReceipt: (id) => _push(ReceiptScreen(contributionId: id)),
          onMarked: _changed,
        ),
    ];
  }
}

/// Ce que j'ai à faire dans ce tour, ou où en est mon paiement.
class _MyPart extends StatelessWidget {
  const _MyPart({
    required this.group,
    required this.cycle,
    required this.me,
    required this.beneficiary,
    required this.onReceipt,
  });

  final Group group;
  final CycleDetail cycle;
  final PayerRow me;
  final Member beneficiary;
  final VoidCallback onReceipt;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: cycle.iMustPay ? Colors.white : Brand.mint,
      borderRadius: BorderRadius.circular(16),
      border: cycle.iMustPay ? Border.all(color: Brand.outline) : null,
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: switch (me.status) {
        _ when cycle.iMustPay => [
          Text(
            t('Payez {amount} à {name}', {
              'amount': formatAmount(group.contributionAmountMinor, group.currency),
              'name': beneficiary.fullName,
            }),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          if (me.status == 'late')
            Text(t("⚠ La date est passée"), style: const TextStyle(color: Brand.warning, fontWeight: FontWeight.w600)),
          const SizedBox(height: 10),
          PayeeNumber(beneficiary.phone),
        ],
        'declared' => [Text(t('Votre paiement est déclaré. En attente de confirmation.'))],
        'disputed' => [Text(t('Votre paiement est contesté. Parlez-en avec le bénéficiaire.'))],
        'confirmed' => [
          Row(
            children: [
              const Icon(AppIcons.checkCircleFill, color: Brand.success),
              const SizedBox(width: 10),
              Expanded(child: Text(t('Votre paiement est confirmé.'))),
              TextButton(onPressed: onReceipt, child: Text(t('Voir mon reçu'))),
            ],
          ),
        ],
        _ => [Text(t('Ce tour est clos.'))],
      },
    ),
  );
}
