import 'package:material_ui/material_ui.dart';

import '../l10n/l10n.dart';
import '../services.dart';
import '../storage/key_value_store.dart';
import 'app_icons.dart';
import 'theme.dart';

/// Choix de la langue : quatre boutons, chaque langue écrite dans sa propre langue.
class LanguagePicker extends StatelessWidget {
  const LanguagePicker({super.key, this.onChanged});

  /// Appelé après le changement (ex. : enregistrer la langue sur le serveur).
  final ValueChanged<AppLanguage>? onChanged;

  @override
  Widget build(BuildContext context) {
    final store = Services.of(context).store;
    return ListenableBuilder(
      listenable: Lang.instance,
      // Toujours sur une seule ligne, même sur un petit téléphone
      builder: (context, _) => FittedBox(
        fit: BoxFit.scaleDown,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final (i, l) in AppLanguage.values.indexed) ...[
              if (i > 0) const SizedBox(width: 6),
              _chip(l, selected: Lang.instance.current == l, store: store),
            ],
          ],
        ),
      ),
    );
  }

  Widget _chip(AppLanguage l, {required bool selected, required KeyValueStore store}) => ChoiceChip(
    key: Key('lang_${l.code}'),
    label: Text(l.label),
    labelStyle: TextStyle(
      fontFamily: Brand.font,
      fontSize: 15,
      fontWeight: FontWeight.w700,
      color: selected ? Colors.white : Brand.ink,
    ),
    labelPadding: const EdgeInsets.symmetric(horizontal: 5),
    padding: const EdgeInsets.all(9),
    shape: const StadiumBorder(),
    side: BorderSide.none,
    showCheckmark: false,
    selected: selected,
    selectedColor: Brand.green,
    backgroundColor: Brand.panel,
    onSelected: (_) async {
      await Lang.instance.set(l, store);
      onChanged?.call(l);
    },
  );
}

/// Fenêtre de choix de la langue, depuis le menu de l'accueil.
Future<void> showLanguageDialog(BuildContext context, {ValueChanged<AppLanguage>? onChanged}) => showDialog<void>(
  context: context,
  builder: (context) => AlertDialog(
    icon: const Icon(AppIcons.translate, size: 36),
    title: Text(t('Langue')),
    content: LanguagePicker(
      onChanged: (l) {
        onChanged?.call(l);
        Navigator.pop(context);
      },
    ),
  ),
);
