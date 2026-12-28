import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../profile/person_card.dart';
import '../theme.dart';

/// Rubrique du président : les paiements déclarés, pas encore confirmés. Il valide après le
/// « J'ai reçu » du bénéficiaire, jamais à sa place. Toujours visible, même vide.
class PaymentsToConfirm extends StatefulWidget {
  const PaymentsToConfirm({
    super.key,
    required this.group,
    required this.onOpen,
    required this.onChanged,
    this.shownCycle,
    this.refresh,
  });

  /// Tour déjà détaillé sur la page, avec ses boutons : ses paiements ne sont pas répétés ici, et la
  /// rubrique disparaît s'il ne reste rien d'autre.
  final int? shownCycle;
  final Listenable? refresh;

  final Group group;
  final void Function(int cycleNumber) onOpen;

  /// Un paiement vient d'être validé : le tableau des tours a pu changer.
  final VoidCallback onChanged;

  @override
  State<PaymentsToConfirm> createState() => _PaymentsToConfirmState();
}

class _PaymentsToConfirmState extends State<PaymentsToConfirm> with Refreshed {
  Future<List<PaymentToConfirm>>? _payments;

  @override
  Listenable? get refresh => widget.refresh;

  Future<List<PaymentToConfirm>> _load() async => [
    for (final p in await Services.of(context).api.paymentsToConfirm(widget.group.id))
      if (p.cycleNumber != widget.shownCycle) p,
  ];

  @override
  Future<void> reload() async => setState(() {
    _payments = _load();
  });

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _payments ??= _load();
  }

  Future<void> _decide(PaymentToConfirm p) async {
    await Services.of(context).api.decide(p.contributionId, p.myAction!);
    widget.onChanged();
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<PaymentToConfirm>>(
    future: _payments,
    builder: (context, snapshot) {
      if (widget.shownCycle != null && (snapshot.data?.isEmpty ?? true)) return const SizedBox.shrink();
      return Column(
        key: const Key('payments_to_confirm'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SizedBox(height: 16),
          Text(t('Paiements à confirmer'), style: Theme.of(context).textTheme.titleLarge),
          _list(context, snapshot),
        ],
      );
    },
  );

  Widget _list(BuildContext context, AsyncSnapshot<List<PaymentToConfirm>> snapshot) {
          if (snapshot.hasError) {
            return TextButton(
              onPressed: () => setState(() {
                _payments = _load();
              }),
              child: Text(t('Réessayer')),
            );
          }
          final payments = snapshot.data;
          if (payments == null) return const SizedBox(height: 24);
          if (payments.isEmpty) {
            return Text(
              t("Rien à confirmer pour l'instant. Un paiement apparaît ici quand un membre touche « J'ai payé »."),
              style: TextStyle(color: Brand.muted),
            );
          }
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [for (final p in payments) _row(context, p)],
          );
  }

  Widget _row(BuildContext context, PaymentToConfirm p) {
    final photo = widget.group.members.where((m) => m.membershipId == p.payerMembershipId).firstOrNull?.photo;
    final style = contributionStatusStyles[p.status == 'disputed' ? 'disputed' : 'declared']!;
    return PersonCard(
      name: p.payerName,
      photo: photo,
      title: t('{payer} à {receiver}', {'payer': p.payerName, 'receiver': p.receiverName}),
      ring: 50,
      color: style.color,
      track: style.background,
      details: [
        '${t('Tour {n}', {'n': p.cycleNumber})} · ${formatAmount(p.amountMinor, widget.group.currency)}',
        [methodLabels[p.method] ?? p.method, if (p.txReference != null) 'ID ${p.txReference}'].join(' · '),
      ],
      pill: StatusPill(style.label, icon: style.icon, color: style.color, background: style.background),
      onTap: () => widget.onOpen(p.cycleNumber),
      children: [
        if (!p.started)
          Text(
            t("Ce tour n'a pas encore commencé. « J'ai reçu » apparaîtra quand le tour précédent sera terminé."),
            style: TextStyle(color: Brand.muted),
          )
        else if (p.waitingFor.isNotEmpty)
          Text(t('En attente de : {names}', {'names': p.waitingFor.join(', ')}), style: TextStyle(color: Brand.muted)),
        if (p.myAction == 'validate')
          BusyButton(label: t('Je valide'), icon: AppIcons.sealCheck, onPressed: () => _decide(p)),
        if (p.myAction == 'witness')
          BusyButton(label: t("J'ai vu la remise"), icon: AppIcons.eye, onPressed: () => _decide(p)),
        // « J'ai reçu » se fait sur la page du tour : elle montre les vérifications à faire avant
        if (p.myAction == 'confirm')
          BusyButton(
            label: t('Ouvrir le tour {n}', {'n': p.cycleNumber}),
            icon: AppIcons.arrowRight,
            onPressed: () async => widget.onOpen(p.cycleNumber),
          ),
      ],
    );
  }
}
