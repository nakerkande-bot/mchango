import 'package:material_ui/material_ui.dart';

import '../../services.dart';
import 'cycle_screen.dart';
import 'declare_screen.dart';

/// « J'ai payé » depuis l'accueil : ouvre la déclaration du tour, sans passer par la tontine.
/// Le tour a changé entre-temps (déjà payé, annulé…) : on montre le tour, qui l'explique.
Future<void> openPayment(BuildContext context, {required String groupId, required int cycleNumber}) async {
  final api = Services.of(context).api;
  final (group, cycle) = await (api.group(groupId), api.cycle(groupId, cycleNumber)).wait;
  final beneficiary = group.members.where((m) => m.membershipId == cycle.beneficiaryMembershipId).firstOrNull;
  if (!context.mounted) return;
  await Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) => cycle.iMustPay && beneficiary != null
          ? DeclareScreen(group: group, cycleNumber: cycleNumber, beneficiary: beneficiary)
          : CycleScreen(group: group, cycleNumber: cycleNumber),
    ),
  );
}
