import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../sms/operator_sms.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../theme.dart';

/// Ce que dit le SMS collé, comparé à la cotisation attendue.
class SmsCheck extends StatelessWidget {
  const SmsCheck({super.key, required this.sms, required this.expectedMinor, required this.currency});

  final OperatorSms sms;
  final int expectedMinor;
  final String currency;

  @override
  Widget build(BuildContext context) {
    final amountOk = sms.amountMinor == expectedMinor && sms.currency == currency;
    final amountText = sms.amountMinor == null || sms.currency == null
        ? t('montant non trouvé dans le SMS')
        : formatAmount(sms.amountMinor!, sms.currency!);
    final stale = sms.isStale(DateTime.now());
    final unknownFormat = sms.format == SmsFormat.generic;
    final allOk = amountOk && !stale && !unknownFormat;
    Widget line(bool ok, String text) => Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Row(
        children: [
          Icon(ok ? AppIcons.checkCircleFill : AppIcons.warningFill, size: 18, color: ok ? Brand.green : Brand.goldDark),
          const SizedBox(width: 6),
          Expanded(child: Text(text)),
        ],
      ),
    );
    return Card(
      key: const Key('sms_check'),
      color: allOk ? Brand.mint : Brand.goldLight,
      margin: const EdgeInsets.only(top: 8),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(t('ID trouvé : {id}', {'id': sms.txId}), style: const TextStyle(fontWeight: FontWeight.w600)),
            line(
              amountOk,
              amountOk
                  ? t('Montant du SMS : {amount}, comme la cotisation.', {'amount': amountText})
                  : t('Montant du SMS : {amount}. La cotisation est de {expected} : vérifiez.', {
                      'amount': amountText,
                      'expected': formatAmount(expectedMinor, currency),
                    }),
            ),
            if (stale)
              line(false, t('Ce SMS date du {date} : collez celui du paiement de ce tour.', {'date': formatDate(sms.date!.toIso8601String().substring(0, 10))})),
            if (unknownFormat)
              line(false, t("Forme de SMS inhabituelle : vérifiez qu'il vient bien de votre opérateur.")),
          ],
        ),
      ),
    );
  }
}
