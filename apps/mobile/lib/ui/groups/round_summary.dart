import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';

/// Résumé du tour à envoyer dans le groupe : seulement ce qui est payé et les totaux.
/// Seul le bénéficiaire est nommé ; jamais un membre en retard, ni le nombre de retards.
String roundSummaryText(Group g, CycleSummary c) => [
  t('Tontine {name}', {'name': g.name}),
  t('Tour {n} : {name}', {'n': c.cycleNumber, 'name': c.beneficiaryName}),
  '${t('Date du tour')} : ${formatDate(c.dueDate)}',
  t('Payé : {done} sur {total}', {'done': c.confirmedCount, 'total': c.expectedCount}),
  t('Total confirmé : {amount}', {'amount': formatAmount(c.confirmedCount * g.contributionAmountMinor, g.currency)}),
].join('\n');

/// « Le point » : la vue privée du président sur le tour en cours, et le résumé à partager.
Future<void> showRoundSummary(BuildContext context, Group g, CycleSummary cycle) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  showDragHandle: true,
  builder: (_) => SafeArea(
    child: ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.8),
      child: _RoundSummary(group: g, cycle: cycle),
    ),
  ),
);

class _RoundSummary extends StatefulWidget {
  const _RoundSummary({required this.group, required this.cycle});

  final Group group;
  final CycleSummary cycle;

  @override
  State<_RoundSummary> createState() => _RoundSummaryState();
}

class _RoundSummaryState extends State<_RoundSummary> {
  late final Future<CycleDetail> _detail = Services.of(context).api.cycle(widget.group.id, widget.cycle.cycleNumber);

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final summary = roundSummaryText(widget.group, widget.cycle);
    return ListView(
      shrinkWrap: true,
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      children: [
        Text(t('Pour vous seulement'), style: text.titleMedium),
        const SizedBox(height: 8),
        FutureBuilder<CycleDetail>(
          future: _detail,
          builder: (context, snapshot) {
            if (snapshot.hasError) return Text(errorMessage(snapshot.error!), style: const TextStyle(color: Brand.danger));
            final detail = snapshot.data;
            if (detail == null) return const Center(child: CircularProgressIndicator());
            return Column(
              children: [
                // Ce qui demande une action d'abord
                for (final status in const ['disputed', 'late', 'declared', 'expected', 'confirmed'])
                  if (detail.payers.where((p) => p.status == status).toList() case final rows when rows.isNotEmpty)
                    ListTile(
                      key: Key('summary_$status'),
                      contentPadding: EdgeInsets.zero,
                      leading: CircleAvatar(
                        radius: 24,
                        backgroundColor: contributionStatusStyles[status]!.background,
                        child: Icon(contributionStatusStyles[status]!.icon, color: contributionStatusStyles[status]!.color),
                      ),
                      title: Text(
                        '${contributionStatusStyles[status]!.label} : ${rows.length}',
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                      subtitle: Text(rows.map((p) => p.fullName).join(', ')),
                    ),
              ],
            );
          },
        ),
        const Divider(height: 28),
        Text(t('Pour le groupe'), style: text.titleMedium),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: Brand.mint, borderRadius: BorderRadius.circular(14)),
          child: Text(summary, key: const Key('summary_public')),
        ),
        const SizedBox(height: 6),
        Text(t('Aucun nom de membre en retard n\'est partagé.'), style: TextStyle(color: Brand.muted)),
        const SizedBox(height: 14),
        FilledButton.icon(
          key: const Key('share_summary'),
          icon: const Icon(AppIcons.shareNetwork),
          label: Text(t('Partager')),
          onPressed: () => SharePlus.instance.share(ShareParams(text: summary)),
        ),
      ],
    );
  }
}
