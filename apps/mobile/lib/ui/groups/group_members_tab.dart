import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../common.dart';
import '../scores/score_widgets.dart';
import '../theme.dart';
import 'group_dialogs.dart';

/// Onglet « Membres » : chaque personne une seule fois, avec son tour, son rôle et son score
/// (spec/scores.md), sous le score de la tontine.
class GroupMembersTab extends StatefulWidget {
  const GroupMembersTab({super.key, required this.group, required this.refresh});

  final Group group;
  final Listenable refresh;

  @override
  State<GroupMembersTab> createState() => _GroupMembersTabState();
}

class _GroupMembersTabState extends State<GroupMembersTab> with Refreshed {
  Future<GroupScores>? _scores;

  @override
  Listenable? get refresh => widget.refresh;

  Future<GroupScores> _load() => Services.of(context).api.scores(widget.group.id);

  @override
  Future<void> reload() async {
    final next = _load();
    setState(() {
      _scores = next;
    });
    await next.then<void>((_) {}, onError: (_) {});
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _scores ??= _load();
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<GroupScores>(
    future: _scores,
    builder: (context, snapshot) => RefreshIndicator(
      onRefresh: reload,
      child: ListView(
        key: const Key('scores'),
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
        children: _content(context, snapshot.data, failed: snapshot.hasError),
      ),
    ),
  );

  List<Widget> _content(BuildContext context, GroupScores? scores, {required bool failed}) {
    final g = widget.group;
    final muted = TextStyle(color: Brand.muted);
    return [
      // En préparation, un score « Nouveau » n'apprend rien
      if (scores != null && (!g.isDraft || scores.tontine.value != null)) TontineScoreHero(scores.tontine),
      if (failed)
        Row(
          children: [
            Expanded(child: Text(t('Scores pas chargés.'), style: muted)),
            TextButton(onPressed: reload, child: Text(t('Réessayer'))),
          ],
        ),
      const SizedBox(height: 14),
      Row(
        children: [
          Expanded(
            child: Text(
              g.isDraft
                  ? t('Membres ({n}/{max})', {'n': g.members.length, 'max': g.maxMembers})
                  : t('Membres : {n}', {'n': g.members.length}),
              style: Theme.of(context).textTheme.titleLarge,
            ),
          ),
          if (g.isDraft && g.isPresident)
            TextButton.icon(
              key: const Key('invite'),
              icon: const Icon(AppIcons.plus, size: 18),
              label: Text(t('Inviter')),
              onPressed: () => inviteMembers(context, g),
            ),
        ],
      ),
      for (final m in g.members)
        MemberScoreCard(member: m, score: scores?.members[m.membershipId], showPhone: g.isDraft),
      if (scores != null) ...[
        if (scores.privateScores)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(t('Seul le président voit le score des autres membres.'), style: muted),
          ),
        if (!g.isDraft) ...[
          const SizedBox(height: 20),
          Text(t('Vos cotisations'), style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 10),
          MyContributionCounts(scores),
        ],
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
    ];
  }
}
