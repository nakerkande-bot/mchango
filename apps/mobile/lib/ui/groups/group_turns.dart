import 'package:material_ui/material_ui.dart';
import '../../api/models.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../profile/person_card.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';

/// Une ligne du tableau des tours : terminé (coche), en cours (mis en avant), à venir (numéro).
class CycleTile extends StatelessWidget {
  const CycleTile({super.key, required this.title, required this.photo, required this.cycle, required this.mine, required this.onTap});

  final String title;

  /// Photo de la personne qui reçoit.
  final String? photo;
  final CycleSummary cycle;
  final bool mine;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = cycle;
    final color = switch (c.status) {
      'completed' => Brand.success,
      'open' => Brand.goldDark,
      _ => Brand.muted,
    };
    return PersonCard(
      name: c.beneficiaryName,
      photo: photo,
      title: title,
      // L'anneau se remplit avec les paiements confirmés
      ring: c.expectedCount == 0 ? null : (100 * c.confirmedCount / c.expectedCount).round(),
      badge: c.status == 'completed' ? const Icon(AppIcons.check) : Text('${c.cycleNumber}'),
      details: [
        '${formatDate(c.dueDate)} · ${t('Payé : {done} sur {total}', {'done': c.confirmedCount, 'total': c.expectedCount})}',
        if (c.beneficiaryGoal != null) t('Objectif : {label}', {'label': c.beneficiaryGoal!.label}),
      ],
      pill: StatusPill(
        cycleStatusLabels[c.status] ?? c.status,
        icon: switch (c.status) {
          'completed' => AppIcons.checkCircleFill,
          'open' => AppIcons.arrowsClockwise,
          'cancelled' => AppIcons.prohibit,
          _ => AppIcons.calendarBlank,
        },
        color: color,
        background: switch (c.status) {
          'completed' => Brand.successBg,
          'open' => Brand.goldLight,
          _ => Brand.neutral,
        },
      ),
      highlighted: c.status == 'open',
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (mine) ...[const Icon(AppIcons.starFill, size: 20, color: Brand.goldDark), const SizedBox(width: 6)],
          const RoundChevron(),
        ],
      ),
      onTap: onTap,
    );
  }
}

/// Demande d'échange en attente : à accepter ou refuser (reçue), ou à retirer (envoyée).
class SwapCard extends StatelessWidget {
  const SwapCard({super.key, required this.swap, required this.incoming, required this.onDecide});

  final TurnSwap swap;
  final bool incoming;
  final Future<void> Function(String decision) onDecide;

  @override
  Widget build(BuildContext context) {
    final s = swap;
    return Container(
      key: Key(incoming ? 'swap_incoming' : 'swap_outgoing'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Brand.goldLight, borderRadius: BorderRadius.circular(18)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(AppIcons.arrowsDownUp, color: Brand.goldDark),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  incoming
                      ? t("{name} propose d'échanger son tour {a} contre votre tour {b}", {
                          'name': s.requesterName,
                          'a': s.requesterCycleNumber,
                          'b': s.targetCycleNumber,
                        })
                      : t("Demande d'échange envoyée à {name} (votre tour {a} contre son tour {b})", {
                          'name': s.targetName,
                          'a': s.requesterCycleNumber,
                          'b': s.targetCycleNumber,
                        }),
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
          if (s.reason != null) ...[
            const SizedBox(height: 6),
            Text('« ${s.reason} »', style: const TextStyle(fontStyle: FontStyle.italic)),
          ],
          if (s.compensationNote != null) ...[
            const SizedBox(height: 6),
            Text(
              t('En échange : {kind}, {note}', {
                'kind': compensationLabels[s.compensationKind] ?? s.compensationKind,
                'note': s.compensationNote,
              }),
              key: const Key('swap_compensation'),
            ),
          ],
          const SizedBox(height: 4),
          Text(
            t('Sans réponse, la demande expire le {date}.', {'date': formatDateTime(s.expiresAt)}),
            style: TextStyle(color: Brand.muted, fontSize: 14),
          ),
          const SizedBox(height: 10),
          if (incoming)
            Row(
              children: [
                Expanded(
                  child: BusyButton(label: t('Refuser'), outlined: true, onPressed: () => onDecide('decline')),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: BusyButton(
                    key: const Key('swap_accept'),
                    label: t('Accepter'),
                    icon: AppIcons.check,
                    onPressed: () => onDecide('accept'),
                  ),
                ),
              ],
            )
          else
            BusyButton(label: t('Retirer ma demande'), outlined: true, onPressed: () => onDecide('cancel')),
        ],
      ),
    );
  }
}
