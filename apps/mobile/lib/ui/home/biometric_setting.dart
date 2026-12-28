import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../common.dart';

/// Active ou coupe l'ouverture par empreinte. Le PIN reste toujours valable.
Future<void> toggleBiometric(BuildContext context) async {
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
