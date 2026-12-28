import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';

/// Le numéro à qui envoyer l'argent, avec « Copier » : on ne le recopie pas à la main.
class PayeeNumber extends StatelessWidget {
  const PayeeNumber(this.phone, {super.key});

  final String phone;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(14, 6, 6, 6),
    decoration: BoxDecoration(color: Brand.panel, borderRadius: BorderRadius.circular(14)),
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(t('Son numéro'), style: TextStyle(fontSize: 14, color: Brand.muted)),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(phone, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
              ),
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
