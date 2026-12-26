import 'package:material_ui/material_ui.dart';
import '../../api/purchases_api.dart';
import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../theme.dart';
import 'purchase_widgets.dart';

/// Prix collectif, prix habituel barré et réduction.
class OfferPrice extends StatelessWidget {
  const OfferPrice({super.key, required this.offer, this.large = false});

  final Offer offer;
  final bool large;

  @override
  Widget build(BuildContext context) {
    final o = offer;
    return Wrap(
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 8,
      runSpacing: 4,
      children: [
        Text(
          formatAmount(o.displayPriceMinor, o.currency),
          style: TextStyle(
            fontSize: large ? 32 : 21,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.5,
            color: Brand.green,
          ),
        ),
        Text(
          formatAmount(o.regularPriceMinor, o.currency),
          style: TextStyle(
            color: Brand.muted,
            fontSize: large ? 16 : 14,
            decoration: TextDecoration.lineThrough,
          ),
        ),
        if (o.discountPercent > 0)
          StatusPill(
            '-${o.discountPercent} %',
            color: Brand.goldDark,
            background: Brand.goldLight,
          ),
      ],
    );
  }
}

/// Unités confirmées par rapport au seuil, et ce qui manque.
class OfferProgress extends StatelessWidget {
  const OfferProgress({super.key, required this.offer});

  final Offer offer;

  @override
  Widget build(BuildContext context) {
    final o = offer;
    final threshold = o.thresholdUnits == 0 ? 1 : o.thresholdUnits;
    final reached = o.missingUnits == 0;
    final next = o.nextTier;
    final caption = o.missingUnits > 0
        ? t("Encore {n} pour avoir le prix du groupe", {
            'n': o.missingUnits,
          })
        : next == null
        ? t('Meilleur prix atteint')
        : t('Encore {n} pour passer à {price}', {
            'n': next.minQuantity - o.confirmedUnits,
            'price': formatAmount(next.unitPriceMinor, o.currency),
          });
    final accent = reached ? Brand.green : Brand.goldDark;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          t("Réservé : {n} sur {threshold} {unit}", {
            'n': o.confirmedUnits,
            'threshold': o.thresholdUnits,
            'unit': o.unitLabel,
          }),
          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
        ),
        const SizedBox(height: 8),
        ClipRRect(
          borderRadius: BorderRadius.circular(10),
          child: TweenAnimationBuilder<double>(
            tween: Tween(
              end: (o.confirmedUnits / threshold).clamp(0, 1).toDouble(),
            ),
            duration: const Duration(milliseconds: 600),
            curve: Curves.easeOutCubic,
            builder: (_, v, _) => LinearProgressIndicator(
              value: v,
              minHeight: 8,
              backgroundColor: Brand.neutral,
              // Doré foncé : le doré clair se confondait avec le fond de la barre
              color: reached ? Brand.greenLight : Brand.goldDark,
            ),
          ),
        ),
        const SizedBox(height: 8),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(
              reached ? AppIcons.checkCircleFill : AppIcons.trendUp,
              size: 16,
              color: accent,
            ),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                caption,
                style: TextStyle(
                  color: accent,
                  fontWeight: FontWeight.w600,
                  fontSize: 14,
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// Carte d'une offre dans une liste.
class OfferCard extends StatelessWidget {
  const OfferCard({super.key, required this.offer, required this.onTap});

  final Offer offer;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final o = offer;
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
          key: Key('offer_${o.id}'),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    ProductThumb(o.title),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            o.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              height: 1.2,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            o.unitLabel,
                            style: TextStyle(
                              color: Brand.muted,
                              fontSize: 14,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Row(
                            children: [
                              Icon(
                                AppIcons.storefront,
                                size: 14,
                                color: Brand.muted,
                              ),
                              const SizedBox(width: 4),
                              Expanded(
                                child: Text(
                                  '${o.merchantName}, ${o.commune}',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    color: Brand.muted,
                                    fontSize: 14,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    TimeLeftPill(o.endsAt),
                  ],
                ),
                const SizedBox(height: 14),
                OfferPrice(offer: o),
                const SizedBox(height: 14),
                OfferProgress(offer: o),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
