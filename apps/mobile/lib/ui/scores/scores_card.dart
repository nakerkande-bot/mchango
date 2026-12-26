import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../network/network_screen.dart';
import '../theme.dart';
import 'score_widgets.dart';

/// Score de la tontine et de chaque participant (spec/scores.md).
class ScoresCard extends StatefulWidget {
  const ScoresCard({super.key, required this.group});

  final Group group;

  @override
  State<ScoresCard> createState() => _ScoresCardState();
}

class _ScoresCardState extends State<ScoresCard> {
  Future<GroupScores>? _scores;

  Future<GroupScores> _load() => Services.of(context).api.scores(widget.group.id);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _scores ??= _load();
  }

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('scores'),
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(t('Scores'), style: Theme.of(context).textTheme.titleLarge),
      const SizedBox(height: 10),
      FutureBuilder<GroupScores>(
        future: _scores,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return TextButton(
              onPressed: () => setState(() {
                _scores = _load();
              }),
              child: Text(t('Réessayer')),
            );
          }
          final scores = snapshot.data;
          return scores == null ? const SizedBox(height: 24) : _content(scores);
        },
      ),
      const SizedBox(height: 8),
      OutlinedButton.icon(
        key: const Key('open_network'),
        icon: const Icon(AppIcons.graph),
        label: Text(t('Tontines connectées')),
        onPressed: () =>
            Navigator.push(context, MaterialPageRoute<void>(builder: (_) => NetworkScreen(group: widget.group))),
      ),
    ],
  );

  Widget _content(GroupScores scores) {
    final muted = TextStyle(color: Brand.muted);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TontineScoreHero(scores.tontine),
        for (final m in widget.group.members)
          if (scores.members[m.membershipId] case final score?) MemberScoreCard(member: m, score: score),
        if (scores.privateScores)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(t('Seul le président voit le score des autres membres.'), style: muted),
          ),
        const SizedBox(height: 18),
        Text(t('Vos cotisations'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
        const SizedBox(height: 10),
        MyContributionCounts(scores),
        ExpansionTile(
          key: const Key('score_rule'),
          tilePadding: EdgeInsets.zero,
          childrenPadding: const EdgeInsets.only(bottom: 12),
          shape: const Border(),
          trailing: const Icon(AppIcons.caretUpDown, size: 20),
          title: Text(t('Comment le score est calculé'), style: const TextStyle(fontWeight: FontWeight.w600)),
          children: [
            Text(
              t(
                'De 0 à 100 : 100 points pour une cotisation à temps, 50 en retard, 0 si elle est manquée ou rejetée. Moins de 3 cotisations : « Nouveau ».',
              ),
              style: muted,
            ),
          ],
        ),
        Text(t("Ce score aide le groupe. Ce n'est ni un score de crédit ni une garantie de Mchango."), style: muted),
      ],
    );
  }
}
