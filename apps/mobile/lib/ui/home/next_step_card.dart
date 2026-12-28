import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../common.dart';
import '../profile/member_avatar.dart';
import '../theme.dart';

/// La prochaine chose à faire, en grand : payer qui, ou recevoir combien, et quand.
class NextStepCard extends StatelessWidget {
  const NextStepCard({super.key, required this.step, required this.onPay, required this.onOpen});

  final CarnetStep step;
  final Future<void> Function() onPay;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final s = step;
    final soft = Colors.white.withValues(alpha: 0.9);
    final day = {'date': formatDay(s.dueDate)};
    // Espaces insécables : le montant n'est jamais coupé en fin de ligne
    final amount = formatAmount(s.amountMinor, s.currency).replaceAll(' ', '\u00A0');
    return HeroCard(
      key: const Key('next_step'),
      action: s.isPayment
          ? BusyButton(label: t("J'ai payé"), style: HeroCard.buttonStyle, onPressed: onPay)
          : FilledButton(style: HeroCard.buttonStyle, onPressed: onOpen, child: Text(t('Voir le tour'))),
      children: [
        Text(
          !s.isPayment
              ? t('Je reçois le {date}', day)
              : s.late
              ? t('En retard : à payer depuis le {date}', day)
              : t('À payer avant le {date}', day),
          style: TextStyle(color: soft, fontSize: 15),
        ),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(
            amount,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 34,
              height: 1.35,
              letterSpacing: -0.8,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        const SizedBox(height: 10),
        if (s.isPayment)
          // La photo de qui reçoit : on reconnaît la personne avant de payer
          Row(
            children: [
              MemberAvatar(name: s.counterpart ?? '', photo: s.counterpartPhoto, radius: 21),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      t('À {name}', {'name': s.counterpart}),
                      style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w600),
                    ),
                    Text(s.groupName, style: TextStyle(color: soft, fontSize: 14)),
                  ],
                ),
              ),
            ],
          )
        else
          Text(s.groupName, style: TextStyle(color: soft, fontSize: 15)),
      ],
    );
  }
}
