import 'package:material_ui/material_ui.dart';
import '../app_icons.dart';
import '../../api/models.dart';
import '../../api/purchases_api.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../action_tile.dart';
import '../common.dart';
import '../cycles/open_payment.dart';
import '../purchases/merchant_screen.dart';
import '../purchases/offer_screen.dart';
import '../purchases/offers_screen.dart';
import '../profile/photo_screen.dart';
import '../theme.dart';
import '../groups/create_group_screen.dart';
import '../groups/group_screen.dart';
import '../auth/approvals_screen.dart';
import '../groups/join_group_screen.dart';
import '../../l10n/l10n.dart';
import '../network/recommendation_cards.dart';
import 'home_widgets.dart';
import 'home_groups.dart';
import 'home_invitations.dart';
import 'main_shell.dart';
import 'next_step_card.dart';

/// Page « Accueil » : la prochaine chose à faire, mes tontines, trois raccourcis. Rien d'autre.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key, this.refresh, this.onTab});

  final Listenable? refresh;

  /// Aller à une autre page du menu du bas.
  final ValueChanged<HomeTab>? onTab;

  /// Au-delà, « Tout voir » mène à la page « Tontines ».
  static const _maxGroups = 3;

  /// « Maman Neema » reste « Maman Neema », pas seulement « Maman ».
  static String _firstName(String fullName) {
    final words = fullName.trim().split(RegExp(r'\s+'));
    const titles = {'maman', 'mama', 'mam', 'papa', 'mme', 'mr', 'mère', 'sœur', 'frère', 'pasteur', 'abbé'};
    return words.length > 1 && titles.contains(words.first.toLowerCase()) ? '${words[0]} ${words[1]}' : words.first;
  }

  static String _speech(String greeting, CarnetStep? next) => spoken([
    greeting,
    if (next != null && next.isPayment)
      t('Payer {amount} à {name}', {
        'amount': formatAmount(next.amountMinor, next.currency),
        'name': next.counterpart,
      }),
    if (next != null && !next.isPayment)
      t('Mon tour : je reçois {amount}', {'amount': formatAmount(next.amountMinor, next.currency)}),
    if (next != null) t('le {date}', {'date': formatDay(next.dueDate)}),
  ]);

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context);
    final name = services.auth.fullName ?? '';
    final firstName = _firstName(name);
    final greeting = firstName.isEmpty ? t('Bonjour') : t('Bonjour {name}', {'name': firstName});
    void open(Widget screen) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));

    return Scaffold(
      body: Loader<(List<Group>, List<PinResetRequest>, Carnet?, List<Merchant>, List<PurchaseInvitation>)>(
        refresh: refresh,
        load: () async {
          final groups = await services.api.myGroups();
          return (
            groups,
            // Les demandes à confirmer et le carnet ne doivent pas empêcher d'afficher les tontines
            await services.api.pendingPinResets().catchError((_) => <PinResetRequest>[]),
            await services.api.carnet().then<Carnet?>((c) => c).catchError((_) => null),
            // Boutiques dont je suis employé : l'espace boutique n'apparaît que pour elles
            await services.purchases.myMerchants().catchError((_) => <Merchant>[]),
            // Achats proposés à mes groupes : ils s'affichent d'eux-mêmes, sans chercher
            await loadPurchaseInvitations(services, groups).catchError((_) => <PurchaseInvitation>[]),
          );
        },
        builder: (context, data, reload) {
          final (groups, resets, carnet, merchants, invitations) = data;
          final next = carnet?.upcoming.firstOrNull;
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: EdgeInsets.zero,
              children: [
                HomeHeader(
                  name: name,
                  firstName: firstName,
                  speech: () => _speech(greeting, next),
                  onPhoto: () => open(const PhotoScreen()),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (next != null)
                        NextStepCard(
                          step: next,
                          onPay: () => openPayment(context, groupId: next.groupId, cycleNumber: next.cycleNumber),
                          onOpen: () => open(GroupScreen(groupId: next.groupId)),
                        ),
                      if (resets.isNotEmpty)
                        _ApprovalsBanner(requests: resets, onTap: () => open(const ApprovalsScreen())),
                      const SizedBox(height: 14),
                      RecommendationCards(onJoined: reload),
                      for (final inv in invitations)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: PurchaseInvitationCard(
                            invitation: inv,
                            onTap: () => open(OfferScreen(offerId: inv.proposal.offerId)),
                          ),
                        ),
                      Row(
                        children: [
                          Expanded(child: Text(t('Mes tontines'), style: Theme.of(context).textTheme.titleLarge)),
                          if (groups.isNotEmpty)
                            TextButton(
                              key: const Key('all_groups'),
                              onPressed: () => onTab?.call(HomeTab.groups),
                              child: Text(t('Tout voir')),
                            ),
                        ],
                      ),
                      if (groups.isEmpty) const NoGroupYet(),
                      // Ce qui demande une action d'abord : en cours, puis en préparation, puis terminées
                      for (final g in byUrgency(groups).take(_maxGroups))
                        GroupCard(
                          group: g,
                          mine: carnet?.groups.where((c) => c.groupId == g.id).firstOrNull,
                          onTap: () => open(GroupScreen(groupId: g.id)),
                        ),
                      const SizedBox(height: 16),
                      IntrinsicHeight(
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            HomeShortcut(
                              key: const Key('open_join'),
                              icon: DuoIcons.userPlus,
                              label: t('Rejoindre'),
                              hint: t('avec un code'),
                              onTap: () => open(const JoinGroupScreen()),
                            ),
                            const SizedBox(width: 10),
                            HomeShortcut(
                              key: const Key('open_create'),
                              icon: DuoIcons.plusCircle,
                              label: t('Créer'),
                              hint: t('une tontine'),
                              onTap: () => open(const CreateGroupScreen()),
                            ),
                            const SizedBox(width: 10),
                            HomeShortcut(
                              key: const Key('open_purchases'),
                              icon: DuoIcons.basket,
                              label: t('Achats'),
                              hint: t('Avec ton groupe, achète moins cher.'),
                              gold: true,
                              onTap: () => open(const OffersScreen()),
                            ),
                          ],
                        ),
                      ),
                      if (merchants.isNotEmpty) const SizedBox(height: 16),
                      ActionList([
                        for (final m in merchants)
                          ActionTile(
                            key: Key('open_merchant_${m.id}'),
                            icon: AppIcons.storefront,
                            label: t('Ma boutique : {name}', {'name': m.name}),
                            detail: t('Encaisser, remettre, publier une offre'),
                            onTap: () => open(MerchantScreen(merchant: m)),
                          ),
                      ]),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Je suis garant : quelqu'un me demande de confirmer son nouveau PIN.
class _ApprovalsBanner extends StatelessWidget {
  const _ApprovalsBanner({required this.requests, required this.onTap});

  final List<PinResetRequest> requests;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 14),
    child: Material(
      color: Brand.goldLight,
      borderRadius: BorderRadius.circular(16),
      child: ListTile(
        key: const Key('approvals_banner'),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        leading: const Icon(AppIcons.key, color: Brand.goldDark),
        title: Text(
          requests.length == 1
              ? t('{name} demande un nouveau PIN', {'name': requests.first.fullName})
              : t('{n} demandes de nouveau PIN', {'n': requests.length}),
          style: const TextStyle(fontWeight: FontWeight.w600),
        ),
        subtitle: Text(t('Vous êtes garant : confirmez seulement après lui avoir parlé.')),
        trailing: const Icon(AppIcons.caretRight, size: 18),
        onTap: onTap,
      ),
    ),
  );
}
