import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../profile/person_card.dart';
import '../theme.dart';
import 'cycle_screen.dart';

/// Entrée « À vérifier » de l'accueil : toujours visible, dorée quand une réponse est attendue.
class ToVerifyBanner extends StatelessWidget {
  const ToVerifyBanner({super.key, required this.count, required this.onTap});

  /// null : le nombre n'a pas pu être chargé.
  final int? count;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final waiting = (count ?? 0) > 0;
    return Material(
      color: waiting ? Brand.goldLight : Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: waiting ? Brand.goldDark : Brand.outline, width: waiting ? 1.5 : 1),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: const Key('open_to_verify'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              RoundIcon(
                DuoIcons.sealCheck,
                color: waiting ? Brand.goldDark : Brand.green,
                background: waiting ? Colors.white : Brand.mint,
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(t('À vérifier'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                    Text(switch (count) {
                      null => t('Voir les paiements qui attendent votre réponse'),
                      0 => t("Aucun paiement n'attend votre réponse."),
                      1 => t('1 paiement attend votre réponse'),
                      final n => t('{n} paiements attendent votre réponse', {'n': n}),
                    }, style: TextStyle(color: Brand.ink.withValues(alpha: 0.7))),
                  ],
                ),
              ),
              if (waiting) ...[
                Container(
                  constraints: const BoxConstraints(minWidth: 30, minHeight: 30),
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: Brand.goldDark, borderRadius: BorderRadius.circular(15)),
                  child: Text('$count', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                ),
                const SizedBox(width: 8),
              ],
              const Icon(AppIcons.caretRight),
            ],
          ),
        ),
      ),
    );
  }
}

/// Menu « À vérifier » : les paiements qui attendent ma réponse, toutes tontines confondues (spec/cycles.md).
class ToVerifyScreen extends StatelessWidget {
  const ToVerifyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final api = Services.of(context).api;
    return Scaffold(
      appBar: AppBar(title: Text(t('À vérifier'))),
      body: Loader<List<PaymentToVerify>>(
        load: api.paymentsToVerify,
        builder: (context, payments, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
            children: payments.isEmpty
                ? [const _NothingToVerify()]
                : [
                    Text(
                      t("Regardez d'abord votre compte Mobile Money, ou l'argent en main. Mchango ne voit pas votre argent."),
                      style: TextStyle(color: Brand.muted),
                    ),
                    for (final p in payments) _card(context, p, reload),
                  ],
          ),
        ),
      ),
    );
  }

  String _question(PaymentToVerify v) {
    final p = v.payment;
    final names = {
      'amount': formatAmount(p.amountMinor, v.currency),
      'payer': p.payerName,
      'receiver': p.receiverName,
    };
    return switch (p.myAction) {
      'validate' => t("{receiver} a confirmé avoir reçu l'argent. Validez-vous ce paiement ?", names),
      'witness' => t('Avez-vous vu {payer} remettre {amount} à {receiver} ?', names),
      _ when p.method == 'cash' || p.method == 'other' => t('Avez-vous bien reçu {amount} de {payer} ?', names),
      _ => t('{amount} de {payer} : est-ce bien arrivé dans votre compte Mobile Money ?', names),
    };
  }

  Widget _card(BuildContext context, PaymentToVerify v, Future<void> Function() reload) {
    final p = v.payment;
    final api = Services.of(context).api;
    final style = contributionStatusStyles[p.status == 'disputed' ? 'disputed' : 'declared']!;
    Future<void> answer() async {
      await api.decide(p.contributionId, p.myAction!);
      await reload();
    }

    // « J'ai reçu » se donne sur la page du tour : elle montre les vérifications à faire avant
    Future<void> open() async {
      final group = await api.group(v.groupId);
      if (!context.mounted) return;
      await Navigator.push(
        context,
        MaterialPageRoute<void>(builder: (_) => CycleScreen(group: group, cycleNumber: p.cycleNumber)),
      );
      await reload();
    }

    return PersonCard(
      key: Key('verify_${p.contributionId}'),
      name: p.payerName,
      photo: v.payerPhoto,
      ring: 50,
      color: style.color,
      track: style.background,
      details: [
        '${v.groupName} · ${t('Tour {n}', {'n': p.cycleNumber})}',
        [methodLabels[p.method] ?? p.method, if (p.txReference != null) 'ID ${p.txReference}'].join(' · '),
        if (v.isPresidentFee) t('Part du président'),
      ],
      pill: StatusPill(style.label, icon: style.icon, color: style.color, background: style.background),
      children: [
        Text(_question(v), style: const TextStyle(fontWeight: FontWeight.w700)),
        switch (p.myAction) {
          'validate' => BusyButton(label: t('Je valide'), icon: AppIcons.sealCheck, onPressed: answer),
          'witness' => BusyButton(label: t("J'ai vu la remise"), icon: AppIcons.eye, onPressed: answer),
          _ => BusyButton(label: t('Ouvrir et répondre'), icon: AppIcons.arrowRight, onPressed: open),
        },
        if (p.myAction != 'confirm')
          BusyButton(label: t('Voir le tour'), icon: AppIcons.arrowRight, outlined: true, onPressed: open),
      ],
    );
  }
}

class _NothingToVerify extends StatelessWidget {
  const _NothingToVerify();

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 12),
    child: Column(
      children: [
        const RoundIcon(DuoIcons.sealCheck, size: 84),
        const SizedBox(height: 16),
        Text(
          t("Aucun paiement n'attend votre réponse."),
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 6),
        Text(
          t("Un paiement apparaît ici quand c'est à vous de répondre."),
          textAlign: TextAlign.center,
          style: TextStyle(color: Brand.muted),
        ),
      ],
    ),
  );
}
