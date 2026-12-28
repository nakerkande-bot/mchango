import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../app_icons.dart';
import '../theme.dart';

/// « Qui participe ? » : le type de groupe, un gros choix par ligne.
class GroupCategoryPicker extends StatelessWidget {
  const GroupCategoryPicker({super.key, required this.value, required this.onChanged});

  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      for (final c in _categories)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: _CategoryTile(
            key: Key('category_${c.code}'),
            icon: c.icon,
            title: t(c.name),
            subtitle: t(c.description),
            selected: value == c.code,
            onTap: () => onChanged(c.code),
          ),
        ),
      Text(
        t("Choisissez ce qui ressemble le plus à votre groupe. Dans le doute : Communautaire."),
        style: TextStyle(fontSize: 14, color: Brand.muted),
      ),
    ],
  );
}

/// Catégories de tontine, du plus simple au plus évolué (spec/categories.md). Les codes sont ceux de
/// l'API (`GET /group-categories`) ; les textes sont traduits ici.
class _Category {
  const _Category(this.code, this.icon, this.name, this.description);
  final String code;
  final IconData icon;
  final String name;
  final String description;
}

const _categories = [
  _Category('community', AppIcons.usersThree, 'Communautaire', 'Voisins, amis, marchands, taxi-motos, associations de quartier.'),
  _Category('organization', AppIcons.buildings, 'Organisation', 'Associations, coopératives, syndicats, ONG, mutuelles.'),
  _Category('workers', AppIcons.briefcase, 'Travailleurs', "Collègues d'un même employeur ou d'un même métier, fonctionnaires."),
  _Category('religion', AppIcons.handHeart, 'Religion', 'Églises, paroisses, mosquées, communautés et leurs groupes.'),
];

class _CategoryTile extends StatelessWidget {
  const _CategoryTile({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: selected ? Brand.mint : Colors.white,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: BorderSide(
        color: selected ? Brand.green : Brand.ink.withValues(alpha: 0.15),
        width: selected ? 2 : 1,
      ),
    ),
    child: ListTile(
      selected: selected,
      leading: Icon(icon, color: Brand.green),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
      subtitle: Text(subtitle),
      trailing: selected ? const Icon(AppIcons.checkCircleFill, color: Brand.green) : null,
      onTap: onTap,
    ),
  );
}
