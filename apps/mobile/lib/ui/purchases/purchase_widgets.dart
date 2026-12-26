import 'package:material_ui/material_ui.dart';
import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../theme.dart';

/// Statut d'une commande, vu par l'acheteur.
Map<String, StatusStyle> get orderStatusStyles => {
  'reserved': StatusStyle(
    t('Réservée'),
    Brand.goldDark,
    AppIcons.bookmarkSimpleFill,
  ),
  'ready': StatusStyle(
    t('À payer et retirer'),
    Brand.goldDark,
    AppIcons.storefront,
  ),
  'paid': StatusStyle(
    t('Payée : à retirer'),
    Brand.green,
    AppIcons.package,
  ),
  'picked_up': StatusStyle(t('Retirée'), Brand.success, AppIcons.checkCircleFill),
  'cancelled': StatusStyle(t('Annulée'), Brand.muted, AppIcons.prohibit),
  'expired': StatusStyle(t('Expirée'), Brand.danger, AppIcons.clockCountdown),
};

Map<String, String> get offerStatusLabels => {
  'draft': t('Brouillon'),
  'open': t('Ouverte'),
  'closed': t('Clôturée'),
  'cancelled': t('Annulée'),
  'fulfilled': t('Terminée'),
};

/// Vignette du produit : initiale sur fond dégradé (pas de photo requise).
class ProductThumb extends StatelessWidget {
  const ProductThumb(this.title, {super.key, this.size = 56});

  final String title;
  final double size;

  @override
  Widget build(BuildContext context) {
    final letter = title.trim().isEmpty
        ? '·'
        : title.trim().characters.first.toUpperCase();
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Brand.mint, Color(0xFFA9EBCB)],
        ),
        borderRadius: BorderRadius.circular(size * 0.3),
      ),
      // Décoratif : le nom du produit est déjà lu à côté
      child: ExcludeSemantics(
        child: Text(
          letter,
          style: TextStyle(
            fontSize: size * 0.46,
            fontWeight: FontWeight.w800,
            color: Brand.green,
          ),
        ),
      ),
    );
  }
}

/// Temps restant avant la fin : « 3 j 4 h », « 5 h 20 », « < 1 h ».
String timeLeft(DateTime endsAt) {
  final d = endsAt.difference(DateTime.now());
  if (d.inMinutes < 60) return d.isNegative ? '0' : '< 1 h';
  if (d.inHours < 24) return '${d.inHours} h ${(d.inMinutes % 60).toString().padLeft(2, '0')}';
  return '${d.inDays} j ${d.inHours % 24} h';
}

/// Pastille « il reste X » : dorée, rouge quand il reste moins d'un jour.
class TimeLeftPill extends StatelessWidget {
  const TimeLeftPill(this.endsAt, {super.key});

  final DateTime endsAt;

  @override
  Widget build(BuildContext context) {
    final urgent = endsAt.difference(DateTime.now()).inHours < 24;
    return StatusPill(
      timeLeft(endsAt),
      icon: AppIcons.clock,
      color: urgent ? Brand.danger : Brand.goldDark,
      background: urgent ? Brand.dangerBg : Brand.goldLight,
    );
  }
}

/// Bloc blanc arrondi avec un titre de section facultatif.
class SectionCard extends StatelessWidget {
  const SectionCard({super.key, this.title, this.icon, required this.child});

  final String? title;
  final IconData? icon;
  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    margin: const EdgeInsets.only(top: 12),
    padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      border: Border.all(color: Brand.outline),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (title != null) ...[
          Row(
            children: [
              if (icon != null) ...[
                Icon(icon, size: 20, color: Brand.green),
                const SizedBox(width: 8),
              ],
              Expanded(
                child: Text(
                  title!,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
        ],
        // Les ListTile peignent leur fond sur le Material le plus proche
        Material(type: MaterialType.transparency, child: child),
      ],
    ),
  );
}

/// État vide : pastille d'icône, titre, explication.
class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.icon,
    required this.title,
    this.hint,
  });

  final DuoIcon icon;
  final String title;
  final String? hint;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 24),
    child: Column(
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: const BoxDecoration(
            color: Brand.mint,
            shape: BoxShape.circle,
          ),
          child: DuoIconView(icon, size: 44, color: Brand.green),
        ),
        const SizedBox(height: 16),
        Text(
          title,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.titleMedium,
        ),
        if (hint != null) ...[
          const SizedBox(height: 6),
          Text(
            hint!,
            textAlign: TextAlign.center,
            style: TextStyle(color: Brand.muted),
          ),
        ],
      ],
    ),
  );
}
