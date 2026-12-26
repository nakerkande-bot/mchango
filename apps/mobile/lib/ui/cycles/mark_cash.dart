import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../profile/member_avatar.dart';

/// Président : « ce membre a payé en espèces chez moi ». Le bénéficiaire dit encore « J'ai reçu ».
class MarkCashButton extends StatefulWidget {
  const MarkCashButton({
    super.key,
    required this.group,
    required this.cycleNumber,
    required this.payer,
    required this.beneficiaryName,
    required this.onMarked,
  });

  final Group group;
  final int cycleNumber;
  final Member payer;
  final String beneficiaryName;
  final VoidCallback onMarked;

  @override
  State<MarkCashButton> createState() => _MarkCashButtonState();
}

class _MarkCashButtonState extends State<MarkCashButton> {
  /// Gardé d'un essai à l'autre : un renvoi ne crée pas de doublon.
  final String _offlineId = uuidV4();

  Future<void> _mark() async {
    final g = widget.group;
    final api = Services.of(context).api;
    final question = t('{name} vous a-t-il remis {amount} en espèces ?', {
      'name': widget.payer.fullName,
      'amount': formatAmount(g.contributionAmountMinor, g.currency),
    });
    final next = t("{name} dira ensuite « J'ai reçu » quand l'argent lui sera remis.", {'name': widget.beneficiaryName});
    final yes = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        icon: MemberAvatar(name: widget.payer.fullName, photo: widget.payer.photo, radius: 40),
        title: Text(question),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          spacing: 8,
          children: [
            Text(next, textAlign: TextAlign.center),
            ListenButton(text: () => spoken([question, next])),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('Annuler'))),
          BusyButton(
            label: t("Oui, j'ai l'argent"),
            onPressed: () async {
              await api.declare(
                groupId: g.id,
                cycleNumber: widget.cycleNumber,
                method: 'cash',
                amountMinor: g.contributionAmountMinor,
                offlineId: _offlineId,
                payerMembershipId: widget.payer.membershipId,
              );
              if (context.mounted) Navigator.pop(context, true);
            },
          ),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    showInfo(context, t('Paiement marqué. {name} doit maintenant confirmer.', {'name': widget.beneficiaryName}));
    widget.onMarked();
  }

  @override
  Widget build(BuildContext context) =>
      OutlinedButton.icon(onPressed: _mark, icon: const Icon(AppIcons.money), label: Text(t('A payé en espèces chez moi')));
}
