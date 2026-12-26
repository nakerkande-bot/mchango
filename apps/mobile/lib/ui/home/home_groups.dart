import 'package:material_ui/material_ui.dart';
import '../../api/models.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';

/// Statuts présents dans mes tontines, dans l'ordre d'urgence.
List<String> statusesOf(List<Group> groups) => [
  ...{for (final g in byUrgency(groups)) g.status},
];

/// « Toutes », « En cours », « Terminé »… : seulement les statuts que j'ai.
class GroupStatusFilter extends StatelessWidget {
  const GroupStatusFilter({super.key, required this.statuses, required this.selected, required this.onSelected});

  final List<String> statuses;
  final String? selected;
  final ValueChanged<String?> onSelected;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    scrollDirection: Axis.horizontal,
    child: Row(
      children: [
        for (final s in <String?>[null, ...statuses])
          Padding(
            padding: const EdgeInsets.only(right: 8, bottom: 4),
            child: ChoiceChip(
              key: Key('filter_${s ?? 'all'}'),
              showCheckmark: false,
              label: Text(s == null ? t('Toutes') : groupStatusLabels[s] ?? s),
              labelStyle: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w700,
                color: s == selected ? Colors.white : Brand.ink,
              ),
              selectedColor: Brand.green,
              backgroundColor: Brand.panel,
              side: BorderSide.none,
              shape: const StadiumBorder(),
              selected: s == selected,
              onSelected: (_) => onSelected(s),
            ),
          ),
      ],
    ),
  );
}

class GroupCard extends StatelessWidget {
  const GroupCard({super.key, required this.group, required this.onTap});

  final Group group;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final g = group;
    final (color, bg) = switch (g.status) {
      'active' => (Brand.green, Brand.mint),
      'closed' => (Brand.ink.withValues(alpha: 0.6), Brand.neutral),
      _ => (Brand.goldDark, Brand.goldLight),
    };
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    radius: 24,
                    backgroundColor: Brand.mint,
                    foregroundColor: Brand.green,
                    child: Text(
                      g.name.characters.first.toUpperCase(),
                      style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          g.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 4),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            StatusPill(groupStatusLabels[g.status] ?? g.status, color: color, background: bg),
                            if (g.isPresident)
                              StatusPill(
                                t('Président(e)'),
                                color: Brand.goldDark,
                                background: Brand.goldLight,
                                icon: AppIcons.starFill,
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  const RoundChevron(),
                ],
              ),
              const SizedBox(height: 14),
              StatPanel([
                (frequencyLabels[g.frequency] ?? g.frequency, formatAmount(g.contributionAmountMinor, g.currency)),
                (t('Membres'), '${g.memberCount}'),
              ]),
            ],
          ),
        ),
      ),
    );
  }
}

/// Tontines en cours d'abord, puis en préparation, puis les autres (terminées, suspendues).
List<Group> byUrgency(List<Group> groups) {
  int rank(Group g) => switch (g.status) {
    'active' => 0,
    'draft' => 1,
    _ => 2,
  };
  return [...groups]..sort((a, b) => rank(a).compareTo(rank(b)));
}
