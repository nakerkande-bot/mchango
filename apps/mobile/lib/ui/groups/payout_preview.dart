import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../theme.dart';

/// Montant reçu par chaque bénéficiaire si le groupe est complet. Rien tant que la saisie est incomplète.
class PayoutPreview extends StatelessWidget {
  const PayoutPreview({super.key, required this.amountMinor, required this.members, required this.currency});

  final int? amountMinor;
  final int? members;
  final String currency;

  @override
  Widget build(BuildContext context) {
    final amount = amountMinor;
    final max = members;
    if (amount == null || amount <= 0 || max == null || max < 2 || max > 100) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.only(top: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Brand.mint, borderRadius: BorderRadius.circular(16)),
      child: Row(
        children: [
          const Icon(AppIcons.piggyBank, color: Brand.green, size: 32),
          const SizedBox(width: 12),
          Expanded(
            child: Text.rich(
              TextSpan(
                // Une seule phrase à traduire ; le montant reste mis en valeur là où la langue le place
                children: [
                  for (final (i, part) in t(
                    'Avec {n} membres, chaque bénéficiaire recevra {amount} à son tour (les cotisations des autres membres).',
                    {'n': max},
                  ).split('{amount}').indexed) ...[
                    if (i > 0)
                      TextSpan(
                        text: formatAmount(amount * (max - 1), currency),
                        style: const TextStyle(fontWeight: FontWeight.w600, color: Brand.green),
                      ),
                    TextSpan(text: part),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
