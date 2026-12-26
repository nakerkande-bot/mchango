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

/// Le tri n'aide qu'à partir de quatre tontines : avant, on les voit toutes d'un coup d'œil.
bool showsStatusFilter(List<Group> groups) => groups.length > 3 && statusesOf(groups).length > 1;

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
                fontWeight: FontWeight.w600,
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

/// L'essentiel pour reconnaître une tontine : nom, mise, rythme, statut. Le reste est dans la tontine.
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
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Row(
            children: [
              _GroupMark(group: g),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Nom long ou gros caractères : le statut passe dessous au lieu de déborder
                    Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 8,
                      runSpacing: 4,
                      children: [
                        Text(
                          g.name,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                        ),
                        StatusPill(groupStatusLabels[g.status] ?? g.status, color: color, background: bg),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${formatAmount(g.contributionAmountMinor, g.currency)} · ${frequencyLabels[g.frequency] ?? g.frequency}',
                      style: TextStyle(fontSize: 14, color: Brand.muted),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Icon(AppIcons.caretRight, size: 18, color: Brand.muted),
            ],
          ),
        ),
      ),
    );
  }
}

/// Initiale de la tontine, avec une étoile si j'en suis le président.
class _GroupMark extends StatelessWidget {
  const _GroupMark({required this.group});

  final Group group;

  @override
  Widget build(BuildContext context) => Stack(
    clipBehavior: Clip.none,
    children: [
      CircleAvatar(
        radius: 22,
        backgroundColor: Brand.mint,
        foregroundColor: Brand.green,
        child: Text(
          group.name.characters.first.toUpperCase(),
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
        ),
      ),
      if (group.isPresident)
        Positioned(
          right: -4,
          bottom: -4,
          child: Container(
            padding: const EdgeInsets.all(3),
            decoration: BoxDecoration(
              color: Brand.goldLight,
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white, width: 2),
            ),
            child: Icon(AppIcons.starFill, size: 12, color: Brand.goldDark, semanticLabel: t('Président(e)')),
          ),
        ),
    ],
  );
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
