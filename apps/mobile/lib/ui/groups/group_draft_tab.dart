import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../action_tile.dart';
import '../app_icons.dart';
import '../bottom_action.dart';
import '../common.dart';
import '../theme.dart';
import 'edit_group_screen.dart';
import 'group_dialogs.dart';
import 'group_widgets.dart';
import 'terms_section.dart';
import 'turn_order_screen.dart';

/// Onglet « Préparation » d'une tontine pas encore démarrée : ce qui manque, et de quoi le faire.
class GroupDraftTab extends StatelessWidget {
  const GroupDraftTab({super.key, required this.group, required this.onOpen, required this.onChanged});

  final Group group;
  final Future<void> Function(Widget screen) onOpen;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final g = group;
    return Column(
      children: [
        Expanded(
          child: RefreshIndicator(
            onRefresh: () async => onChanged(),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              children: [
                StartChecklist(group: g),
                if (g.isPresident) ...[
                  const SizedBox(height: 8),
                  ActionList([
                    ActionTile(
                      key: const Key('invite_members'),
                      icon: AppIcons.shareNetwork,
                      label: t('Inviter des membres'),
                      onTap: () => inviteMembers(context, g),
                    ),
                    ActionTile(
                      key: const Key('turn_order'),
                      icon: AppIcons.listNumbers,
                      label: t('Ordre des tours'),
                      onTap: g.members.length < 2 ? null : () => onOpen(TurnOrderScreen(group: g)),
                    ),
                    ActionTile(
                      key: const Key('edit_group'),
                      icon: AppIcons.pencilSimple,
                      label: t('Modifier la tontine'),
                      onTap: () async {
                        final edited = await Navigator.push<bool>(
                          context,
                          MaterialPageRoute(builder: (_) => EditGroupScreen(group: g)),
                        );
                        if (edited == true) onChanged();
                      },
                    ),
                    if (g.canDelete)
                      ActionTile(
                        key: const Key('delete_draft'),
                        icon: AppIcons.trash,
                        label: t('Supprimer la tontine'),
                        danger: true,
                        onTap: () => deleteGroup(context, g),
                      ),
                  ]),
                ],
                const SizedBox(height: 16),
                TermsSection(group: g, onSigned: () async => onChanged()),
                if (!g.isPresident) ...[
                  const SizedBox(height: 16),
                  Text(
                    t('En attente du démarrage par le président.'),
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Brand.muted),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    key: const Key('leave_group'),
                    style: TextButton.styleFrom(foregroundColor: Brand.danger),
                    onPressed: () => leaveGroup(context, g),
                    child: Text(t('Je ne participe pas')),
                  ),
                ],
              ],
            ),
          ),
        ),
        if (g.isPresident) _start(context, g),
      ],
    );
  }

  Widget _start(BuildContext context, Group g) {
    final terms = g.terms;
    final ready = g.hasCompleteOrder && !g.numberMissing && (terms?.allSigned ?? false);
    return BottomAction(
      // Bouton grisé : on dit toujours pourquoi
      note: g.numberMissing
          ? Text(t('Pour démarrer : donnez votre numéro Mobile Money dans « Modifier la tontine ».'))
          : !g.hasCompleteOrder
          ? Text(t("Pour démarrer : au moins 2 membres et l'ordre des tours fixé."))
          : terms != null && !terms.allSigned
          ? Text(
              t('En attente des signatures : {names}', {'names': terms.missing.join(', ')}),
              key: const Key('missing_signatures'),
            )
          : null,
      child: BusyButton(
        label: t('Démarrer la tontine'),
        icon: AppIcons.playFill,
        onPressed: ready
            ? () async {
                if (await confirmStart(context, g) != true || !context.mounted) return;
                await Services.of(context).api.start(g.id);
                onChanged();
              }
            : null,
      ),
    );
  }
}
