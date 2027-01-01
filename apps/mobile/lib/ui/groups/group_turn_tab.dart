import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../cycles/cycle_screen.dart';
import '../cycles/cycle_view.dart';
import '../cycles/payments_to_confirm.dart';
import 'group_screen.dart';
import 'group_turns.dart';
import 'group_widgets.dart';
import 'number_replacement.dart';
import 'relaunch_screen.dart';

/// Onglet « Tour » : le tour en cours en entier, puis tous les tours.
class GroupTurnTab extends StatelessWidget {
  const GroupTurnTab({
    super.key,
    required this.group,
    required this.board,
    required this.swaps,
    required this.refresh,
    required this.onOpen,
    required this.onChanged,
  });

  final Group group;
  final Board board;
  final List<TurnSwap> swaps;
  final Listenable refresh;
  final Future<void> Function(Widget screen) onOpen;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final g = group;
    final me = board.myMembershipId;
    final open = board.openCycle;
    void openCycle(int n) => onOpen(CycleScreen(group: g, cycleNumber: n));
    final before = <Widget>[
      if (NumberReplacement.urgent(g)) NumberReplacement(group: g, onChanged: onChanged),
      for (final s in swaps)
        if (s.isPending && (s.targetMembershipId == me || s.requesterMembershipId == me))
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: SwapCard(
              swap: s,
              incoming: s.targetMembershipId == me,
              onDecide: (decision) async {
                await Services.of(context).api.decideSwap(s.id, decision);
                onChanged();
              },
            ),
          ),
      if (g.status == 'closed') _ClosedPart(group: g, onOpen: onOpen),
    ];
    final after = <Widget>[
      if (g.isPresident && g.status == 'active')
        PaymentsToConfirm(group: g, shownCycle: open?.cycleNumber, refresh: refresh, onOpen: openCycle, onChanged: onChanged),
      const SizedBox(height: 24),
      SectionTitle(t('Tableau des tours')),
      for (final c in board.cycles)
        CycleTile(
          title: c.beneficiaryMembershipId == me
              ? t('Tour {n} : vous recevez', {'n': c.cycleNumber})
              : t('Tour {n} : {name}', {'n': c.cycleNumber, 'name': c.beneficiaryName}),
          photo: g.member(c.beneficiaryMembershipId)?.photo,
          cycle: c,
          mine: c.beneficiaryMembershipId == me,
          onTap: () => openCycle(c.cycleNumber),
        ),
    ];
    if (open == null) {
      return RefreshIndicator(
        onRefresh: () async => onChanged(),
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 28), children: [...before, ...after]),
      );
    }
    return CycleView(
      // Un échange accepté change qui reçoit : on repart de zéro
      key: ValueKey('${open.cycleNumber}-${open.beneficiaryMembershipId}'),
      group: g,
      cycleNumber: open.cycleNumber,
      before: before,
      after: after,
      refresh: refresh,
      onChanged: onChanged,
    );
  }
}

/// Tontine terminée : la relancer (président), ou ouvrir le nouveau cycle s'il existe.
class _ClosedPart extends StatelessWidget {
  const _ClosedPart({required this.group, required this.onOpen});

  final Group group;
  final Future<void> Function(Widget screen) onOpen;

  @override
  Widget build(BuildContext context) {
    final next = group.nextGroupId;
    if (next != null) {
      return FilledButton.icon(
        key: const Key('open_next_group'),
        icon: const Icon(AppIcons.arrowRight),
        label: Text(t('Voir le nouveau cycle')),
        onPressed: () => onOpen(GroupScreen(groupId: next)),
      );
    }
    if (!group.isPresident || group.relaunched) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(t('Tous les tours sont payés. Bravo !'), style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 10),
        FilledButton.icon(
          key: const Key('relaunch'),
          icon: const Icon(AppIcons.arrowCounterClockwise),
          label: Text(t('Relancer la tontine')),
          onPressed: () async {
            final id = await Navigator.push<String>(
              context,
              MaterialPageRoute(builder: (_) => RelaunchScreen(group: group)),
            );
            if (id != null) await onOpen(GroupScreen(groupId: id));
          },
        ),
      ],
    );
  }
}
