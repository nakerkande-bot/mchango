import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../app_icons.dart';
import '../theme.dart';

/// « Tous les combien ? » : trois cases côte à côte, chacune avec son image, plutôt qu'un menu caché.
/// Le président choisit par jour, par semaine ou par mois. Les codes sont ceux de l'API.
class FrequencyPicker extends StatelessWidget {
  const FrequencyPicker({super.key, required this.value, required this.onChanged});

  final String value;
  final ValueChanged<String> onChanged;

  static List<(String, IconData, String, String)> get choices => [
    ('daily', AppIcons.calendarDot, t('Jour'), t('Un tour par jour')),
    ('weekly', AppIcons.columns, t('Semaine'), t('Un tour par semaine')),
    ('monthly', AppIcons.calendarDots, t('Mois'), t('Un tour par mois')),
  ];

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('frequency_picker'),
    children: [
      Row(
        children: [
          for (final (i, (code, icon, label, caption)) in choices.indexed) ...[
            if (i > 0) const SizedBox(width: 10),
            Expanded(
              child: Semantics(
                inMutuallyExclusiveGroup: true,
                checked: value == code,
                label: caption,
                excludeSemantics: true,
                child: Material(
                  color: value == code ? Brand.mint : Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                    side: BorderSide(
                      color: value == code ? Brand.green : Brand.outline,
                      width: value == code ? 1.5 : 1,
                    ),
                  ),
                  child: InkWell(
                    key: Key('frequency_$code'),
                    borderRadius: BorderRadius.circular(14),
                    onTap: () => onChanged(code),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 14),
                      child: Column(
                        children: [
                          Icon(icon, size: 26, color: value == code ? Brand.green : Brand.muted),
                          const SizedBox(height: 6),
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Text(
                              label,
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w600,
                                color: value == code ? Brand.green : Brand.ink,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
      const SizedBox(height: 8),
      Text(
        choices.firstWhere((c) => c.$1 == value).$4,
        style: TextStyle(fontSize: 14, color: Brand.muted),
      ),
    ],
  );
}
