import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../l10n/l10n.dart';
import 'app_icons.dart';

/// Couleurs de l'app : le vert et le doré de la marque, plus vifs que dans le logo et les illustrations
/// (tool/illustrations.py). Chaque texte garde un contraste d'au moins 4,5 avec son fond.
abstract final class Brand {
  /// Police de l'app, livrée avec elle (assets/fonts).
  static const font = 'PlusJakartaSans';

  static const green = Color(0xFF007A4B);
  static const greenLight = Color(0xFF00A862);
  static const mint = Color(0xFFD8F7E7);
  static const gold = Color(0xFFFFB81C);

  /// Doré foncé : texte, icônes et pastilles « à faire » (le doré vif ne se lit pas comme texte).
  static const goldDark = Color(0xFF965C00);
  static const ink = Color(0xFF1F2933);
  static const surface = Colors.white;

  /// Bloc de chiffres à l'intérieur d'une carte.
  static const panel = Color(0xFFF4F6F5);

  /// Contour des cartes : fin et net, sans ombre.
  static Color get outline => ink.withValues(alpha: 0.10);

  /// Fond doré pâle : bandeaux « à faire », badges en attente.
  static const goldLight = Color(0xFFFFF0C7);

  /// Bouton doré vif, texte foncé : les achats groupés.
  static final goldButton = FilledButton.styleFrom(backgroundColor: gold, foregroundColor: ink);

  /// Fond neutre des badges secondaires.
  static const neutral = Color(0xFFF0F2F1);

  // Couleurs d'état
  static const success = Color(0xFF00784A);
  static const successBg = mint;
  static const warning = Color(0xFFB04A06);
  static const warningBg = goldLight;
  static const danger = Color(0xFFC81E1E);
  static const dangerBg = Color(0xFFFFE9E7);

  /// Texte secondaire.
  static Color get muted => ink.withValues(alpha: 0.65);

  /// Dégradé de la carte principale : assez foncé partout pour un texte blanc bien lisible.
  static const heroGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF00452E), Color(0xFF007C4B)],
  );
}

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: Brand.green,
    primary: Brand.green,
    secondary: Brand.gold,
    surface: Brand.surface,
  );
  const rounded = StadiumBorder();
  final base = ThemeData(colorScheme: scheme, useMaterial3: true, fontFamily: Brand.font);
  return base.copyWith(
    scaffoldBackgroundColor: Brand.surface,
    textTheme: base.textTheme
        .apply(bodyColor: Brand.ink, displayColor: Brand.ink)
        .copyWith(
          headlineMedium: base.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.6, color: Brand.ink),
          headlineSmall: base.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.5, color: Brand.ink),
          titleLarge: base.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.3, color: Brand.ink),
          titleMedium: base.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700, color: Brand.ink),
          // Lisible sans lunettes : rien en dessous de 14 px, le texte courant à 16 px
          bodyLarge: base.textTheme.bodyLarge?.copyWith(letterSpacing: 0, fontWeight: FontWeight.w500, color: Brand.ink),
          bodyMedium: base.textTheme.bodyMedium?.copyWith(letterSpacing: 0, fontSize: 16, fontWeight: FontWeight.w500, color: Brand.ink),
          bodySmall: base.textTheme.bodySmall?.copyWith(letterSpacing: 0, fontSize: 14, fontWeight: FontWeight.w500, color: Brand.ink),
          labelMedium: base.textTheme.labelMedium?.copyWith(letterSpacing: 0, fontSize: 14),
          labelSmall: base.textTheme.labelSmall?.copyWith(letterSpacing: 0, fontSize: 14),
        ),
    appBarTheme: const AppBarTheme(
      backgroundColor: Brand.surface,
      foregroundColor: Brand.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontFamily: Brand.font,
        fontSize: 20,
        fontWeight: FontWeight.w800,
        letterSpacing: -0.3,
        color: Brand.ink,
      ),
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      margin: const EdgeInsets.symmetric(vertical: 6),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: Brand.outline),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: Brand.green,
        minimumSize: const Size.fromHeight(54),
        shape: rounded,
        textStyle: const TextStyle(fontFamily: Brand.font, fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: Brand.green,
        minimumSize: const Size.fromHeight(54),
        shape: rounded,
        side: const BorderSide(color: Brand.green, width: 1.5),
        textStyle: const TextStyle(fontFamily: Brand.font, fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
    // Zones à toucher d'au moins 48 px, même pour un lien « texte »
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(64, 48),
        textStyle: const TextStyle(fontFamily: Brand.font, fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: Brand.ink.withValues(alpha: 0.15)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: Brand.green, width: 2),
      ),
    ),
    floatingActionButtonTheme: const FloatingActionButtonThemeData(
      backgroundColor: Brand.green,
      foregroundColor: Colors.white,
      shape: StadiumBorder(),
    ),
    chipTheme: base.chipTheme.copyWith(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      selectedColor: Brand.mint,
    ),
    actionIconTheme: ActionIconThemeData(
      backButtonIconBuilder: (_) => const Icon(AppIcons.arrowLeft),
      closeButtonIconBuilder: (_) => const Icon(AppIcons.x),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: Brand.ink,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
  );
}

