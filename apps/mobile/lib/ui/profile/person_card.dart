import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'member_avatar.dart';

/// Anneau rempli de 0 à 100, autour d'un nombre ou d'une photo.
class ProgressRing extends StatelessWidget {
  const ProgressRing({
    super.key,
    required this.value,
    required this.color,
    required this.track,
    required this.size,
    required this.child,
  });

  final int? value;
  final Color color;
  final Color track;
  final double size;
  final Widget child;

  @override
  Widget build(BuildContext context) => SizedBox.square(
    dimension: size,
    child: Stack(
      alignment: Alignment.center,
      children: [
        // Décoratif : ce qu'il montre est toujours écrit à côté
        ExcludeSemantics(
          child: SizedBox.square(
            dimension: size - 5,
            child: CircularProgressIndicator(
              value: (value ?? 0) / 100,
              strokeWidth: 5,
              strokeCap: StrokeCap.round,
              color: color,
              backgroundColor: track,
            ),
          ),
        ),
        child,
      ],
    ),
  );
}

/// Une personne dans une liste : membre, payeur, bénéficiaire d'un tour ou score.
/// Partout le même dessin : photo dans un anneau, nom, détails, pastille, puis les actions dessous.
class PersonCard extends StatelessWidget {
  const PersonCard({
    super.key,
    required this.name,
    required this.photo,
    this.title,
    this.ring,
    this.color = Brand.green,
    this.track = Brand.mint,
    this.badge,
    this.details = const [],
    this.pill,
    this.trailing,
    this.highlighted = false,
    this.onTap,
    this.children = const [],
  });

  /// Nom de la personne sur la photo.
  final String name;
  final String? photo;

  /// Texte en gras, si ce n'est pas simplement le nom.
  final String? title;

  /// Part de l'anneau remplie, de 0 à 100 (null : anneau vide).
  final int? ring;
  final Color color;
  final Color track;

  /// Repère sur la photo : numéro du tour, ou coche.
  final Widget? badge;
  final List<String> details;
  final Widget? pill;
  final Widget? trailing;

  /// Fond vert pâle : ce qui se passe maintenant.
  final bool highlighted;
  final VoidCallback? onTap;

  /// Explications et boutons, sur toute la largeur.
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(top: 10),
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(20),
      boxShadow: [BoxShadow(color: Brand.ink.withValues(alpha: 0.06), blurRadius: 16, offset: const Offset(0, 6))],
    ),
    child: Material(
      color: highlighted ? const Color(0xFFF0FBF5) : Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: highlighted ? const BorderSide(color: Brand.green, width: 1.5) : BorderSide(color: Brand.outline),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  ProgressRing(
                    value: ring,
                    color: color,
                    track: track,
                    size: 68,
                    child: MemberAvatar(name: name, photo: photo, radius: 26, badge: badge, badgeColor: color),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          title ?? name,
                          style: const TextStyle(fontSize: 17, height: 1.25, fontWeight: FontWeight.w600),
                        ),
                        for (final d in details) Text(d, style: TextStyle(fontSize: 14, color: Brand.muted)),
                        if (pill != null) ...[const SizedBox(height: 6), pill!],
                      ],
                    ),
                  ),
                  if (trailing != null) ...[const SizedBox(width: 10), trailing!],
                ],
              ),
              for (final child in children) Padding(padding: const EdgeInsets.only(top: 10), child: child),
            ],
          ),
        ),
      ),
    ),
  );
}
