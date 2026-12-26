import 'json.dart';

/// Score de 0 à 100, ou null : pas assez de cotisations pour noter (spec/scores.md).
class Score {
  Score.fromJson(Json j) : value = j['score'] as int?, level = j['level'] as String?;

  final int? value;

  /// excellent, good, fair, low
  final String? level;
}

/// Scores d'une tontine et de ses membres (GET /groups/:id/scores).
class GroupScores {
  GroupScores.fromJson(Json j)
    : tontine = Score.fromJson(j['tontine'] as Json),
      privateScores = j['privateScores'] as bool,
      members = {
        for (final m in (j['members'] as List).cast<Json>()) m['membershipId'] as String: Score.fromJson(m),
      },
      onTime = (j['mine'] as Json)['onTime'] as int,
      late = (j['mine'] as Json)['late'] as int,
      missed = (j['mine'] as Json)['missed'] as int,
      rejected = (j['mine'] as Json)['rejected'] as int;

  final Score tontine;

  /// Travailleurs : le score des collègues n'est vu que du président.
  final bool privateScores;

  /// Par adhésion ; seulement les scores que l'on a le droit de voir.
  final Map<String, Score> members;

  /// Le détail de mes propres cotisations.
  final int onTime;
  final int late;
  final int missed;
  final int rejected;
}
