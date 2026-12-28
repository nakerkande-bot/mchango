import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../common.dart';
import '../groups/create_group_screen.dart';
import '../groups/group_screen.dart';
import '../groups/join_group_screen.dart';
import 'home_groups.dart';
import 'home_widgets.dart';

/// Page « Tontines » : toutes mes tontines, triées, et de quoi en rejoindre ou en créer une.
class MyGroupsScreen extends StatefulWidget {
  const MyGroupsScreen({super.key, this.refresh});

  final Listenable? refresh;

  @override
  State<MyGroupsScreen> createState() => _MyGroupsScreenState();
}

class _MyGroupsScreenState extends State<MyGroupsScreen> {
  /// Statut choisi (null : toutes).
  String? _filter;

  /// Un filtre dont le statut n'existe plus (tontine démarrée depuis) ne cache rien.
  bool _shown(Group g, List<Group> all) =>
      _filter == null || g.status == _filter || !showsStatusFilter(all) || !statusesOf(all).contains(_filter);

  void _open(Widget screen) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    final api = Services.of(context).api;
    return Scaffold(
      appBar: AppBar(title: Text(t('Mes tontines'))),
      body: Loader<(List<Group>, Carnet?)>(
        refresh: widget.refresh,
        load: () async => (
          await api.myGroups(),
          await api.carnet().then<Carnet?>((c) => c).catchError((_) => null),
        ),
        builder: (context, data, reload) {
          final (groups, carnet) = data;
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
              children: [
                if (groups.isEmpty) const NoGroupYet(),
                if (showsStatusFilter(groups))
                  GroupStatusFilter(
                    statuses: statusesOf(groups),
                    selected: _filter,
                    onSelected: (s) => setState(() => _filter = s),
                  ),
                for (final g in byUrgency(groups).where((g) => _shown(g, groups)))
                  GroupCard(
                    group: g,
                    mine: carnet?.groups.where((c) => c.groupId == g.id).firstOrNull,
                    onTap: () => _open(GroupScreen(groupId: g.id)),
                  ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        icon: const Icon(AppIcons.userPlus),
                        label: Text(t('Rejoindre')),
                        onPressed: () => _open(const JoinGroupScreen()),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: FilledButton.icon(
                        icon: const Icon(AppIcons.plus),
                        label: Text(t('Créer')),
                        onPressed: () => _open(const CreateGroupScreen()),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
