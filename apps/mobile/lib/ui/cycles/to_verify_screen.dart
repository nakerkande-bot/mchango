import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../profile/person_card.dart';
import '../theme.dart';
import '../sms/received_sms.dart';
import 'cycle_screen.dart';
import 'decide_payment.dart';
import 'payment_checks.dart';

/// Menu « À vérifier » : les paiements qui attendent ma réponse, toutes tontines confondues (spec/cycles.md).
class ToVerifyScreen extends StatelessWidget {
  const ToVerifyScreen({super.key, this.refresh, this.onCount});

  final Listenable? refresh;

  /// Combien de paiements attendent : la pastille du menu.
  final ValueChanged<int>? onCount;

  @override
  Widget build(BuildContext context) {
    final api = Services.of(context).api;
    return Scaffold(
      appBar: AppBar(
        title: Text(t('À vérifier'), style: Theme.of(context).textTheme.headlineSmall),
      ),
      body: Loader<List<PaymentToVerify>>(
        refresh: refresh,
        load: () async {
          final payments = await api.paymentsToVerify();
          onCount?.call(payments.length);
          return payments;
        },
        builder: (context, payments, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
            children: payments.isEmpty
                ? [const _NothingToVerify()]
                : [
                    Text(
                      t("Regardez d'abord votre compte, ou l'argent en main."),
                      style: TextStyle(color: Brand.muted),
                    ),
                    for (final p in payments) _card(context, p, reload),
                  ],
          ),
        ),
      ),
    );
  }

  // Le « ? » reste avec le dernier mot, jamais seul à la ligne
  String _question(PaymentToVerify v) => _ask(v).replaceAll(' ?', '\u00A0?');

  String _ask(PaymentToVerify v) {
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
    // La même réponse que sur la page du tour, avec les mêmes vérifications avant « J'ai reçu »
    Future<void> answer(String decision) async {
      if (v.isPresidentFee || v.isRemittance) {
        final note = decision == 'dispute' ? await askReason(context) : null;
        if (decision == 'dispute' && note == null) return;
        await (v.isRemittance
            ? api.decideRemittance(p.contributionId, decision, note: note)
            : api.decidePresidentFee(p.contributionId, decision, note: note));
      } else {
        final cycle = await api.cycle(v.groupId, p.cycleNumber);
        final contribution = cycle.payers
            .map((r) => r.contribution)
            .where((c) => c?.id == p.contributionId)
            .firstOrNull;
        if (!context.mounted) return;
        // Paiement déjà réglé entre-temps : la liste rechargée le dira
        if (contribution != null && !await decidePayment(context, contribution, decision)) return;
      }
      await reload();
    }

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
        if (v.isRemittance) t('Toute la somme de votre tour, remise par le président'),
      ],
      pill: StatusPill(style.label, icon: style.icon, color: style.color, background: style.background),
      children: [
        Text(_question(v), style: const TextStyle(fontSize: 17, height: 1.35, fontWeight: FontWeight.w600)),
        if (p.myAction == 'confirm' && p.txReference != null)
          ReceivedSms(txReference: p.txReference!, amountMinor: p.amountMinor, currency: v.currency),
        Row(
          children: [
            Expanded(
              flex: 2,
              // Déjà contesté, ou au président de valider : on va voir le tour
              child: p.myAction != 'validate' && p.status == 'declared'
                  ? BusyButton(label: t('Non'), outlined: true, onPressed: () => answer('dispute'))
                  : BusyButton(
                      label: t('Voir le tour'),
                      outlined: true,
                      style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 8)),
                      onPressed: open,
                    ),
            ),
            const SizedBox(width: 10),
            Expanded(
              flex: 3,
              child: BusyButton(
                label: switch (p.myAction) {
                  'validate' => t('Je valide'),
                  'witness' => t("Oui, j'ai vu"),
                  _ => t("Oui, j'ai reçu"),
                },
                icon: p.myAction == 'validate' ? AppIcons.sealCheck : AppIcons.check,
                onPressed: () => answer(p.myAction!),
              ),
            ),
          ],
        ),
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
