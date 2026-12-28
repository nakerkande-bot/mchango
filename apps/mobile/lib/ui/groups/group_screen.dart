import 'package:material_ui/material_ui.dart';
import '../../api/models.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../history/history_screen.dart';
import '../segmented_tabs.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';
import 'group_draft_tab.dart';
import 'group_info_tab.dart';
import 'group_members_tab.dart';
import 'group_turn_tab.dart';
import 'round_summary.dart';

class _GroupData {
  _GroupData(this.group, this.board, this.swaps);
  final Group group;
  final Board? board;

  /// Échanges de tour du groupe (vide avant le démarrage).
  final List<TurnSwap> swaps;
}

/// Une tontine, en trois parties : le tour (ou la préparation), les membres, les infos.
class GroupScreen extends StatefulWidget {
  const GroupScreen({super.key, required this.groupId});

  final String groupId;

  @override
  State<GroupScreen> createState() => _GroupScreenState();
}

class _GroupScreenState extends State<GroupScreen> {
  final _bell = RefreshBell();
  int _tab = 0;

  /// Dernières données chargées : le titre, le menu, et ce que le bouton « Écouter » lit.
  _GroupData? _data;

  @override
  void dispose() {
    _bell.dispose();
    super.dispose();
  }

  /// L'essentiel de l'écran, à voix haute : le groupe, le tour en cours, où en sont les paiements.
  String _speech() {
    final d = _data;
    if (d == null) return '';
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
    final data = group.isDraft
        ? _GroupData(group, null, const [])
        : _GroupData(
            group,
            await api.board(widget.groupId),
            // Les échanges ne doivent pas empêcher d'afficher le tableau des tours
            await api.swaps(widget.groupId).catchError((_) => <TurnSwap>[]),
          );
    // Le titre et le menu sont hors de la partie rechargée
    if (mounted) setState(() => _data = data);
    return data;
  }

  Future<void> _push(Widget screen) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    if (mounted) _bell.ring();
  }

  @override
  Widget build(BuildContext context) {
    final group = _data?.group;
    return Scaffold(
      appBar: AppBar(
        title: Text(group?.name ?? '', overflow: TextOverflow.ellipsis),
        actions: [
          ListenButton(text: _speech),
          const SizedBox(width: 6),
          _menu(context),
          const SizedBox(width: 12),
        ],
      ),
      body: Column(
        children: [
          SegmentedTabs(
            labels: [group?.isDraft ?? false ? t('Préparation') : t('Tour'), t('Membres'), t('Infos')],
            selected: _tab,
            onSelect: (i) => setState(() => _tab = i),
          ),
          Expanded(
            child: Loader<_GroupData>(refresh: _bell, load: _load, builder: (context, data, _) => _part(data)),
          ),
        ],
      ),
    );
  }

  Widget _part(_GroupData data) {
    final g = data.group;
    return switch (_tab) {
      1 => GroupMembersTab(group: g, refresh: _bell),
      2 => GroupInfoTab(group: g, board: data.board, swaps: data.swaps, onOpen: _push, onChanged: _bell.ring),
      _ when g.isDraft => GroupDraftTab(group: g, onOpen: _push, onChanged: _bell.ring),
      _ => GroupTurnTab(
        group: g,
        board: data.board!,
        swaps: data.swaps,
        refresh: _bell,
        onOpen: _push,
        onChanged: _bell.ring,
      ),
    };
  }

  /// Ce qu'on fait de temps en temps, sans encombrer la page.
  Widget _menu(BuildContext context) {
    final data = _data;
    final open = data?.board?.openCycle;
    return PopupMenuButton<String>(
      key: const Key('group_menu'),
      style: roundIconStyle,
      icon: const Icon(AppIcons.dotsThreeVertical),
      onSelected: (v) =>
          v == 'summary' ? showRoundSummary(context, data!.group, open!) : _push(HistoryScreen(groupId: widget.groupId)),
      itemBuilder: (_) => [
        if (open != null && data!.group.isPresident)
          PopupMenuItem(
            key: const Key('round_summary'),
            value: 'summary',
            child: ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(AppIcons.fileText),
              title: Text(t('Faire le point')),
            ),
          ),
        PopupMenuItem(
          key: const Key('open_history'),
          value: 'history',
          child: ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(AppIcons.clockCounterClockwise),
            title: Text(t('Historique vérifié')),
          ),
        ),
      ],
    );
  }
}
