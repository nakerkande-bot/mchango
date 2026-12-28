import 'package:material_ui/material_ui.dart';

import 'app_icons.dart';
import 'theme.dart';

/// Plusieurs actions secondaires dans une seule carte, au lieu d'une pile de gros boutons.
class ActionList extends StatelessWidget {
  const ActionList(this.tiles, {super.key});

  final List<Widget> tiles;

  @override
  Widget build(BuildContext context) => tiles.isEmpty
      ? const SizedBox.shrink()
      : Card(
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              for (final (i, tile) in tiles.indexed) ...[
                if (i > 0) Divider(height: 1, indent: 66, color: Brand.outline),
                tile,
              ],
            ],
          ),
        );
}

/// Une action : son icône, ce qu'elle fait, un chevron.
class ActionTile extends StatelessWidget {
  const ActionTile({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
    this.detail,
    this.danger = false,
  });

  final IconData icon;
  final String label;
  final String? detail;

  /// null : action impossible pour l'instant ([detail] dit pourquoi).
  final VoidCallback? onTap;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final color = danger ? Brand.danger : Brand.green;
    return ListTile(
      enabled: onTap != null,
      minTileHeight: 60,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14),
      leading: CircleAvatar(
        radius: 19,
        backgroundColor: danger ? Brand.dangerBg : Brand.mint,
        foregroundColor: color,
        child: Icon(icon, size: 20),
      ),
      title: Text(
        label,
        style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: danger ? Brand.danger : null),
      ),
      subtitle: detail == null ? null : Text(detail!, style: TextStyle(fontSize: 14, color: Brand.muted)),
      trailing: danger ? null : Icon(AppIcons.caretRight, size: 18, color: Brand.muted),
      onTap: onTap,
    );
  }
}
