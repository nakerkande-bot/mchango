import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';

/// Le numéro à qui envoyer l'argent, avec « Copier » : on ne le recopie pas à la main.
class PayeeNumber extends StatelessWidget {
  const PayeeNumber(this.phone, {super.key, this.label, this.holder});

  final String phone;

  /// Au-dessus du numéro ; « Son numéro » si absent.
  final String? label;

  /// Nom inscrit sur le compte.
  final String? holder;

  @override
  Widget build(BuildContext context) {
    final small = TextStyle(fontSize: 14, color: Brand.muted);
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 6, 6, 6),
      decoration: BoxDecoration(color: Brand.panel, borderRadius: BorderRadius.circular(14)),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label ?? t('Son numéro'), style: small),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(phone, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
                ),
                if (holder case final name?) Text(t('Au nom de {name}', {'name': name}), style: small),
              ],
            ),
          ),
          const SizedBox(width: 8),
          TextButton.icon(
            key: const Key('copy_number'),
            icon: const Icon(AppIcons.copy, size: 20),
            label: Text(t('Copier')),
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: phone));
              if (context.mounted) showInfo(context, t('Numéro copié.'));
            },
          ),
        ],
      ),
    );
  }
}

/// Les numéros du président qui collecte : ceux où payer, et rien d'autre (spec/president-collecteur.md).
class PresidentNumbers extends StatelessWidget {
  const PresidentNumbers(this.accounts, {super.key});

  final List<CollectionAccount> accounts;

  @override
  Widget build(BuildContext context) {
    const warning = TextStyle(color: Brand.warning, fontWeight: FontWeight.w600);
    if (accounts.isEmpty) {
      return Text(
        t("Le président n'a pas de numéro valable en ce moment : payez-le seulement en espèces."),
        key: const Key('no_president_number'),
        style: warning,
      );
    }
    return Column(
      key: const Key('president_numbers'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 8,
      children: [
        for (final a in accounts) ...[
          PayeeNumber(a.phone, label: methodLabels[a.operator] ?? a.operator, holder: a.holderName),
          if (a.acceptedByMe == false)
            Text(
              t("Ce numéro est nouveau et vous ne l'avez pas accepté. Appelez le président avant de payer dessus."),
              style: warning,
            ),
        ],
        Text(t("Vérifiez le nom avant d'envoyer."), style: const TextStyle(fontWeight: FontWeight.w600)),
      ],
    );
  }
}
