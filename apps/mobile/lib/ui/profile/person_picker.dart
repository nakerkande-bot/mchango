import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../app_icons.dart';
import '../theme.dart';
import 'person_card.dart';

/// Choisir une personne en touchant sa photo, sans liste à lire.
class PersonPicker extends StatelessWidget {
  const PersonPicker({super.key, required this.people, required this.selected, required this.onPick});

  final List<Member> people;
  final String? selected;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (final m in people)
        PersonCard(
          key: Key('pick_${m.membershipId}'),
          name: m.fullName,
          photo: m.photo,
          ring: selected == m.membershipId ? 100 : null,
          color: Brand.green,
          track: Brand.mint,
          highlighted: selected == m.membershipId,
          trailing: selected == m.membershipId ? const Icon(AppIcons.checkCircleFill, color: Brand.green, size: 28) : null,
          onTap: () => onPick(m.membershipId),
        ),
    ],
  );
}
