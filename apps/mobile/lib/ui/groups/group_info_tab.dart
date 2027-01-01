import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../action_tile.dart';
import '../app_icons.dart';
import '../goals/goal_screen.dart';
import '../network/network_screen.dart';
import '../purchases/group_proposals_screen.dart';
import '../purchases/offers_screen.dart';
import '../swaps/swap_sheet.dart';
import '../theme.dart';
import 'group_dialogs.dart';
import 'group_widgets.dart';
import 'number_replacement.dart';

/// Onglet « Infos » : les règles de la tontine, et ce que j'y fais de temps en temps.
class GroupInfoTab extends StatelessWidget {
  const GroupInfoTab({
    super.key,
    required this.group,
    required this.board,
    required this.swaps,
    required this.onOpen,
    required this.onChanged,
  });

  final Group group;

  /// null : tontine pas encore démarrée.
  final Board? board;
  final List<TurnSwap> swaps;
  final Future<void> Function(Widget screen) onOpen;
  final VoidCallback onChanged;

  /// Mon tour n'a pas commencé d'être payé, et je n'ai pas déjà une demande en attente.
  bool get _canSwap {
    final me = board?.myMembershipId;
    final mine = board?.cycles.where((c) => c.beneficiaryMembershipId == me).lastOrNull;
    return group.status == 'active' &&
        mine != null &&
        (mine.status == 'open' || mine.status == 'upcoming') &&
        mine.declaredCount == 0 &&
        !swaps.any((s) => s.isPending && s.requesterMembershipId == me);
  }

  @override
  Widget build(BuildContext context) {
    final g = group;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
      children: [
        GroupHeader(group: g),
        TurnOrderInfo(group: g),
        if (g.presidentCollects) ...[
          const SizedBox(height: 14),
          Text(t('Chaque membre paie le président, qui remet la somme au bénéficiaire du tour.')),
          PresidentAccounts(group: g, onChanged: onChanged),
        ],
        const SizedBox(height: 14),
        ActionList([
          if (board != null)
            ActionTile(
              key: const Key('open_goal'),
              icon: AppIcons.flag,
              label: t('Mon objectif'),
              onTap: () => onOpen(GoalScreen(groupId: g.id, groupName: g.name, currency: g.currency)),
            ),
          // Seulement quand c'est possible : pas de ligne grisée sans explication
          if (_canSwap)
            ActionTile(
              key: const Key('request_swap'),
              icon: AppIcons.arrowsDownUp,
              label: t('Échanger mon tour'),
              onTap: () async {
                if (await requestSwap(context, g, board!)) onChanged();
              },
            ),
          ActionTile(
            key: const Key('open_network'),
            icon: AppIcons.graph,
            label: t('Tontines connectées'),
            onTap: () => onOpen(NetworkScreen(group: g)),
          ),
        ]),
        const SizedBox(height: 14),
        GroupPurchasesCard(
          onProposals: () => onOpen(GroupProposalsScreen(groupId: g.id, groupName: g.name)),
          onOffers: () => onOpen(const OffersScreen()),
        ),
        if (g.canDelete) ...[
          const SizedBox(height: 20),
          TextButton.icon(
            key: const Key('delete_group'),
            style: TextButton.styleFrom(foregroundColor: Brand.danger, minimumSize: const Size.fromHeight(48)),
            onPressed: () => deleteGroup(context, g),
            icon: const Icon(AppIcons.trash),
            label: Text(t('Supprimer la tontine')),
          ),
        ] else if (g.isPresident && g.status == 'active') ...[
          const SizedBox(height: 20),
          // Le président cherche le bouton : on lui dit pourquoi il n'y est plus
          Text(
            t('Des paiements sont déjà déclarés : cette tontine ne peut plus être supprimée.'),
            key: const Key('delete_blocked'),
            textAlign: TextAlign.center,
            style: TextStyle(color: Brand.muted),
          ),
        ],
      ],
    );
  }
}
