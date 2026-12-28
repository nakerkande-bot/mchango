import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../action_tile.dart';
import '../app_icons.dart';
import '../attestations/attestation_screen.dart';
import '../feedback/feedback_screen.dart';
import '../language_picker.dart';
import '../profile/member_avatar.dart';
import '../profile/photo_screen.dart';
import '../theme.dart';
import 'biometric_setting.dart';

/// Page « Moi » : ma photo, la langue, la sécurité, et ce que je peux demander à Mchango.
class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  /// Il faudra un code SMS pour revenir : on demande d'abord.
  Future<void> _signOut(BuildContext context) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(t('Se déconnecter de ce téléphone')),
        content: Text(t('Pour revenir, il faudra un code reçu par SMS et votre PIN.')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('Annuler'))),
          FilledButton(
            key: const Key('confirm_forget'),
            onPressed: () => Navigator.pop(context, true),
            child: Text(t('Se déconnecter')),
          ),
        ],
      ),
    );
    if (ok == true && context.mounted) await Services.of(context).auth.forgetDevice();
  }

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context);
    final name = services.auth.fullName ?? '';
    void open(Widget screen) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    return Scaffold(
      appBar: AppBar(title: Text(t('Moi'))),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          ListenableBuilder(
            listenable: services.photos,
            builder: (context, _) => Column(
              children: [
                Semantics(
                  button: true,
                  label: t('Ma photo'),
                  child: InkWell(
                    key: const Key('profile_photo'),
                    customBorder: const CircleBorder(),
                    onTap: () => open(const PhotoScreen()),
                    child: MemberAvatar(
                      name: name,
                      photo: services.photos.mine,
                      radius: 46,
                      badge: const Icon(AppIcons.cameraFill),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Text(name, textAlign: TextAlign.center, style: Theme.of(context).textTheme.headlineSmall),
              ],
            ),
          ),
          const SizedBox(height: 20),
          ActionList([
            ActionTile(
              key: const Key('menu_photo'),
              icon: AppIcons.camera,
              label: t('Ma photo'),
              onTap: () => open(const PhotoScreen()),
            ),
            ActionTile(
              key: const Key('menu_language'),
              icon: AppIcons.translate,
              label: t('Langue'),
              detail: Lang.instance.current.label,
              // Les rappels SMS suivent aussi la langue choisie (enregistrée sur le serveur)
              onTap: () => showLanguageDialog(
                context,
                onChanged: (l) => services.api.setLanguage(l.code).catchError((_) {}),
              ),
            ),
            ActionTile(
              key: const Key('menu_attestation'),
              icon: AppIcons.sealCheck,
              label: t('Attestation de régularité'),
              detail: t('Montrez vos paiements à temps à une IMF ou une coopec.'),
              onTap: () => open(const AttestationScreen()),
            ),
            ActionTile(
              key: const Key('menu_feedback'),
              icon: AppIcons.chatCenteredText,
              label: t('Donner mon avis'),
              onTap: () async {
                // La liste des tontines sert seulement à dire de laquelle on parle
                final groups = await services.api.myGroups().catchError((_) => <Group>[]);
                if (context.mounted) open(FeedbackScreen(groups: groups));
              },
            ),
          ]),
          const SizedBox(height: 14),
          ActionList([
            ActionTile(
              key: const Key('menu_biometric'),
              icon: AppIcons.fingerprint,
              label: t('Ouverture par empreinte'),
              onTap: () => toggleBiometric(context),
            ),
            ActionTile(
              key: const Key('menu_lock'),
              icon: AppIcons.lock,
              label: t('Verrouiller'),
              onTap: services.auth.lock,
            ),
            ActionTile(
              key: const Key('menu_forget'),
              icon: AppIcons.signOut,
              label: t('Se déconnecter de ce téléphone'),
              danger: true,
              onTap: () => _signOut(context),
            ),
          ]),
          const SizedBox(height: 32),
          const PublisherSignature(),
        ],
      ),
    );
  }
}
