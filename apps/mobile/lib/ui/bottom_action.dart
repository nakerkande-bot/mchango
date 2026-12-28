import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// L'action principale d'un écran, toujours au même endroit : fixe, en bas, sous le pouce.
class BottomAction extends StatelessWidget {
  const BottomAction({super.key, required this.child, this.note});

  final Widget child;

  /// Phrase courte sous le bouton : un rappel, ou pourquoi il est grisé.
  final Widget? note;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
    decoration: BoxDecoration(
      color: Brand.surface,
      border: Border(top: BorderSide(color: Brand.outline)),
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        child,
        if (note != null) ...[
          const SizedBox(height: 8),
          DefaultTextStyle.merge(
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 14, color: Brand.muted),
            child: note!,
          ),
        ],
      ],
    ),
  );
}
