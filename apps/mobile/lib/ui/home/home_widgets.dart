import 'package:material_ui/material_ui.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../common.dart';
import '../profile/member_avatar.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';

/// Ma photo, bonjour, et « Écouter ».
class HomeHeader extends StatelessWidget {
  const HomeHeader({
    super.key,
    required this.name,
    required this.firstName,
    required this.speech,
    required this.onPhoto,
  });

  /// Nom complet, pour les initiales du rond.
  final String name;
  final String firstName;

  /// Ce que le bouton « Écouter » lit : bonjour, et la prochaine chose à faire.
  final String Function() speech;
  final VoidCallback onPhoto;

  @override
  Widget build(BuildContext context) => SafeArea(
    bottom: false,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 12, 0),
      child: Row(
        children: [
          // Ma photo : la toucher permet de la changer
          Semantics(
            button: true,
            label: t('Ma photo'),
            child: InkWell(
              key: const Key('my_photo'),
              customBorder: const CircleBorder(),
              onTap: onPhoto,
              child: ListenableBuilder(
                listenable: Services.of(context).photos,
                builder: (context, _) => MemberAvatar(
                  name: name,
                  photo: Services.of(context).photos.mine,
                  badge: Services.of(context).photos.missing ? const Icon(AppIcons.cameraFill) : null,
                ),
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t('Bonjour'), style: TextStyle(color: Brand.muted, fontSize: 14)),
                Text(
                  firstName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 19, height: 1.2, fontWeight: FontWeight.w700),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          ListenButton(text: speech),
        ],
      ),
    ),
  );
}

/// Raccourci de l'accueil : une case, une icône et un mot. Trois tiennent sur une ligne.
class HomeShortcut extends StatelessWidget {
  const HomeShortcut({
    super.key,
    required this.icon,
    required this.label,
    required this.hint,
    required this.onTap,
    this.gold = false,
  });

  final DuoIcon icon;
  final String label;

  /// Précision lue par le lecteur d'écran : « Rejoindre, avec un code ».
  final String hint;
  final VoidCallback onTap;
  final bool gold;

  @override
  Widget build(BuildContext context) => Expanded(
    child: Semantics(
      button: true,
      label: '$label, $hint',
      excludeSemantics: true,
      child: Material(
        color: gold ? Brand.goldLight : Brand.panel,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 14),
            child: Column(
              children: [
                DuoIconView(icon, size: 28, color: gold ? Brand.goldDark : Brand.green),
                const SizedBox(height: 6),
                Text(
                  label,
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 14, height: 1.2, fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class NoGroupYet extends StatelessWidget {
  const NoGroupYet({super.key});

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 16),
    child: Column(
      children: [
        const Illustration('seul', height: 160),
        const SizedBox(height: 12),
        Text(
          t("Vous n'êtes encore dans aucune tontine."),
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 4),
        Text(
          t('Seul, épargner prend du temps. Ensemble, chacun reçoit à son tour.'),
          textAlign: TextAlign.center,
          style: TextStyle(color: Brand.ink.withValues(alpha: 0.65)),
        ),
      ],
    ),
  );
}
