import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../util/collection.dart';
import '../../util/format.dart';
import '../app_icons.dart';

/// Un numéro en cours de saisie.
class NumberDraft {
  NumberDraft(this.operator, {String phone = '', String holderName = ''})
    : phone = TextEditingController(text: phone),
      holder = TextEditingController(text: holderName);

  String operator;
  final TextEditingController phone;
  final TextEditingController holder;
  String? operatorError, phoneError, holderError;

  void dispose() {
    phone.dispose();
    holder.dispose();
  }
}

/// Un numéro Mobile Money : opérateur, numéro, nom du compte.
class NumberFields extends StatelessWidget {
  const NumberFields({
    super.key,
    required this.title,
    required this.number,
    required this.onOperator,
    this.index = 0,
    this.used = const [],
  });

  final String title;
  final NumberDraft number;
  final ValueChanged<String> onOperator;
  final int index;

  /// Opérateurs déjà pris : pas proposés.
  final List<String> used;

  @override
  Widget build(BuildContext context) {
    final n = number;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(title, style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          key: Key('number_operator_$index'),
          icon: const Icon(AppIcons.caretDown, size: 20),
          initialValue: n.operator,
          decoration: InputDecoration(labelText: t('Opérateur'), errorText: n.operatorError),
          items: [
            for (final o in collectionOperators)
              if (!used.contains(o)) DropdownMenuItem(value: o, child: Text(methodLabels[o]!)),
          ],
          onChanged: (v) => onOperator(v!),
        ),
        const SizedBox(height: 12),
        TextField(
          key: Key('number_phone_$index'),
          controller: n.phone,
          keyboardType: TextInputType.phone,
          decoration: InputDecoration(
            labelText: t('Numéro de téléphone'),
            hintText: '099 123 4567',
            errorText: n.phoneError,
            errorMaxLines: 3,
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          key: Key('number_holder_$index'),
          controller: n.holder,
          maxLength: 150,
          textCapitalization: TextCapitalization.words,
          decoration: InputDecoration(
            labelText: t('Nom inscrit sur le compte'),
            helperText: t("Les membres compareront ce nom avant d'envoyer l'argent."),
            helperMaxLines: 3,
            errorText: n.holderError,
            counterText: '',
          ),
        ),
      ],
    );
  }
}
