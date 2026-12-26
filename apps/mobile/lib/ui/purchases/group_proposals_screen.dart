import 'package:material_ui/material_ui.dart';

import '../../api/purchases_api.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';
import 'offer_screen.dart';
import 'purchase_widgets.dart';

/// Offres proposées dans un groupe. Chacun décide pour lui-même : on montre combien de
/// membres ont réservé, jamais la liste de ceux qui n'ont pas répondu.
class GroupProposalsScreen extends StatelessWidget {
  const GroupProposalsScreen({
    super.key,
    required this.groupId,
    required this.groupName,
  });

  final String groupId;
  final String groupName;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(t('Achats proposés')),
      ),
      body: Loader<List<GroupProposal>>(
        load: () => Services.of(context).purchases.groupProposals(groupId),
        builder: (context, proposals, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: EdgeInsets.zero,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
                child: Row(
                  children: [
                    const RoundIcon(DuoIcons.usersThree),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        groupName,
                        style: const TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                child: Column(
                  children: [
                    if (proposals.isEmpty)
                      EmptyState(
                        icon: DuoIcons.basket,
                        title: t(
                          'Aucun achat proposé. Depuis une offre, touchez « Inviter » pour la proposer ici.',
                        ),
                      ),
                    for (final p in proposals) _ProposalCard(p, reload),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ProposalCard extends StatelessWidget {
  const _ProposalCard(this.p, this.reload);

  final GroupProposal p;
  final Future<void> Function() reload;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: Brand.outline),
      ),
      child: Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          key: Key('proposal_${p.offerId}'),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute<void>(
              builder: (_) => OfferScreen(offerId: p.offerId),
            ),
          ).then((_) => reload()),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    ProductThumb(p.title, size: 48),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${p.title} · ${p.unitLabel}',
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 16,
                            ),
                          ),
                          Text(
                            t('Proposé par {name}', {'name': p.proposedByName}),
                            style: TextStyle(color: Brand.muted, fontSize: 14),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    const RoundChevron(),
                  ],
                ),
                const SizedBox(height: 12),
                StatusPill(
                  t("Membres du groupe qui ont réservé : {n}", {
                    'n': p.confirmedMembers,
                  }),
                  icon: AppIcons.users,
                  color: Brand.green,
                  background: Brand.mint,
                ),
                const SizedBox(height: 8),
                Text(
                  t("Réservé : {n} sur {threshold} · fin le {date}", {
                    'n': p.confirmedUnits,
                    'threshold': p.thresholdUnits,
                    'date': formatDateTime(p.endsAt),
                  }),
                  style: TextStyle(color: Brand.muted, fontSize: 14),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
