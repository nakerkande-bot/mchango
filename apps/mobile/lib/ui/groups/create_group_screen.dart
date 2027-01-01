import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../bottom_action.dart';
import '../common.dart';
import '../theme.dart';
import 'frequency_picker.dart';
import 'group_category_picker.dart';
import 'group_screen.dart';
import 'payout_picker.dart';
import 'payout_preview.dart';
import 'president_fee_picker.dart';

/// Créer une tontine en cinq questions, une par écran : qui, combien, à combien, à qui va l'argent, la part du président.
class CreateGroupScreen extends StatefulWidget {
  const CreateGroupScreen({super.key});

  @override
  State<CreateGroupScreen> createState() => _CreateGroupScreenState();
}

class _CreateGroupScreenState extends State<CreateGroupScreen> {
  final _name = TextEditingController();
  final _amount = TextEditingController();
  final _maxMembers = TextEditingController(text: '10');
  String _category = 'community';
  String _currency = 'CDF';
  String _frequency = 'weekly';

  /// Travailleurs, tontine mensuelle : jour de paie (null = pas de calendrier de paie).
  int? _payday;
  String _paydayShift = 'before';

  /// Part du président, points de base (0 à 1000).
  int _presidentFeeBps = 0;
  final _payout = PayoutDraft();

  bool get _paydayAllowed => _category == 'workers' && _frequency == 'monthly';
  DateTime _startDate = DateTime.now().add(const Duration(days: 7));

  static const _steps = 5;
  int _step = 0;
  final _scroll = ScrollController();

  /// Erreurs affichées sous chaque champ, après un premier essai de validation.
  String? _nameError, _amountError, _membersError;

