import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../common.dart';

/// Propose à une tontine connectée une offre déjà proposée à la mienne.
Future<void> proposeOffer(BuildContext context, Group group, OtherTontine other) async {
  final services = Services.of(context);
  final proposals = await services.purchases.groupProposals(group.id);
  final open = [
    for (final p in proposals)
      if (p.status == 'open') p,
  ];
  if (!context.mounted) return;
  final offerId = await _choose(
    context,
    title: t('Proposer un achat'),
    help: t("Proposez d'abord une offre à votre tontine, puis choisissez-la ici."),
    options: {for (final p in open) p.offerId: p.title},
  );
  if (offerId == null) return;
  await services.network.proposeOffer(other.id, offerId);
  if (context.mounted) showInfo(context, t('Proposé à {name}.', {'name': other.name}));
}

/// Recommande un membre ; vrai si c'est fait.
Future<bool> recommendMember(BuildContext context, Group group, OtherTontine other) async {
  final services = Services.of(context);
  final membershipId = await _choose(
    context,
    title: t('Recommander un membre'),
    help: t("Choisissez le membre. Il devra d'abord dire oui : son nom n'est pas montré avant."),
    options: {
      for (final m in group.members)
        if (m.role != 'president') m.membershipId: m.fullName,
    },
  );
  if (membershipId == null) return false;
  await services.network.recommend(other.id, membershipId);
  return true;
}

Future<bool?> confirmEnd(BuildContext context, OtherTontine other) => showDialog<bool>(
  context: context,
  builder: (context) => AlertDialog(
    title: Text(t('Mettre fin à la connexion avec « {name} » ?', {'name': other.name})),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('Annuler'))),
      FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(t('Mettre fin'))),
    ],
  ),
);

Future<String?> _choose(
  BuildContext context, {
  required String title,
  required String help,
  required Map<String, String> options,
}) => showModalBottomSheet<String>(
  context: context,
  isScrollControlled: true,
  showDragHandle: true,
  builder: (context) => SafeArea(
    child: ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.8),
      child: ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        children: [
          Text(title, style: Theme.of(context).textTheme.titleLarge),
          Text(help),
          for (final o in options.entries)
            ListTile(
              title: Text(o.value),
              trailing: const Icon(AppIcons.caretRight),
              onTap: () => Navigator.pop(context, o.key),
            ),
        ],
      ),
    ),
  ),
);
