import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../sms/sms_inbox.dart';
import '../../util/format.dart';
import 'sms_watcher.dart';

/// Bénéficiaire : le SMS de l'argent reçu est-il sur ce téléphone ? Une aide : la personne
/// répond toujours elle-même « J'ai reçu », rien n'est confirmé à sa place.
class ReceivedSms extends StatelessWidget {
  const ReceivedSms({super.key, required this.txReference, required this.amountMinor, required this.currency});

  final String txReference;
  final int amountMinor;
  final String currency;

  @override
  Widget build(BuildContext context) => SmsWatcher(
    days: 31,
    why: t("Chercher tout seul le SMS de l'argent reçu ?"),
    builder: (context, all, _) {
      final f = receivedWithId(all, txReference);
      final ok = f != null && f.sms.amountMinor == amountMinor && f.sms.currency == currency;
      final (title, advice) = f == null
          ? (t("Pas de SMS d'argent reçu pour ce paiement"), t('Regardez votre compte Mobile Money avant de répondre.'))
          : ok
          ? (
              t('SMS trouvé : {amount} reçus', {'amount': formatAmount(amountMinor, currency)}),
              t("Même numéro et même montant. Si l'argent est bien dans votre compte, répondez « J'ai reçu »."),
            )
          : (t("SMS trouvé, mais le montant n'est pas le même"), t('Regardez votre compte Mobile Money avant de répondre.'));
      return SmsPanel(
        key: Key(f == null ? 'sms_received_none' : ok ? 'sms_received_ok' : 'sms_received_amount'),
        good: ok,
        title: title,
        speech: '$title. $advice',
        children: [Text(advice)],
      );
    },
  );
}