  @override
  void initState() {
    super.initState();
    // L'aperçu « chaque bénéficiaire reçoit… » suit la saisie
    for (final c in [_amount, _maxMembers]) {
      c.addListener(() => setState(() {}));
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    _name.dispose();
    _amount.dispose();
    _maxMembers.dispose();
    _payout.dispose();
    super.dispose();
  }

  String get _startIso =>
      '${_startDate.year}-${_startDate.month.toString().padLeft(2, '0')}-${_startDate.day.toString().padLeft(2, '0')}';

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _startDate,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: now.add(const Duration(days: 365)),
    );
    if (picked != null) setState(() => _startDate = picked);
  }

  /// Vérifie l'étape avant de passer à la suivante : l'erreur s'affiche là où l'on est.
  bool _valid() {
    final amount = parseAmount(_amount.text, _currency);
    final max = int.tryParse(_maxMembers.text.trim());
    var payoutOk = true;
    setState(() {
      switch (_step) {
        case 0:
          _nameError = _name.text.trim().length < 2 ? t('Donnez un nom à la tontine.') : null;
        case 1:
          _amountError = amount == null || amount <= 0
              ? t('Entrez un montant en chiffres, par exemple {example}.', {
                  'example': _currency == 'USD' ? '20' : '20000',
                })
              : null;
        case 2:
          _membersError = max == null || max < 2 || max > 100 ? t('Entre 2 et 100 membres.') : null;
        case 3:
          payoutOk = _payout.validate();
      }
    });
    return switch (_step) {
      0 => _nameError == null,
      1 => _amountError == null,
      2 => _membersError == null,
      _ => payoutOk,
    };
  }

  void _go(int step) {
    FocusScope.of(context).unfocus();
    setState(() => _step = step);
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  Future<void> _next() async {
    if (!_valid()) return;
    if (_step < _steps - 1) return _go(_step + 1);
    final group = await Services.of(context).api.createGroup(
      name: _name.text.trim(),
      currency: _currency,
      contributionAmountMinor: parseAmount(_amount.text, _currency)!,
      frequency: _frequency,
      startDate: _startIso,
      maxMembers: int.parse(_maxMembers.text.trim()),
      category: _category,
      payday: _paydayAllowed ? _payday : null,
      paydayShift: _paydayAllowed && _payday != null ? _paydayShift : null,
      presidentFeeBps: _presidentFeeBps,
      payoutMode: _payout.mode,
      collectionAccounts: _payout.accounts,
    );
    if (!mounted) return;
    await Navigator.pushReplacement(context, MaterialPageRoute<void>(builder: (_) => GroupScreen(groupId: group.id)));
  }

  /// Mise d'un tour si le groupe est complet (pour montrer la part du président en francs).
  int? _potPreview() {
    final amount = parseAmount(_amount.text, _currency);
    final max = int.tryParse(_maxMembers.text.trim());
    if (amount == null || amount <= 0 || max == null || max < 2) return null;
    return amount * (max - 1);
  }

  @override
  Widget build(BuildContext context) => PopScope(
    // « Retour » revient à la question d'avant, sans rien perdre
    canPop: _step == 0,
    onPopInvokedWithResult: (popped, _) {
      if (!popped) _go(_step - 1);
    },
    child: Scaffold(
      appBar: AppBar(
        title: Text(t('Nouvelle tontine')),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 16),
            child: Text(
              t('{done} sur {total}', {'done': _step + 1, 'total': _steps}),
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: Brand.muted),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
            child: StepProgress(done: _step + 1, total: _steps, color: Brand.green, background: Brand.neutral),
          ),
          Expanded(
            child: ListView(
              controller: _scroll,
              padding: const EdgeInsets.fromLTRB(16, 22, 16, 24),
              children: switch (_step) {
                0 => _who(context),
                1 => _howMuch(context),
                2 => _howMany(context),
                3 => [_title(context, t("À qui va l'argent ?")), PayoutPicker(draft: _payout)],
                _ => _fee(context),
              },
            ),
          ),
          BottomAction(
            child: _step < _steps - 1
                ? FilledButton(key: const Key('next'), onPressed: _next, child: Text(t('Continuer')))
                : BusyButton(label: t('Créer la tontine'), icon: AppIcons.check, onPressed: _next),
          ),
        ],
      ),
    ),
  );

  Widget _title(BuildContext context, String text) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: Text(text, style: Theme.of(context).textTheme.headlineSmall),
  );

  List<Widget> _who(BuildContext context) => [
    _title(context, t('Quelle tontine créez-vous ?')),
    TextField(
      key: const Key('group_name'),
      controller: _name,
      textCapitalization: TextCapitalization.sentences,
      decoration: InputDecoration(
        labelText: t('Nom de la tontine'),
        hintText: t('Ex. : Kwetu – achat véhicule'),
        helperText: t("Vous pouvez y mettre l'objectif du groupe."),
        errorText: _nameError,
      ),
    ),
    const SizedBox(height: 22),
    Text(t('Le type de groupe'), style: Theme.of(context).textTheme.titleMedium),
    const SizedBox(height: 10),
    GroupCategoryPicker(value: _category, onChanged: (c) => setState(() => _category = c)),
  ];

  List<Widget> _howMuch(BuildContext context) {
    final isUsd = _currency == 'USD';
    return [
      _title(context, t('Combien paie chaque membre ?')),
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: TextField(
              key: const Key('group_amount'),
              controller: _amount,
              keyboardType: TextInputType.numberWithOptions(decimal: isUsd),
              inputFormatters: [FilteringTextInputFormatter.allow(isUsd ? RegExp(r'[0-9.,]') : RegExp(r'[0-9 ]'))],
              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
              decoration: InputDecoration(
                labelText: t('À chaque tour'),
                hintText: isUsd ? '20' : '20 000',
                errorText: _amountError,
                errorMaxLines: 3,
              ),
            ),
          ),
          const SizedBox(width: 10),
          SegmentedButton<String>(
            showSelectedIcon: false,
            style: const ButtonStyle(minimumSize: WidgetStatePropertyAll(Size(48, 60))),
            segments: [
              ButtonSegment(value: 'CDF', label: const Text('FC'), tooltip: t('Francs (FC)')),
              ButtonSegment(value: 'USD', label: const Text(r'$'), tooltip: t('Dollars (\$)')),
            ],
            selected: {_currency},
            onSelectionChanged: (s) => setState(() {
              _currency = s.first;
              _amount.clear();
            }),
          ),
        ],
      ),
      const SizedBox(height: 12),
      Wrap(
        spacing: 8,
        runSpacing: 4,
        children: [
          for (final minor in isUsd ? const [500, 1000, 2000, 5000] : const [5000, 10000, 20000, 50000])
            ChoiceChip(
              key: Key('amount_$minor'),
              showCheckmark: false,
              label: Text(isUsd ? '${minor ~/ 100} \$' : formatAmount(minor, 'CDF').replaceAll(' FC', '')),
              selected: parseAmount(_amount.text, _currency) == minor,
              onSelected: (_) => setState(() {
                _amount.text = isUsd ? '${minor ~/ 100}' : formatAmount(minor, 'CDF').replaceAll(' FC', '');
                _amountError = null;
              }),
            ),
        ],
      ),
      const SizedBox(height: 22),
      Text(t('Tous les combien ?'), style: Theme.of(context).textTheme.titleMedium),
      const SizedBox(height: 10),
      FrequencyPicker(value: _frequency, onChanged: (v) => setState(() => _frequency = v)),
          if (_paydayAllowed) ...[
            const SizedBox(height: 16),
            DropdownButtonFormField<int?>(
              icon: const Icon(AppIcons.caretDown, size: 20),
              key: const Key('group_payday'),
              initialValue: _payday,
              decoration: InputDecoration(
                labelText: t('Jour de paie'),
                helperText: t("Chaque tour tombe le jour de la paie : on cotise quand le salaire est arrivé."),
              ),
              items: [
                DropdownMenuItem(value: null, child: Text(t('Pas de jour de paie'))),
                for (var d = 1; d <= 30; d++) DropdownMenuItem(value: d, child: Text(t('Le {day}', {'day': d}))),
                DropdownMenuItem(value: 31, child: Text(t('Le dernier jour du mois'))),
              ],
              onChanged: (v) => setState(() => _payday = v),
            ),
            if (_payday != null) ...[
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                icon: const Icon(AppIcons.caretDown, size: 20),
                key: const Key('group_payday_shift'),
                initialValue: _paydayShift,
                decoration: InputDecoration(labelText: t('Si ce jour est un dimanche ou un jour férié')),
                items: [
                  DropdownMenuItem(value: 'before', child: Text(t('Avancer au jour ouvré précédent'))),
                  DropdownMenuItem(value: 'after', child: Text(t('Reporter au jour ouvré suivant'))),
                ],
                onChanged: (v) => setState(() => _paydayShift = v!),
              ),
            ],
          ],
    ];
  }

  List<Widget> _howMany(BuildContext context) => [
    _title(context, t('Combien de personnes ?')),
    TextField(
      key: const Key('group_max_members'),
      controller: _maxMembers,
      keyboardType: TextInputType.number,
      inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(3)],
      style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
      decoration: InputDecoration(
        labelText: t('Nombre de membres'),
        helperText: t("À chaque tour, une personne reçoit."),
        errorText: _membersError,
      ),
    ),
    PayoutPreview(
      amountMinor: parseAmount(_amount.text, _currency),
      members: int.tryParse(_maxMembers.text.trim()),
      currency: _currency,
    ),
    const SizedBox(height: 22),
    Text(t('Quand commence le premier tour ?'), style: Theme.of(context).textTheme.titleMedium),
    const SizedBox(height: 10),
    Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(color: Brand.ink.withValues(alpha: 0.15)),
      ),
      child: ListTile(
        key: const Key('group_start'),
        leading: const Icon(AppIcons.calendarBlank, color: Brand.green),
        title: Text(formatDay(_startIso), style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text(formatDate(_startIso)),
        trailing: const Icon(AppIcons.pencilSimple),
        onTap: _pickDate,
      ),
    ),
  ];

  List<Widget> _fee(BuildContext context) => [
    _title(context, t('Le président reçoit-il une part ?')),
    PresidentFeePicker(
      bps: _presidentFeeBps,
      currency: _currency,
      potMinor: _potPreview(),
      onChanged: (v) => setState(() => _presidentFeeBps = v),
    ),
    const SizedBox(height: 22),
    // Tout relire avant de créer
    StatPanel([
      (frequencyLabels[_frequency]!, formatAmount(parseAmount(_amount.text, _currency) ?? 0, _currency)),
      (t('Membres'), _maxMembers.text),
      (t('Premier tour'), formatShortDay(_startIso)),
    ]),
    const SizedBox(height: 14),
    Text(
      _payout.presidentCollects
          ? t(
              "Chaque membre paie sur votre numéro, puis vous remettez la somme à la personne dont c'est le tour. {notice}",
              {'notice': noCustodyNotice},
            )
          : t('Chaque membre paie directement le bénéficiaire du tour. {notice}', {'notice': noCustodyNotice}),
      style: TextStyle(fontSize: 14, color: Brand.muted),
    ),
  ];
}