/// Bouton rond de l'en-tête : une icône sur un fond gris pâle.
final roundIconStyle = IconButton.styleFrom(backgroundColor: Brand.panel, minimumSize: const Size(48, 48));

/// Icône dans un rond de couleur, en tête d'une carte ou d'un raccourci.
class RoundIcon extends StatelessWidget {
  const RoundIcon(this.icon, {super.key, this.color = Brand.green, this.background = Brand.mint, this.size = 48});

  final DuoIcon icon;
  final Color color;
  final Color background;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(color: background, shape: BoxShape.circle),
    child: DuoIconView(icon, color: color, size: size * 0.54),
  );
}

/// Chevron dans un rond : « ouvrir ».
class RoundChevron extends StatelessWidget {
  const RoundChevron({super.key});

  @override
  Widget build(BuildContext context) => Container(
    width: 32,
    height: 32,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      border: Border.all(color: Brand.outline),
    ),
    child: Icon(AppIcons.caretRight, size: 20, color: Brand.muted),
  );
}

/// Chiffres clés côte à côte dans un bloc gris : petit libellé, valeur en gras dessous.
class StatPanel extends StatelessWidget {
  const StatPanel(this.stats, {super.key});

  final List<(String, String)> stats;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
    decoration: BoxDecoration(color: Brand.panel, borderRadius: BorderRadius.circular(12)),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final (i, (label, value)) in stats.indexed) ...[
          if (i > 0) const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: TextStyle(fontSize: 14, color: Brand.muted)),
                const SizedBox(height: 2),
                Text(value, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              ],
            ),
          ),
        ],
      ],
    ),
  );
}

/// Grande carte en dégradé : la chose à faire maintenant, avec un seul bouton blanc.
class HeroCard extends StatelessWidget {
  const HeroCard({super.key, required this.children, this.action});

  final List<Widget> children;
  final Widget? action;

  /// Style du bouton blanc de la carte.
  static final buttonStyle = FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: Brand.green);

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(gradient: Brand.heroGradient, borderRadius: BorderRadius.circular(20)),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ...children,
        if (action != null) ...[const SizedBox(height: 18), action!],
      ],
    ),
  );
}

/// Avancement en segments, un par personne (barre continue au-delà de 12).
class StepProgress extends StatelessWidget {
  const StepProgress({
    super.key,
    required this.done,
    required this.total,
    required this.color,
    required this.background,
  });

  final int done;
  final int total;
  final Color color;
  final Color background;

  @override
  Widget build(BuildContext context) {
    if (total < 1 || total > 12) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(4),
        child: LinearProgressIndicator(
          value: total < 1 ? 0 : done / total,
          minHeight: 6,
          color: color,
          backgroundColor: background,
        ),
      );
    }
    return Row(
      children: [
        for (var i = 0; i < total; i++) ...[
          if (i > 0) const SizedBox(width: 6),
          Expanded(
            child: Container(
              height: 6,
              decoration: BoxDecoration(color: i < done ? color : background, borderRadius: BorderRadius.circular(4)),
            ),
          ),
        ],
      ],
    );
  }
}

/// Petit badge arrondi (statut, rôle, compteur).
class StatusPill extends StatelessWidget {
  const StatusPill(this.text, {super.key, this.color = Brand.ink, this.background = Brand.neutral, this.icon});

  final String text;
  final Color color;
  final Color background;
  final IconData? icon;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
    decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(20)),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) ...[Icon(icon, size: 16, color: color), const SizedBox(width: 4)],
        Flexible(
          child: Text(
            text,
            style: TextStyle(color: color, fontSize: 14, fontWeight: FontWeight.w700),
          ),
        ),
      ],
    ),
  );
}

/// Illustration de la marque (`assets/illustrations/<name>.svg`).
class Illustration extends StatelessWidget {
  const Illustration(this.name, {super.key, this.height, this.semanticLabel});

  final String name;
  final double? height;
  final String? semanticLabel;

  @override
  // Fond blanc, comme les écrans où le dessin est posé
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(20),
    child: SvgPicture.asset(
      'assets/illustrations/$name.svg',
      height: height,
      fit: BoxFit.contain,
      semanticsLabel: semanticLabel,
    ),
  );
}

/// Logo + nom.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 40});

  final double size;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      SvgPicture.asset('assets/illustrations/logo.svg', height: size, semanticsLabel: 'Mchango'),
      SizedBox(width: size * 0.3),
      Text(
        t('Mchango'),
        style: TextStyle(
          fontSize: size * 0.62,
          fontWeight: FontWeight.w800,
          letterSpacing: -0.5,
          color: Brand.green,
        ),
      ),
    ],
  );
}

/// Signature affichée sur les écrans et les reçus, jamais dans les SMS
/// (chaque caractère en plus peut faire facturer un SMS de plus).
const publisher = 'Mchango';

/// Signature « Mchango », discrète, en bas des écrans qui n'affichent pas déjà le logo.
class PublisherSignature extends StatelessWidget {
  const PublisherSignature({super.key});

  @override
  Widget build(BuildContext context) => Text(
    publisher,
    key: const Key('publisher'),
    textAlign: TextAlign.center,
    style: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.w700,
      letterSpacing: 0.4,
      color: Brand.ink.withValues(alpha: 0.5),
    ),
  );
}
