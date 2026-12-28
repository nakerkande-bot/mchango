import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../common.dart';
import 'cycle_view.dart';

/// La page d'un tour : qui reçoit, qui a payé, et ce que j'ai à faire (payer, confirmer, témoigner).
class CycleScreen extends StatefulWidget {
  const CycleScreen({super.key, required this.group, required this.cycleNumber});

  final Group group;
  final int cycleNumber;

  @override
  State<CycleScreen> createState() => _CycleScreenState();
}

class _CycleScreenState extends State<CycleScreen> {
  /// Dernier tour chargé : ce que le bouton « Écouter » lit.
  CycleDetail? _cycle;

  /// Qui reçoit, quand, ce que je dois faire, où en sont les paiements.
  String _speech() {
    final c = _cycle;
    if (c == null) return t('Tour {n}', {'n': widget.cycleNumber});
    final mine = c.myRow;
    final paid = c.payers.where((p) => p.status == 'confirmed').length;
    return spoken([
      t('Tour {n}', {'n': c.cycleNumber}),
      if (c.status == 'cancelled')
        t("Ce tour est annulé : la personne n'est plus dans la tontine. Personne n'a à payer.")
      else
        c.iAmBeneficiary
            ? t('Vous recevez ce tour')
            : t('Qui reçoit : {name}', {'name': widget.group.member(c.beneficiaryMembershipId)?.fullName}),
      '${t('Date du tour')} : ${formatDate(c.dueDate)}',
      if (mine != null) '${t('Vous')} : ${contributionStatusStyles[mine.status]?.label ?? ''}',
      if (c.status != 'cancelled') t('Payé : {done} sur {total}', {'done': paid, 'total': c.payers.length}),
    ]);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(t('Tour {n}', {'n': widget.cycleNumber})),
      actions: [ListenButton(text: _speech), const SizedBox(width: 12)],
    ),
    body: CycleView(
      group: widget.group,
      cycleNumber: widget.cycleNumber,
      onLoaded: (cycle) => _cycle = cycle,
    ),
  );
}
