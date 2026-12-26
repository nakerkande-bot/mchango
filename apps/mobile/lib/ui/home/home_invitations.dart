import 'package:material_ui/material_ui.dart';
import '../../api/models.dart';
import '../../api/purchases_api.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';

/// Un achat proposé à l'un de mes groupes, que je n'ai pas encore réservé.
class PurchaseInvitation {
  PurchaseInvitation(this.groupName, this.proposal);
  final String groupName;
  final GroupProposal proposal;
}

/// Achats ouverts proposés à mes groupes, sans ceux que j'ai proposés moi-même ou déjà réservés.
/// Au plus 3, les plus proches de leur fin d'abord : l'accueil montre ce qui presse, pas un catalogue.
Future<List<PurchaseInvitation>> loadPurchaseInvitations(AppServices services, List<Group> groups) async {
  final mine = await services.purchases.myOrders().catchError((_) => <PurchaseOrder>[]);
  final reserved = {
    for (final o in mine)
      if (o.status != 'cancelled' && o.status != 'expired') o.offerId,
  };
  final seen = <String>{};
  final out = <PurchaseInvitation>[];
  for (final g in groups) {
    final proposals = await services.purchases.groupProposals(g.id).catchError((_) => <GroupProposal>[]);
    for (final p in proposals) {
      if (p.status != 'open' || p.proposedByMe || reserved.contains(p.offerId) || !seen.add(p.offerId)) continue;
      out.add(PurchaseInvitation(g.name, p));
    }
  }
  out.sort((a, b) => a.proposal.endsAt.compareTo(b.proposal.endsAt));
  return out.take(3).toList();
}

/// « Maman Neema vous invite à acheter : Farine de maïs » : un gros bouton, rien à chercher.
class PurchaseInvitationCard extends StatelessWidget {
  const PurchaseInvitationCard({super.key, required this.invitation, required this.onTap});

  final PurchaseInvitation invitation;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = invitation.proposal;
    return Container(
      key: Key('invitation_${p.offerId}'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Brand.goldLight,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Brand.goldDark.withValues(alpha: 0.4), width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(AppIcons.envelopeSimple, color: Brand.goldDark),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  t('{name} vous invite à acheter', {'name': p.proposedByName}),
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(p.title, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          Text(
            t('Groupe : {name} · fin le {date}', {
              'name': invitation.groupName,
              'date': formatDate(p.endsAt.toLocal().toIso8601String().substring(0, 10)),
            }),
            style: TextStyle(color: Brand.muted),
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            key: Key('open_invitation_${p.offerId}'),
            style: Brand.goldButton,
            onPressed: onTap,
            icon: const Icon(AppIcons.basket),
            label: Text(t('Voir et réserver')),
          ),
        ],
      ),
    );
  }
}
