import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// Onglets d'un écran, tous visibles : on voit d'un coup d'œil où l'on est et où l'on peut aller.
class SegmentedTabs extends StatelessWidget {
  const SegmentedTabs({super.key, required this.labels, required this.selected, required this.onSelect});

  final List<String> labels;
  final int selected;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.fromLTRB(16, 4, 16, 8),
    padding: const EdgeInsets.all(4),
    decoration: BoxDecoration(color: Brand.panel, borderRadius: BorderRadius.circular(14)),
    child: Row(
      children: [
        for (final (i, label) in labels.indexed)
          Expanded(
            child: Semantics(
              button: true,
              selected: i == selected,
              child: Material(
                color: i == selected ? Colors.white : Colors.transparent,
                elevation: i == selected ? 1 : 0,
                shadowColor: Brand.ink.withValues(alpha: 0.25),
                borderRadius: BorderRadius.circular(11),
                child: InkWell(
                  key: Key('part_$i'),
                  borderRadius: BorderRadius.circular(11),
                  onTap: () => onSelect(i),
                  child: Container(
                    constraints: const BoxConstraints(minHeight: 48),
                    alignment: Alignment.center,
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: i == selected ? FontWeight.w700 : FontWeight.w500,
                        color: i == selected ? Brand.green : Brand.muted,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    ),
  );
}
