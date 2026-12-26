import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../sms/sms_inbox.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import 'sms_watcher.dart';

/// Payeur : « J'ai payé » se remplit avec le SMS de l'opérateur. Il reste un seul geste, dire oui.
class SentSms extends StatelessWidget {
  const SentSms({
    super.key,
    required this.amountMinor,
    required this.currency,
    required this.to,
    this.toPhone,
    required this.onYes,
  });

  final int amountMinor;
  final String currency;

  /// Nom de celui ou celle qui doit recevoir.
  final String to;
  final String? toPhone;
  final Future<void> Function(FoundSms found) onYes;

  @override
  Widget build(BuildContext context) => SmsWatcher(
    days: 3,
    why: t('Remplir tout seul avec le SMS du paiement ?'),
    builder: (context, all, search) {
      final found = matchingSent(all, amountMinor: amountMinor, currency: currency, toPhone: toPhone);
      final amount = formatAmount(amountMinor, currency);
      if (found.isEmpty) {
        final wait = t("Payez {amount} à {name}, puis revenez ici : le SMS sera trouvé tout seul.", {'amount': amount, 'name': to});
        return SmsPanel(
          key: const Key('sms_none'),
          title: t('Pas encore de SMS pour ce paiement'),
          speech: wait,
          children: [
            Text(wait),
            BusyButton(label: t('Chercher encore'), icon: AppIcons.arrowsClockwise, outlined: true, onPressed: search),
          ],
        );
      }
      return Column(
        children: [
          for (final f in found)
            SmsPanel(
              key: Key('sms_found_${f.sms.txId}'),
              good: true,
              title: t('Paiement trouvé : {amount}', {'amount': amount}),
              speech: t('Paiement trouvé : {amount}. Avez-vous payé {name} avec ce SMS ?', {'amount': amount, 'name': to}),
              children: [
                Text(
                  [
                    methodLabels[f.method] ?? t('Mobile money'),
                    formatDateTime(f.receivedAt),
                    'ID ${f.sms.txId}',
                  ].join('\n'),
                ),
                Text(
                  t('Avez-vous payé {name} avec ce SMS ?', {'name': to}),
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                BusyButton(label: t("Oui, c'est ça"), icon: AppIcons.check, onPressed: () => onYes(f)),
              ],
            ),
        ],
      );
    },
  );
}
