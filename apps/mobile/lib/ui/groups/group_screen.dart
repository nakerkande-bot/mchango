import 'package:material_ui/material_ui.dart';
import '../../api/models.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../cycles/cycle_screen.dart';
import '../cycles/payments_to_confirm.dart';
import '../goals/goal_screen.dart';
import '../history/history_screen.dart';
import '../purchases/group_proposals_screen.dart';
import '../purchases/offers_screen.dart';
import '../profile/person_card.dart';
import '../theme.dart';
import 'edit_group_screen.dart';
import 'relaunch_screen.dart';
import 'round_summary.dart';
import '../scores/scores_card.dart';
import '../swaps/swap_sheet.dart';
import 'group_dialogs.dart';
import 'terms_section.dart';
import 'turn_order_screen.dart';
import '../../l10n/l10n.dart';
import 'group_widgets.dart';
import 'group_turns.dart';

class _GroupData {
  _GroupData(this.group, this.board, this.swaps);
  final Group group;
  final Board? board;

  /// Échanges de tour du groupe (vide avant le démarrage).
  final List<TurnSwap> swaps;
}

class GroupScreen extends StatefulWidget {
  const GroupScreen({super.key, required this.groupId});

  final String groupId;

  @override
  State<GroupScreen> createState() => _GroupScreenState();
}

class _GroupScreenState extends State<GroupScreen> {
  int _version = 0;

  /// Nom du groupe, une fois chargé (titre de l'écran des achats proposés).
  String? _groupName;

  /// Dernières données chargées : ce que le bouton « Écouter » lit.
  _GroupData? _data;

  /// L'essentiel de l'écran, à voix haute : le groupe, le tour en cours, où en sont les paiements.
  String _speech() {
    final d = _data;
    if (d == null) return _groupName ?? '';
    final g = d.group;
    final parts = [
      g.name,
      '${formatAmount(g.contributionAmountMinor, g.currency)}, ${frequencyLabels[g.frequency] ?? ''}',
    ];
    if (g.isDraft) {
      parts.add(groupStatusLabels['draft']!);
    } else {
      for (final c in d.board!.cycles) {
        if (c.status != 'open') continue;
        parts
          ..add(
            c.beneficiaryMembershipId == d.board!.myMembershipId
                ? t('Tour {n} : vous recevez', {'n': c.cycleNumber})
                : t('Tour {n} : {name}', {'n': c.cycleNumber, 'name': c.beneficiaryName}),
          )
          ..add('${t('Date du tour')} : ${formatDate(c.dueDate)}')
          ..add(t('Payé : {done} sur {total}', {'done': c.confirmedCount, 'total': c.expectedCount}));
      }
    }
    return spoken(parts);
  }

  Future<_GroupData> _load() async {
    final api = Services.of(context).api;
    final group = await api.group(widget.groupId);
    _groupName = group.name;
    if (group.isDraft) return _data = _GroupData(group, null, const []);
    return _data = _GroupData(
      group,
      await api.board(widget.groupId),
      // Les échanges ne doivent pas empêcher d'afficher le tableau des tours
      await api.swaps(widget.groupId).catchError((_) => <TurnSwap>[]),
    );
  }

