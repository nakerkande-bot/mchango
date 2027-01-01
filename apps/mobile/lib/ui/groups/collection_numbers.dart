import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../theme.dart';

/// Le ou les numéros où les membres paieront, avec l'opérateur et le nom du compte.
class CollectionNumbers extends StatelessWidget {
  const CollectionNumbers(this.accounts, {super.key});

  final List<CollectionAccount> accounts;

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('collection_numbers'),
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      for (final a in accounts)
        Container(
          margin: const EdgeInsets.only(top: 8),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(color: Brand.panel, borderRadius: BorderRadius.circular(14)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(methodLabels[a.operator] ?? a.operator, style: TextStyle(fontSize: 14, color: Brand.muted)),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(a.phone, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
              ),
              if (a.holderName case final name?)
                Text(t('Au nom de {name}', {'name': name}), style: TextStyle(fontSize: 14, color: Brand.muted)),
            ],
          ),
        ),
    ],
  );
}

/// Le risque, dit avant de s'engager : au membre, ou au président lui-même ([mine]).
class CollectionWarning extends StatelessWidget {
  const CollectionWarning({super.key, this.president, this.mine = false});

  final String? president;
  final bool mine;

  @override
  Widget build(BuildContext context) => Container(
    key: const Key('collection_warning'),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: Brand.goldLight, borderRadius: BorderRadius.circular(14)),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Icon(AppIcons.warningFill, color: Brand.goldDark),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            mine
                ? t("L'argent passera par vous. Vous devrez le remettre à chaque tour, et tout le groupe verra si c'est fait.")
                : t("L'argent passe par {name}. S'il ne le remet pas, Mchango ne peut pas le rembourser.", {
                    'name': president ?? t('le président'),
                  }),
          ),
        ),
      ],
    ),
  );
}
