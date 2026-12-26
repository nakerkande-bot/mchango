import 'package:material_ui/material_ui.dart';
import '../../api/purchases_api.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';
import 'create_offer_screen.dart';
import 'offer_card.dart';
import 'purchase_widgets.dart';

class MerchantOffersTab extends StatefulWidget {
  const MerchantOffersTab({super.key, required this.merchant});

  final Merchant merchant;

  @override
  State<MerchantOffersTab> createState() => _MerchantOffersTabState();
}

class _MerchantOffersTabState extends State<MerchantOffersTab> {
  int _version = 0;

  Future<void> _create() async {
    final created = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => CreateOfferScreen(merchantId: widget.merchant.id),
      ),
    );
    if (created == true && mounted) setState(() => _version++);
  }

  /// Retirer une offre annule ses réservations : on demande d'abord.
  Future<void> _withdraw(Offer offer) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(t('Retirer l\'offre')),
        content: Text(t('Retirer « {title} » et annuler ses réservations ?', {'title': offer.title})),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('Annuler'))),
          FilledButton(
            key: const Key('withdraw_confirm'),
            onPressed: () => Navigator.pop(context, true),
            child: Text(t('Retirer l\'offre')),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await Services.of(context).purchases.cancelOffer(widget.merchant.id, offer.id);
      if (mounted) setState(() => _version++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = Services.of(context).purchases;
    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('new_offer'),
        onPressed: _create,
        icon: const Icon(AppIcons.plus),
        label: Text(t('Nouvelle offre')),
      ),
      body: Loader<List<Offer>>(
        key: ValueKey(_version),
        load: () => api.merchantOffers(widget.merchant.id),
        builder: (context, offers, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
            children: [
              if (offers.isEmpty)
                EmptyState(
                  icon: DuoIcons.tag,
                  title: t(
                    'Aucune offre. Créez la première : prix habituel, paliers, date de fin.',
                  ),
                ),
              for (final o in offers)
                Container(
                  margin: const EdgeInsets.only(bottom: 14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(22),
                    border: Border.all(color: Brand.outline),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            ProductThumb(o.title, size: 46),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                '${o.title} · ${o.unitLabel}',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 16,
                                ),
                              ),
                            ),
                            StatusPill(
                              offerStatusLabels[o.status] ?? o.status,
                              color: o.status == 'open'
                                  ? Brand.green
                                  : Brand.ink,
                              background: o.status == 'open'
                                  ? Brand.mint
                                  : Brand.neutral,
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                        OfferProgress(offer: o),
                        if (o.status == 'draft') ...[
                          const SizedBox(height: 12),
                          BusyButton(
                            key: Key('publish_${o.id}'),
                            label: t('Publier'),
                            onPressed: () async {
                              await api.publishOffer(widget.merchant.id, o.id);
                              await reload();
                            },
                          ),
                        ],
                        if (o.status == 'draft' || o.status == 'open') ...[
                          const SizedBox(height: 8),
                          OutlinedButton(
                            key: Key('withdraw_${o.id}'),
                            style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                            onPressed: () => _withdraw(o),
                            child: Text(t('Retirer l\'offre')),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