  Future<void> _push(Widget screen) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    if (mounted) setState(() => _version++);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        actions: [
          ListenButton(text: _speech),
          const SizedBox(width: 6),
          IconButton(
            key: const Key('open_proposals'),
            style: roundIconStyle,
            tooltip: t('Achats proposés'),
            icon: const Icon(AppIcons.basket),
            onPressed: () => _push(GroupProposalsScreen(groupId: widget.groupId, groupName: _groupName ?? '')),
          ),
          const SizedBox(width: 6),
          IconButton(
            style: roundIconStyle,
            tooltip: t('Historique vérifié'),
            icon: const Icon(AppIcons.clockCounterClockwise),
            onPressed: () => _push(HistoryScreen(groupId: widget.groupId)),
          ),
          const SizedBox(width: 12),
        ],
      ),
      body: Loader<_GroupData>(
        key: ValueKey(_version),
        load: _load,
        builder: (context, data, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.only(bottom: 32),
            children: [
              GroupHeader(group: data.group),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: data.group.isDraft
                      ? _draftSection(context, data.group, reload)
                      : _boardSection(context, data.group, data.board!, data.swaps),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _purchasesCard(Group g) => GroupPurchasesCard(
    onProposals: () => _push(GroupProposalsScreen(groupId: g.id, groupName: g.name)),
    onOffers: () => _push(const OffersScreen()),
  );

  List<Widget> _draftSection(BuildContext context, Group g, Future<void> Function() reload) {
    final api = Services.of(context).api;
    final terms = g.terms;
    final ready = g.hasCompleteOrder && (terms?.allSigned ?? false);
    return [
      SectionTitle(t('Membres ({n}/{max})', {'n': g.members.length, 'max': g.maxMembers})),
      for (final m in g.members)
        PersonCard(
          name: m.fullName,
          photo: m.photo,
          badge: m.turnOrder == null ? null : Text('${m.turnOrder}'),
          details: [m.phone],
          pill: m.role == 'president'
              ? StatusPill(t('Président(e)'), icon: AppIcons.starFill, color: Brand.goldDark, background: Brand.goldLight)
              : null,
        ),
      const SizedBox(height: 10),
      TurnOrderInfo(group: g),
      const SizedBox(height: 16),
      ScoresCard(group: g),
      const SizedBox(height: 16),
      TermsSection(group: g, onSigned: reload),
      const SizedBox(height: 16),
      StartChecklist(group: g),
      const SizedBox(height: 16),
      if (!g.isPresident) ...[
        Text(
          t('En attente du démarrage par le président.'),
          textAlign: TextAlign.center,
          style: TextStyle(color: Brand.muted),
        ),
        const SizedBox(height: 8),
        TextButton(
          key: const Key('leave_group'),
          style: TextButton.styleFrom(foregroundColor: Brand.danger),
          onPressed: () => leaveGroup(context, g),
          child: Text(t('Je ne participe pas')),
        ),
      ] else ...[
        BusyButton(
          label: t('Démarrer la tontine'),
          icon: AppIcons.playFill,
          onPressed: ready
              ? () async {
                  if (await confirmStart(context, g) != true) return;
                  await api.start(g.id);
                  await reload();
                }
              : null,
        ),
        if (!g.hasCompleteOrder)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              t("Pour démarrer : au moins 2 membres et l'ordre des tours fixé."),
              textAlign: TextAlign.center,
              style: TextStyle(color: Brand.muted),
            ),
          )
        else if (terms != null && !terms.allSigned)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              t('En attente des signatures : {names}', {'names': terms.missing.join(', ')}),
              key: const Key('missing_signatures'),
              textAlign: TextAlign.center,
              style: TextStyle(color: Brand.muted),
            ),
          ),
        const SizedBox(height: 12),
        BusyButton(
          key: const Key('edit_group'),
          label: t('Modifier la tontine'),
          icon: AppIcons.pencilSimple,
          outlined: true,
          onPressed: () async {
            final edited = await Navigator.push<bool>(
              context,
              MaterialPageRoute(builder: (_) => EditGroupScreen(group: g)),
            );
            if (edited == true) await reload();
          },
        ),
        const SizedBox(height: 12),
        BusyButton(
          label: t('Inviter des membres'),
          icon: AppIcons.shareNetwork,
          outlined: true,
          onPressed: () async {
            final invitation = await api.createInvitation(g.id);
            if (context.mounted) await showInvitationDialog(context, invitation);
          },
        ),
        const SizedBox(height: 12),
        BusyButton(
          label: t('Ordre des tours'),
          icon: AppIcons.listNumbers,
          outlined: true,
          onPressed: g.members.length < 2 ? null : () => _push(TurnOrderScreen(group: g)),
        ),
      ],
      const SizedBox(height: 20),
      _purchasesCard(g),
    ];
  }

  List<Widget> _boardSection(BuildContext context, Group g, Board board, List<TurnSwap> swaps) {
    final me = board.myMembershipId;
    final pending = [
      for (final s in swaps)
        if (s.isPending && (s.targetMembershipId == me || s.requesterMembershipId == me)) s,
    ];
    CycleSummary? myCycle;
    for (final c in board.cycles) {
      if (c.beneficiaryMembershipId == me) myCycle = c;
    }
    final canSwap =
        g.status == 'active' &&
        myCycle != null &&
        (myCycle.status == 'open' || myCycle.status == 'upcoming') &&
        myCycle.declaredCount == 0 &&
        !pending.any((s) => s.requesterMembershipId == me);
    CycleSummary? current;
    for (final c in board.cycles) {
      if (c.status == 'open') {
        current = c;
        break;
      }
    }
    String titleOf(CycleSummary c) => c.beneficiaryMembershipId == board.myMembershipId
        ? t('Tour {n} : vous recevez', {'n': c.cycleNumber})
        : t('Tour {n} : {name}', {'n': c.cycleNumber, 'name': c.beneficiaryName});
    final open = current;
    final photos = {for (final m in g.members) m.membershipId: m.photo};
    return [
      for (final s in pending) ...[
        SwapCard(
          swap: s,
          incoming: s.targetMembershipId == me,
          onDecide: (decision) async {
            await Services.of(context).api.decideSwap(s.id, decision);
            if (mounted) setState(() => _version++);
          },
        ),
        const SizedBox(height: 12),
      ],
      if (g.status == 'closed') ...[..._closedSection(g), const SizedBox(height: 20)],
      if (g.isPresident && g.status == 'active') ...[
        PaymentsToConfirm(
          group: g,
          onOpen: (n) => _push(CycleScreen(group: g, cycleNumber: n)),
          onChanged: () => setState(() => _version++),
        ),
        const SizedBox(height: 12),
      ],
      if (open != null) ...[
        CurrentCycleCard(
          title: titleOf(open),
          photo: photos[open.beneficiaryMembershipId],
          cycle: open,
          mine: open.beneficiaryMembershipId == board.myMembershipId,
          onOpen: () => _push(CycleScreen(group: g, cycleNumber: open.cycleNumber)),
        ),
        if (g.isPresident) ...[
          const SizedBox(height: 10),
          OutlinedButton.icon(
            key: const Key('round_summary'),
            icon: const Icon(AppIcons.fileText),
            label: Text(t('Faire le point')),
            onPressed: () => showRoundSummary(context, g, open),
          ),
        ],
        SizedBox(height: g.isPresident ? 10 : 20),
      ],
      // Un bouton par ligne, jamais coupé ; « Échanger » seulement quand c'est possible (pas de bouton grisé
      // sans explication)
      OutlinedButton.icon(
        key: const Key('open_goal'),
        icon: const Icon(AppIcons.flag),
        label: Text(t('Mon objectif')),
        onPressed: () => _push(GoalScreen(groupId: g.id, groupName: g.name, currency: g.currency)),
      ),
      if (canSwap) ...[
        const SizedBox(height: 10),
        OutlinedButton.icon(
          key: const Key('request_swap'),
          icon: const Icon(AppIcons.arrowsDownUp),
          label: Text(t('Échanger mon tour')),
          onPressed: () async {
            if (await requestSwap(context, g, board) && mounted) setState(() => _version++);
          },
        ),
      ],
      const SizedBox(height: 16),
      _purchasesCard(g),
      const SizedBox(height: 20),
      SectionTitle(t('Tableau des tours')),
      for (final c in board.cycles)
        CycleTile(
          title: titleOf(c),
          photo: photos[c.beneficiaryMembershipId],
          cycle: c,
          mine: c.beneficiaryMembershipId == board.myMembershipId,
          onTap: () => _push(CycleScreen(group: g, cycleNumber: c.cycleNumber)),
        ),
      TurnOrderInfo(group: g),
      const SizedBox(height: 16),
      ScoresCard(group: g),
    ];
  }

  /// Tontine terminée : la relancer (président), ou ouvrir le nouveau cycle s'il existe.
  List<Widget> _closedSection(Group g) {
    final next = g.nextGroupId;
    if (next != null) {
      return [
        FilledButton.icon(
          key: const Key('open_next_group'),
          icon: const Icon(AppIcons.arrowRight),
          label: Text(t('Voir le nouveau cycle')),
          onPressed: () => _push(GroupScreen(groupId: next)),
        ),
      ];
    }
    if (!g.isPresident || g.relaunched) return const [];
    return [
      Text(t('Tous les tours sont payés. Bravo !'), style: Theme.of(context).textTheme.titleMedium),
      const SizedBox(height: 10),
      FilledButton.icon(
        key: const Key('relaunch'),
        icon: const Icon(AppIcons.arrowCounterClockwise),
        label: Text(t('Relancer la tontine')),
        onPressed: () async {
          final id = await Navigator.push<String>(context, MaterialPageRoute(builder: (_) => RelaunchScreen(group: g)));
          if (id != null && mounted) await _push(GroupScreen(groupId: id));
        },
      ),
    ];
  }
}
