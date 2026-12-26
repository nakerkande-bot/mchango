import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// Sur une tablette ou un ordinateur, l'app reste une colonne centrée : rien n'est étiré.
class WideFrame extends StatelessWidget {
  const WideFrame({super.key, required this.child});

  static const maxWidth = 600.0;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    if (media.size.width <= maxWidth) return child;
    return ColoredBox(
      color: Brand.neutral,
      child: Center(
        child: SizedBox(
          width: maxWidth,
          child: MediaQuery(
            data: media.copyWith(size: Size(maxWidth, media.size.height)),
            child: ClipRect(child: child),
          ),
        ),
      ),
    );
  }
}
