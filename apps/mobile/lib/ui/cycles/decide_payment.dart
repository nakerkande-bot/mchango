import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../common.dart';
import 'payment_checks.dart';

/// Répond à un paiement (« J'ai reçu », « Je valide », « J'ai vu », « Il y a un problème »), avec les
/// vérifications à faire avant. Le même chemin depuis le tour et depuis « À vérifier ».
/// Renvoie false si la personne renonce. `report` : le payeur signale que le président ne répond pas.
Future<bool> decidePayment(BuildContext context, Contribution c, String decision) async {
  String? note;
  bool? riskAcknowledged;
  String? receivedTxReference;
  if (decision == 'dispute' || decision == 'report') {
    note = await askReason(context);
    if (note == null || !context.mounted) return false;
  }
  if (decision == 'report') {
    await Services.of(context).api.reportPayment(c.id, note!);
    if (context.mounted) showInfo(context, t('Contestation enregistrée. Le groupe la voit.'));
    return true;
  }
  // Score orange ou rouge : vérification avant « J'ai reçu » (le serveur l'exige aussi)
  final level = c.risk?.level;
  if (decision == 'confirm' && (level == 'orange' || level == 'red')) {
    final check = await riskCheck(context, c);
    if (check == null) return false;
    riskAcknowledged = true;
    receivedTxReference = check.receivedTxReference;
  }
  if (!context.mounted) return false;
  final result = await Services.of(context).api.decide(
    c.id,
    decision,
    note: note,
    riskAcknowledged: riskAcknowledged,
    receivedTxReference: receivedTxReference,
  );
  if (!context.mounted) return true;
  showInfo(context, switch (result.status) {
    'confirmed' =>
      result.cycleStatus == 'completed'
          ? t('Cotisation confirmée. Tous ont payé : le tour est terminé.')
          : t('Cotisation confirmée.'),
    'disputed' => t('Contestation enregistrée. Le groupe la voit.'),
    _ => t('Réponse enregistrée. En attente des autres confirmations.'),
  });
  return true;
}
