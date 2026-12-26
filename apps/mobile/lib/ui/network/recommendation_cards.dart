import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../common.dart';
import '../theme.dart';

/// Accueil : les tontines auxquelles un président me recommande. Je décide pour moi-même.
class RecommendationCards extends StatefulWidget {
  const RecommendationCards({super.key, required this.onJoined});

  /// J'ai rejoint une tontine : la liste de l'accueil a changé.
  final VoidCallback onJoined;

  @override
  State<RecommendationCards> createState() => _RecommendationCardsState();
}

class _RecommendationCardsState extends State<RecommendationCards> {
  Future<List<MyRecommendation>>? _items;

  // Une liste qui échoue n'empêche pas d'afficher l'accueil
  Future<List<MyRecommendation>> _load() =>
      Services.of(context).network.myRecommendations().catchError((_) => <MyRecommendation>[]);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _items ??= _load();
  }

  Future<void> _decide(MyRecommendation r, String decision) async {
    await Services.of(context).network.decideRecommendation(r.id, decision);
    if (!mounted) return;
    if (decision == 'join') return widget.onJoined();
    setState(() {
        _items = _load();
      });
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<MyRecommendation>>(
    future: _items,
    builder: (context, snapshot) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [for (final r in snapshot.data ?? const <MyRecommendation>[]) _card(r)],
    ),
  );

  Widget _card(MyRecommendation r) => Card(
    key: Key('recommendation_${r.id}'),
    color: Brand.goldLight,
    margin: const EdgeInsets.only(bottom: 12),
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 8,
        children: [
          Text(
            t('{name} vous recommande à la tontine « {tontine} »', {'name': r.recommendedBy, 'tontine': r.tontine}),
            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
          ),
          Text(
            [
              formatAmount(r.contributionAmountMinor, r.currency),
              frequencyLabels[r.frequency] ?? r.frequency,
              t('Membres ({n}/{max})', {'n': r.memberCount, 'max': r.maxMembers}),
            ].join(' · '),
          ),
          Text(t('Premier tour : {date}', {'date': formatDate(r.startDate)})),
          if (r.presidentFeeBps > 0)
            Text(t('Part du président : {percent} % de la mise', {'percent': r.presidentFeeBps / 100})),
          Text(switch (r.status) {
            'proposed' => t('Si vous dites oui, le président {name} verra votre nom et votre score.', {
              'name': r.presidentName,
            }),
            'agreed' => t('Votre nom est transmis. Le président {name} doit encore accepter.', {
              'name': r.presidentName,
            }),
            _ => t('Le président {name} vous accepte. En rejoignant, vous acceptez les règles ci-dessus.', {
              'name': r.presidentName,
            }),
          }),
          if (r.status == 'proposed')
            BusyButton(label: t('Oui, montrez mon nom'), onPressed: () => _decide(r, 'agree')),
          if (r.status == 'approved')
            BusyButton(label: t('Rejoindre la tontine'), onPressed: () => _decide(r, 'join')),
          BusyButton(label: t('Non merci'), outlined: true, onPressed: () => _decide(r, 'decline')),
        ],
      ),
    ),
  );
}
