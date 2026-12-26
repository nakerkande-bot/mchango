import 'offer_discussion.dart';
import 'package:material_ui/material_ui.dart';
import '../../api/purchases_api.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';
import 'my_orders_screen.dart';
import 'offer_card.dart';
import 'purchase_widgets.dart';
import 'reserve_sheet.dart';
import 'invite_sheet.dart';

/// Fiche d'une offre : l'économie, le seuil, et deux gestes : Participer, Inviter.
class OfferScreen extends StatefulWidget {
  const OfferScreen({super.key, required this.offerId});

  final String offerId;

  @override
  State<OfferScreen> createState() => _OfferScreenState();
}

class _OfferScreenState extends State<OfferScreen> {
  int _version = 0;

  Future<(Offer, PurchaseOrder?)> _load() async {
    final api = Services.of(context).purchases;
    final offer = await api.offer(widget.offerId);
    final mine = await api.myOrders();
    return (
      offer,
      mine
          .where((o) => o.offerId == offer.id && o.status != 'cancelled')
          .firstOrNull,
    );
  }

  Future<void> _reserve(Offer offer) async {
    final done = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => ReserveSheet(offer: offer),
    );
    if (done == true && mounted) {
      showInfo(
        context,
        t(
          'Réservation enregistrée. Vous paierez en boutique après la clôture.',
        ),
      );
      setState(() => _version++);
    }
  }

  Future<void> _invite(Offer offer) => showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    backgroundColor: Colors.white,
    builder: (_) => InviteSheet(offer: offer),
  );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(t('Détail de l\'offre')),
      ),
      body: Loader<(Offer, PurchaseOrder?)>(
        key: ValueKey(_version),
        load: _load,
        builder: (context, data, reload) {
          final (o, mine) = data;
          // Les deux gestes restent visibles en bas de l'écran, même sur un petit téléphone
          return Column(
            children: [
              Expanded(child: _details(context, o, reload)),
              SafeArea(
                top: false,
                child: Container(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(24),
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: Brand.ink.withValues(alpha: 0.10),
                        blurRadius: 16,
                        offset: const Offset(0, -4),
                      ),
                    ],
                  ),
                  child: _actions(context, o, mine),
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _details(
    BuildContext context,
    Offer o,
    Future<void> Function() reload,
  ) => RefreshIndicator(
    onRefresh: reload,
    child: ListView(
      padding: EdgeInsets.zero,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ProductThumb(o.title, size: 64),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      o.title,
                      style: const TextStyle(
                        fontSize: 26,
                        fontWeight: FontWeight.w800,
                        height: 1.15,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      o.unitLabel,
                      style: TextStyle(
                        color: Brand.muted,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        const Icon(
                          AppIcons.storefront,
                          size: 16,
                          color: Brand.green,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            '${o.merchantName} · ${o.commune}',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        // La marchandise d'abord : on voit ce qu'on achète
        if (o.photos.isNotEmpty) ...[const SizedBox(height: 12), OfferPhotos(paths: o.photos)],
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: OfferPrice(offer: o, large: true)),
                        TimeLeftPill(o.endsAt),
                      ],
                    ),
                    const SizedBox(height: 18),
                    OfferProgress(offer: o),
                  ],
                ),
              ),
              SectionCard(
                title: t('Prix selon les unités réservées'),
                icon: AppIcons.steps,
                child: Column(
                  children: [
                    for (final tier in o.tiers) _TierRow(offer: o, tier: tier),
                  ],
                ),
              ),
              SectionCard(
                child: Column(
                  children: [
                    InfoRow(
                      t('Fin'),
                      formatDateTime(o.endsAt),
                      icon: AppIcons.clock,
                    ),
                    const Divider(height: 20),
                    InfoRow(
                      t('Retrait et paiement'),
                      o.merchantAddress,
                      icon: AppIcons.storefront,
                    ),
                    const Divider(height: 20),
                    InfoRow(
                      t('Délai pour retirer'),
                      t('{n} h après la clôture', {'n': o.pickupWindowHours}),
                      icon: AppIcons.timer,
                    ),
                  ],
                ),
              ),
              if (o.description != null) ...[
                const SizedBox(height: 16),
                Text(o.description!, style: const TextStyle(height: 1.4)),
              ],
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Brand.mint,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(
                      AppIcons.shieldCheck,
                      size: 20,
                      color: Brand.green,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        t(
                          'Sous le seuil à la date de fin, l\'offre est annulée et personne ne paie. Vous payez la boutique au retrait : Mchango ne touche pas à l\'argent.',
                        ),
                        style: TextStyle(
                          color: Brand.ink.withValues(alpha: 0.8),
                          fontSize: 14,
                          height: 1.4,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        // Voir la marchandise et en discuter, entre membres et avec la boutique
        if (o.status != 'draft') OfferDiscussion(offerId: o.id),
      ],
    ),
  );

  /// Participer (ou ma réservation), et Inviter côte à côte.
  Widget _actions(BuildContext context, Offer o, PurchaseOrder? mine) {
    // Boutons simples : ils ouvrent une feuille, rien ne charge
    final tall = ButtonStyle(
      minimumSize: WidgetStateProperty.all(const Size.fromHeight(52)),
    );
    final invite = o.isOpen
        ? OutlinedButton.icon(
            key: const Key('invite'),
            style: tall,
            onPressed: () => _invite(o),
            icon: const Icon(AppIcons.shareNetwork),
            label: Text(t('Inviter')),
          )
        : null;
    if (mine != null) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Material(
            color: Brand.mint,
            borderRadius: BorderRadius.circular(16),
            child: ListTile(
              key: const Key('my_reservation'),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
              leading: const Icon(AppIcons.bookmarkSimpleFill, color: Brand.green),
              title: Text(
                t('Ma réservation : {n} {unit}', {
                  'n': mine.quantity,
                  'unit': o.unitLabel,
                }),
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
              subtitle: Text(
                orderStatusStyles[mine.status]?.label ?? mine.status,
              ),
              trailing: const Icon(AppIcons.caretRight),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute<void>(builder: (_) => const MyOrdersScreen()),
              ),
            ),
          ),
          if (invite != null) ...[const SizedBox(height: 8), invite],
        ],
      );
    }
    if (!o.isOpen) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Text(
          t('Cette offre n\'accepte plus de réservation.'),
          textAlign: TextAlign.center,
          style: TextStyle(color: Brand.muted, fontWeight: FontWeight.w600),
        ),
      );
    }
    return Row(
      children: [
        Expanded(
          flex: 3,
          child: FilledButton.icon(
            key: const Key('participate'),
            style: tall,
            onPressed: () => _reserve(o),
            icon: const Icon(AppIcons.basket),
            label: Text(t('Participer')),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(flex: 2, child: invite!),
      ],
    );
  }
}

/// Un palier de prix : coche verte quand il est atteint, mis en avant pour le palier en cours.
class _TierRow extends StatelessWidget {
  const _TierRow({required this.offer, required this.tier});

  final Offer offer;
  final OfferTier tier;

  @override
  Widget build(BuildContext context) {
    final o = offer;
    final reached = o.confirmedUnits >= tier.minQuantity;
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: reached ? Brand.mint : Brand.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: reached
              ? Brand.green.withValues(alpha: 0.25)
              : Brand.ink.withValues(alpha: 0.06),
        ),
      ),
      child: Row(
        children: [
          Icon(
            reached ? AppIcons.checkCircleFill : AppIcons.circle,
            size: 22,
            color: reached ? Brand.green : Brand.muted,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              t('À partir de {n}', {'n': tier.minQuantity}),
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: reached ? Brand.ink : Brand.muted,
              ),
            ),
          ),
          Text(
            formatAmount(tier.unitPriceMinor, o.currency),
            style: TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 16,
              color: reached ? Brand.green : Brand.ink,
            ),
          ),
        ],
      ),
    );
  }
}
