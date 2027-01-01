import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../util/collection.dart';
import '../app_icons.dart';
import '../theme.dart';
import 'collection_numbers.dart';
import 'number_fields.dart';

/// À qui les membres envoient l'argent, et les numéros du président si c'est à lui. L'écran le garde
/// d'une question à l'autre, et le libère avec [dispose].
class PayoutDraft {
  PayoutDraft({this.mode = Group.direct, List<CollectionAccount> accounts = const [], String first = 'mpesa'})
    : numbers = [
        for (final a in accounts) NumberDraft(a.operator, phone: a.phone, holderName: a.holderName ?? ''),
        if (accounts.isEmpty) NumberDraft(first),
      ];

  String mode;
  final List<NumberDraft> numbers;

  bool get presidentCollects => mode == Group.president;

  void addSecond() =>
      numbers.add(NumberDraft(collectionOperators.firstWhere((o) => o != numbers.first.operator)));

  void removeSecond() => numbers.removeLast().dispose();

  /// Écrit sous chaque champ ce qu'il faut corriger ; vrai si tout est bon.
  bool validate() {
    if (!presidentCollects) return true;
    final operators = <String>{}, phones = <String>{};
    for (final n in numbers) {
      final phone = normalizePhone(n.phone.text);
      n.operatorError = operators.add(n.operator) ? null : t('Choisissez un autre opérateur que le premier.');
      n.phoneError = phone == null
          ? t("Ce numéro n'est pas correct. Exemple : 099 123 4567.")
          : phones.add(phone)
          ? null
          : t('Les deux numéros doivent être différents.');
      n.holderError = n.holder.text.trim().length < 2 ? t('Écrivez le nom inscrit sur le compte.') : null;
    }
    return numbers.every((n) => n.operatorError == null && n.phoneError == null && n.holderError == null);
  }

  /// Pour le serveur, après [validate] ; null en paiement direct.
  List<CollectionAccount>? get accounts => presidentCollects
      ? [
          for (final n in numbers)
            CollectionAccount(
              operator: n.operator,
              phone: normalizePhone(n.phone.text)!,
              holderName: n.holder.text.trim(),
            ),
        ]
      : null;

  void dispose() {
    for (final n in numbers) {
      n.dispose();
    }
  }
}

/// « Les membres envoient l'argent : » au bénéficiaire du tour, ou au président avec ses numéros.
class PayoutPicker extends StatefulWidget {
  const PayoutPicker({super.key, required this.draft});

  final PayoutDraft draft;

  @override
  State<PayoutPicker> createState() => _PayoutPickerState();
}

class _PayoutPickerState extends State<PayoutPicker> {
  @override
  Widget build(BuildContext context) {
    final d = widget.draft;
    return Column(
      key: const Key('payout_picker'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(t("Les membres envoient l'argent :"), style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 10),
        _mode(
          Group.direct,
          AppIcons.user,
          t("À la personne dont c'est le tour"),
          t("Le plus sûr : l'argent ne passe par personne d'autre."),
        ),
        const SizedBox(height: 10),
        _mode(
          Group.president,
          AppIcons.star,
          t('Au président'),
          t('Tout le monde paie sur votre numéro, puis vous remettez la somme.'),
        ),
        if (d.presidentCollects) ...[
          const SizedBox(height: 14),
          const CollectionWarning(mine: true),
          for (final (i, n) in d.numbers.indexed) ...[
            const SizedBox(height: 22),
            NumberFields(
              index: i,
              title: i == 0 ? t('Votre numéro Mobile Money') : t('Votre deuxième numéro'),
              number: n,
              onOperator: (o) => setState(() => n.operator = o),
            ),
          ],
          const SizedBox(height: 12),
          if (d.numbers.length < 2) ...[
            OutlinedButton(
              key: const Key('add_number'),
              onPressed: () => setState(d.addSecond),
              child: Text(t('Ajouter un deuxième numéro')),
            ),
            const SizedBox(height: 6),
            Text(
              t('Conseillé : il sert de secours si vous perdez le premier. Choisissez un autre opérateur.'),
              style: TextStyle(fontSize: 14, color: Brand.muted),
            ),
          ] else
            OutlinedButton(
              key: const Key('remove_number'),
              onPressed: () => setState(d.removeSecond),
              child: Text(t('Retirer le deuxième numéro')),
            ),
        ],
      ],
    );
  }

  Widget _mode(String mode, IconData icon, String title, String subtitle) {
    final selected = widget.draft.mode == mode;
    return Material(
      color: selected ? Brand.mint : Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(
          color: selected ? Brand.green : Brand.ink.withValues(alpha: 0.15),
          width: selected ? 2 : 1,
        ),
      ),
      child: ListTile(
        key: Key('payout_$mode'),
        selected: selected,
        leading: Icon(icon, color: Brand.green),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text(subtitle),
        trailing: selected ? const Icon(AppIcons.checkCircleFill, color: Brand.green) : null,
        onTap: () => setState(() => widget.draft.mode = mode),
      ),
    );
  }
}
