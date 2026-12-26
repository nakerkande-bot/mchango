import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../../api/models.dart';
import '../../services.dart';
import '../../sms/operator_sms.dart';
import '../../sms/sms_inbox.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';

/// Orange : case « j'ai vérifié mon solde ». Rouge (mobile money) : en plus, coller le SMS de
/// l'argent reçu, dont l'ID doit être celui déclaré. Renvoie null si la personne abandonne.
Future<({String? receivedTxReference})?> riskCheck(BuildContext context, Contribution c) async {
  final red = c.risk!.level == 'red';
  final needsSms = red && c.method != 'cash';
  var checked = false;
  String? smsId;
  final inbox = Services.of(context).sms;
  var searched = false;
  String? smsError;
  final ok = await showDialog<bool>(
    context: context,
    builder: (context) => StatefulBuilder(
      builder: (context, setDialog) {
        // Le SMS de l'argent reçu est peut-être déjà sur ce téléphone : rien à coller alors
        if (needsSms && !searched) {
          searched = true;
          _receivedId(inbox, c.txReference).then((id) {
            if (id != null && context.mounted) setDialog(() => smsId = id);
          });
        }
        return AlertDialog(
          key: const Key('risk_dialog'),
          icon: Icon(AppIcons.shieldWarning, color: red ? Brand.danger : Brand.warning, size: 40),
          title: Text(red ? t('Vérification obligatoire') : t('Vérifiez avant de confirmer')),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t('Ce paiement présente des signes inhabituels :')),
                for (final r in c.risk!.reasons) Text('• ${riskReasonLabels[r] ?? r}'),
                const SizedBox(height: 12),
                Text(
                  c.method == 'cash'
                      ? t("Comptez l'argent reçu avant de confirmer.")
                      : t('Ouvrez votre compte mobile money et vérifiez que le montant est bien arrivé.'),
                ),
                Text(
                  t('Ne confirmez jamais sous la pression, même si on vous presse.'),
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                if (needsSms) ...[
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    key: const Key('risk_paste_sms'),
                    icon: const Icon(AppIcons.clipboardText),
                    label: Text(t("Coller le SMS de l'argent reçu")),
                    onPressed: () async {
                      final text = (await Clipboard.getData(Clipboard.kTextPlain))?.text ?? '';
                      final sms = parseOperatorSms(text);
                      setDialog(() {
                        if (sms?.txId == null) {
                          smsId = null;
                          smsError = t(
                            "Aucun ID trouvé. Copiez d'abord le SMS de l'argent reçu, puis touchez à nouveau ce bouton.",
                          );
                        } else if (sms!.txId != c.txReference?.toUpperCase()) {
                          smsId = null;
                          smsError = t(
                            "L'ID du SMS ({sms}) ne correspond pas à celui déclaré ({declared}). Ne confirmez pas sans vérifier.",
                            {'sms': sms.txId, 'declared': c.txReference},
                          );
                        } else {
                          smsId = sms.txId;
                          smsError = null;
                        }
                      });
                    },
                  ),
                  if (smsId != null)
                    Text(
                      t("L'ID du SMS correspond."),
                      style: const TextStyle(color: Brand.success, fontWeight: FontWeight.w700),
                    ),
                  if (smsError != null) Text(smsError!, style: const TextStyle(color: Brand.danger)),
                ],
                CheckboxListTile(
                  key: const Key('risk_checked'),
                  contentPadding: EdgeInsets.zero,
                  value: checked,
                  onChanged: (v) => setDialog(() => checked = v ?? false),
                  title: Text(t("J'ai vérifié : l'argent est bien arrivé.")),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('Annuler'))),
            FilledButton(
              key: const Key('risk_confirm'),
              onPressed: checked && (!needsSms || smsId != null) ? () => Navigator.pop(context, true) : null,
              child: Text(t("J'ai reçu")),
            ),
          ],
        );
      },
    ),
  );
  return ok == true ? (receivedTxReference: smsId) : null;
}

