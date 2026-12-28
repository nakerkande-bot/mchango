import 'package:material_ui/material_ui.dart';
import '../../api/models.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../profile/person_card.dart';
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

/// Une tontine en une carte basse. En cours : où en est le tour, et quand vient le mien.
/// Sinon : la mise, le rythme et le statut.
class GroupCard extends StatelessWidget {
  const GroupCard({super.key, required this.group, required this.onTap, this.mine});

  final Group group;

  /// Ma ligne du carnet pour cette tontine (null : carnet pas chargé).
  final CarnetGroup? mine;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final g = group;
    final (color, bg) = switch (g.status) {
      'active' => (Brand.green, Brand.mint),
      'closed' => (Brand.muted, Brand.neutral),
      _ => (Brand.goldDark, Brand.goldLight),
    };
    final open = mine?.openExpected;
    final soft = TextStyle(fontSize: 14, color: Brand.muted);
    final myTurn = switch (mine?.myTurnStatus) {
      'open' => t('Vous recevez ce tour'),
      'completed' => t('Mon tour : reçu'),
      'upcoming' => t('Mon tour : {date}', {'date': formatShortDay(mine!.myTurnDate!)}),
      _ => null,
    };
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Row(
            children: [
              _GroupMark(group: g, progress: open == null || open == 0 ? null : 100 * mine!.openConfirmed ~/ open),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      g.name,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      g.status == 'active' && myTurn != null
                          ? myTurn
                          : '${formatAmount(g.contributionAmountMinor, g.currency)} · ${frequencyLabels[g.frequency] ?? g.frequency}',
                      style: soft,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              if (open != null)
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      t('{done} sur {total}', {'done': mine!.openConfirmed, 'total': open}),
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: Brand.green),
                    ),
                    Text(t('ont payé'), style: soft),
                  ],
                )
              else
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 150),
                  child: StatusPill(groupStatusLabels[g.status] ?? g.status, color: color, background: bg),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Initiale de la tontine dans l'anneau du tour en cours, avec une étoile si j'en suis le président.
class _GroupMark extends StatelessWidget {
  const _GroupMark({required this.group, required this.progress});

  final Group group;
  final int? progress;

  @override
  Widget build(BuildContext context) {
    final mark = CircleAvatar(
      radius: 20,
      backgroundColor: Brand.mint,
      foregroundColor: Brand.green,
      child: Text(
        group.name.characters.first.toUpperCase(),
        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
      ),
    );
    return Stack(
      clipBehavior: Clip.none,
      children: [
        ProgressRing(value: progress, color: Brand.green, track: Brand.mint, size: 52, child: mark),
        if (group.isPresident)
          Positioned(
            right: -3,
            bottom: -3,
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
