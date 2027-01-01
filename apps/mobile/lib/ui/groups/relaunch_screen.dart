import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';

/// Relancer une tontine terminée : qui continue, à partir de quand (spec/relance.md).
/// Se ferme en renvoyant l'identifiant de la nouvelle tontine.
class RelaunchScreen extends StatefulWidget {
  const RelaunchScreen({super.key, required this.group});

  final Group group;

  @override
  State<RelaunchScreen> createState() => _RelaunchScreenState();
}

class _RelaunchScreenState extends State<RelaunchScreen> {
  late final Set<String> _kept = {for (final m in widget.group.members) m.membershipId};
  // Une semaine : le temps que chacun relise et signe
  DateTime _startDate = DateUtils.dateOnly(DateTime.now()).add(const Duration(days: 7));

  String get _isoDate => _startDate.toIso8601String().substring(0, 10);

  Future<void> _pickDate() async {
    final today = DateUtils.dateOnly(DateTime.now());
    final picked = await showDatePicker(
      context: context,
      initialDate: _startDate,
      firstDate: today,
      lastDate: today.add(const Duration(days: 365)),
    );
    if (picked != null) setState(() => _startDate = picked);
  }

  Future<void> _relaunch() async {
    final id = await Services.of(context).api.relaunch(
      widget.group.id,
      startDate: _isoDate,
      membershipIds: [
        for (final m in widget.group.members)
          if (_kept.contains(m.membershipId)) m.membershipId,
      ],
    );
    if (mounted) Navigator.pop(context, id);
  }

  @override
  Widget build(BuildContext context) {
    final g = widget.group;
    return Scaffold(
      appBar: AppBar(title: Text(t('Relancer la tontine'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  InfoRow(t('Cotisation par tour'), formatAmount(g.contributionAmountMinor, g.currency)),
                  InfoRow(t('Fréquence'), frequencyLabels[g.frequency] ?? g.frequency),
                ],
              ),
            ),
          ),
          const SizedBox(height: 8),
          Card(
            child: ListTile(
              key: const Key('relaunch_date'),
              leading: const Icon(AppIcons.calendarBlank, color: Brand.green),
              title: Text(t('Premier tour')),
              subtitle: Text(formatDate(_isoDate)),
              trailing: const Icon(AppIcons.calendarPlus),
              onTap: _pickDate,
            ),
          ),
          const SizedBox(height: 16),
          Text(t('Qui continue ?'), style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          Card(
            child: Column(
              children: [
                for (final m in g.members)
                  CheckboxListTile(
                    key: Key('keep_${m.membershipId}'),
                    value: _kept.contains(m.membershipId),
                    title: Text(m.fullName),
                    // Le président relance : il continue forcément
                    onChanged: m.role == 'president'
                        ? null
                        : (v) => setState(
                            () => v == true ? _kept.add(m.membershipId) : _kept.remove(m.membershipId),
                          ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Text(
            t("Les règles et l'ordre des tours sont repris. Vous pourrez les modifier. Chacun devra signer de nouveau."),
            style: TextStyle(color: Brand.muted),
          ),
          if (g.presidentCollects) ...[
            const SizedBox(height: 8),
            Text(t('Vous devrez redonner votre numéro Mobile Money avant les signatures.')),
          ],
          const SizedBox(height: 16),
          BusyButton(
            key: const Key('confirm_relaunch'),
            label: t('Relancer la tontine'),
            icon: AppIcons.arrowCounterClockwise,
            onPressed: _kept.length < 2 ? null : _relaunch,
          ),
        ],
      ),
    );
  }
}
