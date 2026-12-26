import 'package:material_ui/material_ui.dart';
import '../app_icons.dart';
import '../attestations/attestation_screen.dart';
import '../../api/models.dart';
import '../../api/purchases_api.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../carnet/carnet_screen.dart';
import '../common.dart';
import '../feedback/feedback_screen.dart';
import '../language_picker.dart';
import '../purchases/merchant_screen.dart';
import '../purchases/offer_screen.dart';
import '../purchases/offers_screen.dart';
import '../profile/photo_screen.dart';
import '../theme.dart';
import '../groups/create_group_screen.dart';
import '../groups/group_screen.dart';
import '../auth/approvals_screen.dart';
import '../groups/join_group_screen.dart';
import '../cycles/to_verify_screen.dart';
import '../../l10n/l10n.dart';
import '../network/recommendation_cards.dart';
import 'home_widgets.dart';
import 'home_groups.dart';
import 'home_invitations.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  /// Incrémenté au retour d'un écran : recharge la liste.
  int _version = 0;

  /// Statut choisi dans « Mes tontines » (null : toutes).
  String? _filter;

  /// Un filtre dont le statut n'existe plus (tontine démarrée depuis) ne cache rien.
  bool _shown(Group g, List<Group> all) =>
      _filter == null || g.status == _filter || !showsStatusFilter(all) || !statusesOf(all).contains(_filter);

  void _refresh() => setState(() => _version++);

  Future<void> _open(BuildContext context, Widget screen) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    _refresh();
  }

  /// Active ou coupe l'ouverture par empreinte. Le PIN reste toujours valable.
  Future<void> _toggleBiometric(BuildContext context) async {
    final auth = Services.of(context).auth;
    if (!await auth.biometricAvailable()) {
      if (context.mounted) {
        showInfo(context, t('Pas d\'empreinte sur ce téléphone : enregistrez-en une dans les réglages du téléphone.'));
      }
      return;
    }
    final enabled = await auth.biometricEnabled();
    if (!context.mounted) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        icon: const Icon(AppIcons.fingerprint, size: 40),
        title: Text(enabled ? t('Couper l\'empreinte ?') : t('Ouvrir Mchango avec votre empreinte ?')),
        content: Text(
          enabled
              ? t('Vous ouvrirez Mchango avec votre PIN seulement.')
              : t(
                  "Votre PIN reste valable à tout moment. Attention : toute empreinte enregistrée sur ce téléphone pourra ouvrir Mchango. Ne l'activez pas si quelqu'un d'autre a mis son empreinte.",
                ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('Annuler'))),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(enabled ? t('Couper') : t('Activer')),
          ),
        ],
      ),
    );
    if (ok != true) return;
    if (enabled) {
      await auth.disableBiometric();
      if (context.mounted) showInfo(context, t('Empreinte coupée : ouverture par PIN.'));
    } else {
      final done = await auth.enableBiometric();
      if (context.mounted) {
        showInfo(context, done ? t('Empreinte activée.') : t("Empreinte non reconnue : rien n'a changé."));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context);
    // « Maman Neema » → « Maman Neema », pas seulement « Maman » : on garde le titre avec le prénom
    final words = (services.auth.fullName ?? '').trim().split(RegExp(r'\s+'));
    const titles = {'maman', 'mama', 'mam', 'papa', 'mme', 'mr', 'mère', 'sœur', 'frère', 'pasteur', 'abbé'};
    final firstName = words.length > 1 && titles.contains(words.first.toLowerCase())
        ? '${words[0]} ${words[1]}'
        : words.first;
    return Scaffold(
      body: Loader<(List<Group>, List<PinResetRequest>, Carnet?, List<Merchant>, List<PurchaseInvitation>, int?)>(
        key: ValueKey(_version),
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
            // Paiements qui attendent ma réponse (null : pas chargé, le menu reste là)
            await services.api.paymentsToVerify().then<int?>((p) => p.length).catchError((_) => null),
          );
        },
        builder: (context, data, reload) => RefreshIndicator(
          onRefresh: reload,
          child: CustomScrollView(
            slivers: [
              SliverToBoxAdapter(
                child: HomeHeader(
                  name: services.auth.fullName ?? '',
                  greeting: firstName.isEmpty ? t('Bonjour') : t('Bonjour {name}', {'name': firstName}),
                  groups: data.$1,
                  speech: () {
                    final greeting = firstName.isEmpty ? t('Bonjour') : t('Bonjour {name}', {'name': firstName});
                    final next = data.$3?.upcoming.firstOrNull;
                    return spoken([
                      greeting,
                      if (next != null && next.isPayment)
                        t('Payer {amount} à {name}', {
                          'amount': formatAmount(next.amountMinor, next.currency),
                          'name': next.counterpart,
                        }),
                      if (next != null && !next.isPayment)
                        t('Mon tour : je reçois {amount}', {'amount': formatAmount(next.amountMinor, next.currency)}),
                      if (next != null) t('le {date}', {'date': formatDate(next.dueDate)}),
                    ]);
                  },
                  onMenu: (v) => switch (v) {
                    'photo' => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const PhotoScreen())),
                    'lock' => services.auth.lock(),
                    'biometric' => _toggleBiometric(context),
                    'feedback' => _open(context, FeedbackScreen(groups: data.$1)),
                    'attestation' => _open(context, const AttestationScreen()),
                    // Les rappels SMS suivent aussi la langue choisie (enregistrée sur le serveur)
                    'language' => showLanguageDialog(
                      context,
                      onChanged: (l) => services.api.setLanguage(l.code).catchError((_) {}),
                    ),
                    _ => services.auth.forgetDevice(),
                  },
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                sliver: SliverList.list(
                  children: [
                    if (data.$3?.upcoming.firstOrNull case final step?)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 16),
                        child: NextStepCard(
                          step: step,
                          onOpen: () => _open(context, GroupScreen(groupId: step.groupId)),
                        ),
                      ),
                    if (data.$6 case final waiting? when waiting > 0)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 16),
                        child: ToVerifyBanner(
                          key: const Key('to_verify_banner'),
                          count: waiting,
                          onTap: () => _open(context, const ToVerifyScreen()),
                        ),
                      ),
                    if (data.$2.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 16),
                        child: Material(
                          color: Brand.goldLight,
                          borderRadius: BorderRadius.circular(18),
                          child: ListTile(
                            key: const Key('approvals_banner'),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
                            leading: const Icon(AppIcons.key, color: Brand.goldDark),
                            title: Text(
                              data.$2.length == 1
                                  ? t('{name} demande un nouveau PIN', {'name': data.$2.first.fullName})
                                  : t('{n} demandes de nouveau PIN', {'n': data.$2.length}),
                              style: const TextStyle(fontWeight: FontWeight.w600),
                            ),
                            subtitle: Text(t('Vous êtes garant : confirmez seulement après lui avoir parlé.')),
                            trailing: const Icon(AppIcons.caretRight),
                            onTap: () => _open(context, const ApprovalsScreen()),
                          ),
                        ),
                      ),
                    RecommendationCards(onJoined: reload),
                    for (final inv in data.$5)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: PurchaseInvitationCard(
                          invitation: inv,
                          onTap: () => _open(context, OfferScreen(offerId: inv.proposal.offerId)),
                        ),
                      ),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        HomeShortcut(
                          key: const Key('open_join'),
                          icon: DuoIcons.userPlus,
                          label: t('Rejoindre'),
                          hint: t('avec un code'),
                          onTap: () => _open(context, const JoinGroupScreen()),
                        ),
                        HomeShortcut(
                          key: const Key('open_create'),
                          icon: DuoIcons.plusCircle,
                          label: t('Créer'),
                          hint: t('une tontine'),
                          onTap: () => _open(context, const CreateGroupScreen()),
                        ),
                        // Toujours là, même quand rien n'attend
                        HomeShortcut(
                          key: const Key('open_to_verify'),
                          icon: DuoIcons.sealCheck,
                          label: t('À vérifier'),
                          hint: data.$6 == 0
                              ? t("Aucun paiement n'attend votre réponse.")
                              : t('Voir les paiements qui attendent votre réponse'),
                          count: data.$6 ?? 0,
                          onTap: () => _open(context, const ToVerifyScreen()),
                        ),
                        HomeShortcut(
                          key: const Key('open_purchases'),
                          icon: DuoIcons.basket,
                          label: t('Achats groupés'),
                          hint: t('Avec ton groupe, achète moins cher.'),
                          gold: true,
                          onTap: () => _open(context, const OffersScreen()),
                        ),
                      ],
                    ),
                    for (final m in data.$4)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Card(
                          child: ListTile(
                            key: Key('open_merchant_${m.id}'),
                            leading: const Icon(AppIcons.storefront, color: Brand.green),
                            title: Text(
                              t('Ma boutique : {name}', {'name': m.name}),
                              style: const TextStyle(fontWeight: FontWeight.w600),
                            ),
                            subtitle: Text(t('Encaisser, remettre, publier une offre')),
                            trailing: const Icon(AppIcons.caretRight),
                            onTap: () => _open(context, MerchantScreen(merchant: m)),
                          ),
                        ),
                      ),
                    if (data.$3 != null && data.$3!.groups.isNotEmpty) ...[
                      const SizedBox(height: 24),
                      Row(
                        children: [
                          Expanded(child: Text(t('Mon carnet'), style: Theme.of(context).textTheme.titleLarge)),
                          TextButton(
                            key: const Key('open_carnet'),
                            onPressed: () => _open(context, const CarnetScreen()),
                            child: Text(t('Tout voir')),
                          ),
                        ],
                      ),
                      TotalsCard(totals: data.$3!.totals),
                    ],
                    const SizedBox(height: 24),
                    Text(t('Mes tontines'), style: Theme.of(context).textTheme.titleLarge),
                    const SizedBox(height: 8),
                    if (data.$1.isEmpty) const NoGroupYet(),
                    // Ce qui demande une action d'abord : en cours, puis en préparation, puis terminées
                    if (showsStatusFilter(data.$1))
                      GroupStatusFilter(
                        statuses: statusesOf(data.$1),
                        selected: _filter,
                        onSelected: (s) => setState(() => _filter = s),
                      ),
                    for (final g in byUrgency(data.$1).where((g) => _shown(g, data.$1)))
                      GroupCard(
                        group: g,
                        onTap: () => _open(context, GroupScreen(groupId: g.id)),
                      ),
                    const SizedBox(height: 32),
                    const PublisherSignature(),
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