Future<String?> _receivedId(SmsInbox inbox, String? txReference) async {
  if (txReference == null) return null;
  try {
    if (await inbox.access() != SmsAccess.granted) return null;
    return receivedWithId(await inbox.recent(days: 31), txReference)?.sms.txId;
  } catch (_) {
    // Lecture ratée : la personne colle le SMS
    return null;
  }
}

/// Le motif d'une contestation, ou null si la personne renonce.
Future<String?> askReason(BuildContext context) {
  final controller = TextEditingController();
  return showDialog<String>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(t('Il y a un problème')),
      content: TextField(
        controller: controller,
        autofocus: true,
        maxLength: 500,
        decoration: InputDecoration(hintText: t("Ex. : je n'ai rien reçu, montant différent…")),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: Text(t('Annuler'))),
        FilledButton(
          onPressed: () {
            if (controller.text.trim().isNotEmpty) Navigator.pop(context, controller.text.trim());
          },
          child: Text(t('Il y a un problème')),
        ),
      ],
    ),
  );
}

/// Le bénéficiaire colle le SMS de l'argent reçu : l'app compare l'ID et le montant avec la
/// déclaration. Une aide avant de confirmer, pas une confirmation automatique.
Future<void> checkWithSms(BuildContext context, Contribution c, String currency) async {
  final text = (await Clipboard.getData(Clipboard.kTextPlain))?.text ?? '';
  final sms = parseOperatorSms(text);
  if (!context.mounted) return;
  final idOk = sms?.txId != null && sms!.txId == c.txReference?.toUpperCase();
  final amountOk = sms?.amountMinor == c.amountMinor && sms?.currency == currency;
  final (icon, color, message) = sms?.txId == null
      ? (
          AppIcons.question,
          Brand.muted,
          t("Aucun ID trouvé. Copiez d'abord le SMS de l'argent reçu, puis touchez à nouveau ce bouton."),
        )
      : idOk && amountOk
      ? (
          AppIcons.checkCircleFill,
          Brand.success,
          t(
            "L'ID et le montant du SMS correspondent à la déclaration. Vous pouvez confirmer si vous avez bien reçu l'argent.",
          ),
        )
      : idOk
      ? (AppIcons.warningFill, Brand.warning, t("L'ID correspond, mais pas le montant : vérifiez avant de confirmer."))
      : (
          AppIcons.warningCircle,
          Brand.danger,
          t("L'ID du SMS ({sms}) ne correspond pas à celui déclaré ({declared}). Ne confirmez pas sans vérifier.", {
            'sms': sms!.txId,
            'declared': c.txReference,
          }),
        );
  await showDialog<void>(
    context: context,
    builder: (context) => AlertDialog(
      icon: Icon(icon, color: color, size: 40),
      title: Text(t('Vérification avec votre SMS')),
      content: Text(message),
      actions: [FilledButton(onPressed: () => Navigator.pop(context), child: Text(t('OK')))],
    ),
  );
}

/// Niveau de risque d'une déclaration, pour le bénéficiaire et le témoin.
class RiskBadge extends StatelessWidget {
  const RiskBadge({super.key, required this.risk});

  final ContributionRisk risk;

  @override
  Widget build(BuildContext context) {
    final (color, label) = switch (risk.level) {
      'red' => (Brand.danger, t("Risque élevé : confirmez seulement avec le SMS de l'argent reçu")),
      'orange' => (Brand.warning, t('À vérifier : regardez votre solde avant de confirmer')),
      _ => (Brand.success, t("Rien d'inhabituel")),
    };
    return Row(
      key: Key('risk_${risk.level}'),
      children: [
        Icon(AppIcons.shieldWarning, size: 18, color: color),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            label,
            style: TextStyle(color: color, fontWeight: FontWeight.w700),
          ),
        ),
      ],
    );
  }
}
