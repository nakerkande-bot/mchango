import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';
import '../../api/models.dart';
import '../../api/purchases_api.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';

/// Inviter : proposer à un de mes groupes, ou partager sur WhatsApp. Aucun achat n'est engagé.
class InviteSheet extends StatelessWidget {
  const InviteSheet({super.key, required this.offer});

  final Offer offer;

  static String shareText(Offer o) => t(
    '{title} ({unit}) à {price} au lieu de {regular} chez {shop}, {commune}. Réservez dans l\'app Mchango, rubrique Achats groupés, avant le {date}.',
    {
      'title': o.title,
      'unit': o.unitLabel,
      'price': formatAmount(o.displayPriceMinor, o.currency),
      'regular': formatAmount(o.regularPriceMinor, o.currency),
      'shop': o.merchantName,
      'commune': o.commune,
      'date': formatDateTime(o.endsAt),
    },
  );

  Future<void> _propose(BuildContext context, Group g) async {
    try {
      await Services.of(context).purchases.proposeToGroup(offer.id, g.id);
      if (context.mounted) {
        Navigator.pop(context);
        showInfo(context, t('Offre proposée à {group}.', {'group': g.name}));
      }
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  Future<void> _whatsApp(BuildContext context) async {
    try {
      // Le partage est enregistré (origine de l'invitation) avant d'ouvrir WhatsApp
      await Services.of(context).purchases.shareOnWhatsApp(offer.id);
      await SharePlus.instance.share(ShareParams(text: shareText(offer)));
      if (context.mounted) Navigator.pop(context);
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = Services.of(context).api;
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(t('Inviter'), style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 2),
            Text(
              t('Aucun achat n\'est engagé par l\'envoi d\'une invitation.'),
              style: TextStyle(color: Brand.muted),
            ),
            const SizedBox(height: 14),
            Material(
              color: Brand.mint,
              borderRadius: BorderRadius.circular(16),
              child: ListTile(
                key: const Key('share_whatsapp'),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                leading: const CircleAvatar(
                  backgroundColor: Brand.green,
                  child: Icon(
                    AppIcons.whatsappLogo,
                    color: Colors.white,
                    size: 20,
                  ),
                ),
                title: Text(
                  t('Partager via WhatsApp'),
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                trailing: const Icon(AppIcons.caretRight),
                onTap: () => _whatsApp(context),
              ),
            ),
            const SizedBox(height: 18),
            Text(
              t('Proposer à un de mes groupes'),
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 6),
            Flexible(
              child: Loader<List<Group>>(
                load: api.myGroups,
                builder: (context, groups, _) => groups.isEmpty
                    ? Padding(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        child: Text(
                          t('Vous n\'êtes encore dans aucun groupe.'),
                          style: TextStyle(color: Brand.muted),
                        ),
                      )
                    : ListView(
                        shrinkWrap: true,
                        children: [
                          for (final g in groups)
                            ListTile(
                              key: Key('propose_${g.id}'),
                              contentPadding: EdgeInsets.zero,
                              leading: const CircleAvatar(
                                backgroundColor: Brand.neutral,
                                child: Icon(
                                  AppIcons.usersThree,
                                  color: Brand.green,
                                ),
                              ),
                              title: Text(
                                g.name,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              trailing: const Icon(AppIcons.paperPlaneTiltLine),
                              onTap: () => _propose(context, g),
                            ),
                        ],
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
