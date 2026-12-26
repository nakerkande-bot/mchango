import 'package:material_ui/material_ui.dart';
import '../../api/models.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';

/// Nom et statut, puis les chiffres clés dans un bloc.
class GroupHeader extends StatelessWidget {
  const GroupHeader({super.key, required this.group});

  final Group group;

  @override
  Widget build(BuildContext context) {
    final g = group;
    final (color, bg) = switch (g.status) {
      'active' => (Brand.green, Brand.mint),
      'closed' => (Brand.muted, Brand.neutral),
      'suspended' => (Brand.danger, Brand.dangerBg),
      _ => (Brand.goldDark, Brand.goldLight),
    };
    final soft = Brand.muted;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(g.name, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700, height: 1.15)),
          if (g.presidentFeeBps > 0)
            Text(
              '${t('Part du président')} · ${g.presidentFeeBps ~/ 100} %',
              key: const Key('group_president_fee'),
              style: TextStyle(color: soft),
            ),
          if (g.payday != null)
            Text(
              '${t('Jour de paie')} · ${paydayLabel(g.payday!, g.paydayShift)}',
              key: const Key('group_payday'),
              style: TextStyle(color: soft),
            ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              StatusPill(groupStatusLabels[g.status] ?? g.status, color: color, background: bg),
              StatusPill(t("Membres : {n}", {'n': g.members.length}), color: Brand.ink, icon: AppIcons.users),
              if (g.isPresident)
                StatusPill(
                  t('Président(e)'),
                  color: Brand.goldDark,
                  background: Brand.goldLight,
                  icon: AppIcons.starFill,
                ),
            ],
          ),
          const SizedBox(height: 14),
          StatPanel([
            (frequencyLabels[g.frequency] ?? g.frequency, formatAmount(g.contributionAmountMinor, g.currency)),
            (t('Premier tour'), formatDate(g.startDate)),
          ]),
        ],
      ),
    );
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Text(text, style: Theme.of(context).textTheme.titleMedium),
  );
}

/// Ce qui reste à faire avant de pouvoir démarrer, coché au fur et à mesure.
class StartChecklist extends StatelessWidget {
  const StartChecklist({super.key, required this.group});

  final Group group;

  @override
  Widget build(BuildContext context) {
    final g = group;
    final terms = g.terms;
    final items = [
      (g.members.length >= 2, t('Au moins 2 membres')),
      (g.hasCompleteOrder, t('Ordre des tours fixé')),
      (terms?.allSigned ?? false, t('Règlement signé par tous')),
    ];
    return Card(
      key: const Key('start_checklist'),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(4, 12, 4, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Text(t('Avant de démarrer'), style: Theme.of(context).textTheme.titleMedium),
            ),
            for (final (done, label) in items)
              ListTile(
                leading: Icon(
                  done ? AppIcons.checkCircleFill : AppIcons.circle,
                  color: done ? Brand.success : Brand.muted,
                ),
                title: Text(
                  label,
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: done ? Brand.ink : Brand.muted),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Comment l'ordre a été fixé : la transparence passe aussi par là.
class TurnOrderInfo extends StatelessWidget {
  const TurnOrderInfo({super.key, required this.group});

  final Group group;

  @override
  Widget build(BuildContext context) {
    final seed = group.drawSeed;
    final text = switch (group.turnOrderMode) {
      'draw' => t("Ordre tiré au sort : personne ne l'a choisi.", {'seed': seed!.substring(0, 16)}),
      'chosen' when seed != null => t('Ordre choisi par le président (un tirage au sort avait eu lieu avant).'),
      'chosen' => t('Ordre choisi par le président.'),
      _ => t('Ordre des tours pas encore fixé.'),
    };
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Text(text, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: Brand.muted)),
    );
  }
}

/// Entrée « Achats groupés » de l'écran du groupe : les achats proposés aux membres, et les offres
/// près de chez moi (d'où l'on peut en proposer une au groupe).
class GroupPurchasesCard extends StatelessWidget {
  const GroupPurchasesCard({super.key, required this.onProposals, required this.onOffers});

  final VoidCallback onProposals;
  final VoidCallback onOffers;

  @override
  Widget build(BuildContext context) => Container(
    key: const Key('group_purchases'),
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(color: Brand.goldLight, borderRadius: BorderRadius.circular(18)),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            const RoundIcon(DuoIcons.basket, color: Brand.goldDark, background: Colors.white),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(t('Achats groupés'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                  Text(
                    t('Avec ton groupe, achète moins cher.'),
                    style: TextStyle(color: Brand.ink.withValues(alpha: 0.7)),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        FilledButton.icon(
          key: const Key('group_proposals'),
          style: Brand.goldButton,
          onPressed: onProposals,
          icon: const Icon(AppIcons.usersThree),
          label: Text(t('Achats du groupe')),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          key: const Key('group_offers'),
          style: OutlinedButton.styleFrom(
            foregroundColor: Brand.goldDark,
            side: const BorderSide(color: Brand.goldDark, width: 1.5),
          ),
          onPressed: onOffers,
          icon: const Icon(AppIcons.tag),
          label: Text(t('Toutes les offres')),
        ),
      ],
    ),
  );
}
