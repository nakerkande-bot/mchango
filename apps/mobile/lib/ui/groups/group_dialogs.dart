import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
import '../../api/models.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';

/// Le code à donner aux futurs membres : copier ou partager.
Future<void> showInvitationDialog(BuildContext context, Invitation invitation) => showDialog<void>(
  context: context,
  builder: (context) => AlertDialog(
    title: Text(t("Code d'invitation")),
    content: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          decoration: BoxDecoration(color: Brand.mint, borderRadius: BorderRadius.circular(14)),
          child: SelectableText(
            invitation.code,
            style: const TextStyle(fontSize: 32, letterSpacing: 4, fontWeight: FontWeight.w700, color: Brand.green),
          ),
        ),
        const SizedBox(height: 12),
        Text(
          t('Valable jusqu\'au {date}', {'date': formatDateTime(invitation.expiresAt)}),
          style: TextStyle(color: Brand.muted),
        ),
      ],
    ),
    actions: [
      TextButton(
        onPressed: () async {
          await Clipboard.setData(ClipboardData(text: invitation.code));
          if (context.mounted) showInfo(context, t('Code copié.'));
        },
        child: Text(t('Copier')),
      ),
      FilledButton.icon(
        style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
        icon: const Icon(AppIcons.shareNetwork),
        label: Text(t('Partager')),
        onPressed: () => SharePlus.instance.share(ShareParams(text: invitation.shareText)),
      ),
    ],
  ),
);

/// Dernière confirmation avant de figer l'ordre, le montant et la liste des membres.
Future<bool?> confirmStart(BuildContext context, Group g) => showDialog<bool>(
  context: context,
  builder: (context) => AlertDialog(
    title: Text(t('Démarrer la tontine ?')),
    content: Text(
      t(
        "{n} tours seront créés à partir du {date}. Ensuite, l'ordre, le montant et la liste des membres ne pourront plus changer.",
        {'n': g.members.length, 'date': formatDate(g.startDate)},
      ),
    ),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('Annuler'))),
      FilledButton(
        style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
        onPressed: () => Navigator.pop(context, true),
        child: Text(t('Démarrer')),
      ),
    ],
  ),
);

/// Quitter avant le démarrage, après confirmation ; l'écran se ferme.
Future<void> leaveGroup(BuildContext context, Group g) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(t('Quitter « {name} » ?', {'name': g.name})),
      content: Text(t('Vous ne pourrez pas revenir dans cette tontine.')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('Annuler'))),
        FilledButton(
          key: const Key('confirm_leave'),
          style: FilledButton.styleFrom(minimumSize: const Size(0, 44), backgroundColor: Brand.danger),
          onPressed: () => Navigator.pop(context, true),
          child: Text(t('Quitter')),
        ),
      ],
    ),
  );
  if (ok != true || !context.mounted) return;
  try {
    await Services.of(context).api.leaveGroup(g.id);
    if (context.mounted) Navigator.pop(context);
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
}

/// Supprimer sa tontine avant tout paiement, après confirmation ; l'écran se ferme.
Future<void> deleteGroup(BuildContext context, Group g) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(t('Supprimer « {name} » ?', {'name': g.name})),
      content: Text(
        t('Elle disparaîtra pour tous les membres, et ils seront prévenus par SMS. On ne peut pas revenir en arrière.'),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('Annuler'))),
        FilledButton(
          key: const Key('confirm_delete'),
          style: FilledButton.styleFrom(minimumSize: const Size(0, 44), backgroundColor: Brand.danger),
          onPressed: () => Navigator.pop(context, true),
          child: Text(t('Supprimer')),
        ),
      ],
    ),
  );
  if (ok != true || !context.mounted) return;
  try {
    await Services.of(context).api.deleteGroup(g.id);
    if (context.mounted) Navigator.pop(context);
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
}

/// Crée une invitation, puis montre le code à partager.
Future<void> inviteMembers(BuildContext context, Group g) async {
  try {
    final invitation = await Services.of(context).api.createInvitation(g.id);
    if (context.mounted) await showInvitationDialog(context, invitation);
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
}
