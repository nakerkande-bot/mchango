import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../profile/member_avatar.dart';
import '../theme.dart';

/// Tour terminé (le bénéficiaire a confirmé avoir tout reçu) : la photo et le nom de la personne
/// dont c'est maintenant le tour. Rien après le dernier tour.
class NextTurnCard extends StatefulWidget {
  const NextTurnCard({super.key, required this.group, required this.onOpen});

  final Group group;
  final void Function(int cycleNumber) onOpen;

  @override
  State<NextTurnCard> createState() => _NextTurnCardState();
}

class _NextTurnCardState extends State<NextTurnCard> {
  Future<Board>? _board;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _board ??= Services.of(context).api.board(widget.group.id);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Board>(
    future: _board,
    // Sans réseau, le tour terminé reste lisible : on ne montre simplement pas le suivant
    builder: (context, snapshot) {
      final board = snapshot.data;
      final next = board?.cycles.where((c) => c.status == 'open').firstOrNull;
      if (board == null || next == null) return const SizedBox.shrink();
      final photo = widget.group.members.where((m) => m.membershipId == next.beneficiaryMembershipId).firstOrNull?.photo;
      final text = Theme.of(context).textTheme;
      return Card(
        key: const Key('next_turn'),
        color: Brand.goldLight,
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: () => widget.onOpen(next.cycleNumber),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                MemberAvatar(name: next.beneficiaryName, photo: photo, radius: 44),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(t('Prochain à recevoir'), style: text.bodyMedium),
                      Text(
                        next.beneficiaryMembershipId == board.myMembershipId
                            ? t('Tour {n} : vous recevez', {'n': next.cycleNumber})
                            : t('Tour {n} : {name}', {'n': next.cycleNumber, 'name': next.beneficiaryName}),
                        style: text.titleLarge,
                      ),
                      Text(formatDate(next.dueDate)),
                    ],
                  ),
                ),
                const RoundChevron(),
              ],
            ),
          ),
        ),
      );
    },
  );
}
