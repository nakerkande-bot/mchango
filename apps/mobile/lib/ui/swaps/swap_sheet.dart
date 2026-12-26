import 'package:material_ui/material_ui.dart';
import '../../api/models.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../common.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';

/// Choisir avec qui échanger son tour : un membre dont le tour n'est pas passé et sans paiement déclaré.
/// Rend true si une demande est partie (même refusée par le serveur) : l'écran se recharge.
Future<bool> requestSwap(BuildContext context, Group g, Board board) async {
  final candidates = [
    for (final c in board.cycles)
      if (c.beneficiaryMembershipId != board.myMembershipId &&
          (c.status == 'open' || c.status == 'upcoming') &&
          c.declaredCount == 0)
        c,
  ];
  final reason = TextEditingController();
  final compensation = TextEditingController();
  var kind = 'none';
  String? noteError;
  final chosen = await showModalBottomSheet<CycleSummary>(
    context: context,
    isScrollControlled: true,
    builder: (context) => StatefulBuilder(
      builder: (context, setSheet) => SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(t('Échanger mon tour avec…'), style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 4),
            Text(
              t("L'autre membre doit accepter. Les dates ne changent pas : chacun reçoit à la date de l'autre."),
              style: TextStyle(color: Brand.muted),
            ),
            const SizedBox(height: 8),
            TextField(
              key: const Key('swap_reason'),
              controller: reason,
              maxLength: 200,
              decoration: InputDecoration(
                labelText: t('Pourquoi ? (facultatif)'),
                hintText: t('Ex. : minerval, deuil, loyer'),
              ),
            ),
            Text(t('Que donnez-vous en échange ?'), style: const TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              children: [
                for (final MapEntry(key: code, value: label) in compensationLabels.entries)
                  ChoiceChip(
                    key: Key('compensation_$code'),
                    label: Text(label),
                    selected: kind == code,
                    onSelected: (_) => setSheet(() {
                      kind = code;
                      noteError = null;
                    }),
                  ),
              ],
            ),
            if (kind != 'none') ...[
              const SizedBox(height: 8),
              TextField(
                key: const Key('compensation_note'),
                controller: compensation,
                maxLength: 200,
                decoration: InputDecoration(labelText: t('Dites quoi exactement'), errorText: noteError),
              ),
              Text(
                t('Mchango le note seulement : vous vous arrangez entre vous.'),
                style: TextStyle(color: Brand.muted),
              ),
            ],
            const SizedBox(height: 12),
            Text(t('Choisissez le membre'), style: const TextStyle(fontWeight: FontWeight.w700)),
            if (candidates.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 16),
                child: Text(t('Aucun tour ne peut être échangé pour le moment.'), textAlign: TextAlign.center),
              ),
            for (final c in candidates)
              ListTile(
                key: Key('swap_with_${c.cycleNumber}'),
                leading: CircleAvatar(child: Text('${c.cycleNumber}')),
                title: Text(c.beneficiaryName),
                subtitle: Text(t('Tour {n} · {date}', {'n': c.cycleNumber, 'date': formatDate(c.dueDate)})),
                onTap: () {
                  if (kind != 'none' && compensation.text.trim().isEmpty) {
                    setSheet(() => noteError = t('Écrivez ce que vous donnez.'));
                  } else {
                    Navigator.pop(context, c);
                  }
                },
              ),
          ],
        ),
      ),
    ),
  );
  // Pas de dispose() ici : la feuille est encore en animation de fermeture et utilise le champ ;
  // le contrôleur, sans écouteur, est libéré avec elle.
  final text = reason.text.trim();
  if (chosen == null || !context.mounted) return false;
  try {
    await Services.of(context).api.requestSwap(
      g.id,
      chosen.beneficiaryMembershipId,
      reason: text.isEmpty ? null : text,
      compensationKind: kind,
      compensationNote: kind == 'none' ? null : compensation.text.trim(),
    );
    if (context.mounted) showInfo(context, t('Demande envoyée à {name}.', {'name': chosen.beneficiaryName}));
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
  return true;
}
