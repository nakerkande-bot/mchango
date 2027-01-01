import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../app_icons.dart';
import '../profile/person_card.dart';
import '../theme.dart';

/// Aspect d'un niveau : libellé, icône et couleurs. Jamais la couleur seule.
({String label, IconData icon, Color color, Color background}) scoreLook(Score score) => switch (score.level) {
  'excellent' => (
    label: t('Très régulier'),
    icon: AppIcons.sealCheckFill,
    color: Brand.success,
    background: Brand.successBg,
  ),
  'good' => (label: t('Régulier'), icon: AppIcons.checkCircleFill, color: Brand.success, background: Brand.successBg),
  'fair' => (label: t('Assez régulier'), icon: AppIcons.clockFill, color: Brand.goldDark, background: Brand.goldLight),
  'low' => (label: t('À améliorer'), icon: AppIcons.warningFill, color: Brand.danger, background: Brand.dangerBg),
  _ => (label: t('Nouveau'), icon: AppIcons.plantFill, color: Brand.goldDark, background: Brand.goldLight),
};

/// Pastille d'un score ; [withValue] ajoute le nombre quand il n'est pas affiché à côté.
class ScorePill extends StatelessWidget {
  const ScorePill(this.score, {super.key, this.withValue = true});

  final Score score;
  final bool withValue;

  @override
  Widget build(BuildContext context) {
    final look = scoreLook(score);
    return StatusPill(
      withValue && score.value != null ? '${score.value} · ${look.label}' : look.label,
      icon: look.icon,
      color: look.color,
      background: look.background,
    );
  }
}

/// Le score de toute la tontine, en grand.
class TontineScoreHero extends StatelessWidget {
  const TontineScoreHero(this.score, {super.key});

  final Score score;

  @override
  Widget build(BuildContext context) => HeroCard(
    children: [
      Row(
        children: [
          ProgressRing(
            value: score.value,
            color: Brand.gold,
            track: Colors.white.withValues(alpha: 0.2),
            size: 88,
            child: score.value == null
                ? const DuoIconView(DuoIcons.plant, size: 40, color: Colors.white)
                : Text(
                    '${score.value}',
                    style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w700),
                  ),
          ),
          const SizedBox(width: 18),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t('Toute la tontine'), style: const TextStyle(color: Colors.white, fontSize: 15)),
                Text(
                  scoreLook(score).label,
                  style: const TextStyle(color: Colors.white, fontSize: 24, height: 1.2, fontWeight: FontWeight.w700),
                ),
                if (score.value == null) ...[
                  const SizedBox(height: 4),
                  Text(
                    t('Le score apparaît après 3 cotisations.'),
                    style: const TextStyle(color: Colors.white, fontSize: 14),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    ],
  );
}

/// Un participant : sa photo dans l'anneau de son score, son rôle, son tour, son niveau et son nombre.
class MemberScoreCard extends StatelessWidget {
  const MemberScoreCard({super.key, required this.member, required this.score, this.showPhone = false});

  final Member member;

  /// null : pas chargé, ou confidentiel.
  final Score? score;

  /// En préparation : on appelle les membres pour qu'ils signent.
  final bool showPhone;

  @override
  Widget build(BuildContext context) {
    final score = this.score;
    final look = score == null ? null : scoreLook(score);
    final role = [
      if (member.role == 'president') t('Président(e)'),
      if (member.turnOrder != null) t('Tour {n}', {'n': member.turnOrder!}),
    ].join(' · ');
    return PersonCard(
      name: member.fullName,
      photo: member.photo,
      ring: score?.value,
      color: look?.color ?? Brand.green,
      track: look?.background ?? Brand.mint,
      details: [if (role.isNotEmpty) role, if (showPhone) ?member.phone],
      pill: score == null ? null : ScorePill(score, withValue: false),
      trailing: score?.value == null
          ? null
          : Column(
              children: [
                Text(
                  '${score!.value}',
                  style: TextStyle(fontSize: 28, height: 1.1, fontWeight: FontWeight.w700, color: look!.color),
                ),
                Text('/ 100', style: TextStyle(fontSize: 13, color: Brand.muted)),
              ],
            ),
    );
  }
}

/// Le détail de mes propres cotisations, en quatre cases.
class MyContributionCounts extends StatelessWidget {
  const MyContributionCounts(this.scores, {super.key});

  final GroupScores scores;

  @override
  Widget build(BuildContext context) {
    Widget box(Key key, IconData icon, Color color, int count, String label) => Expanded(
      child: Container(
        key: key,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: Brand.panel, borderRadius: BorderRadius.circular(16)),
        child: Row(
          children: [
            // Zéro : gris, rien à signaler
            Icon(icon, size: 26, color: count == 0 ? Brand.ink.withValues(alpha: 0.4) : color),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('$count', style: const TextStyle(fontSize: 20, height: 1.2, fontWeight: FontWeight.w600)),
                  Text(label, style: TextStyle(fontSize: 14, color: Brand.muted)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
    return Column(
      children: [
        Row(
          children: [
            box(const Key('mine_on_time'), AppIcons.checkCircleFill, Brand.success, scores.onTime, t('À temps')),
            const SizedBox(width: 10),
            box(const Key('mine_late'), AppIcons.clockFill, Brand.goldDark, scores.late, t('En retard')),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            box(const Key('mine_missed'), AppIcons.xCircleFill, Brand.danger, scores.missed, t('Manquées')),
            const SizedBox(width: 10),
            box(const Key('mine_rejected'), AppIcons.prohibitFill, Brand.danger, scores.rejected, t('Rejetées')),
          ],
        ),
      ],
    );
  }
}
