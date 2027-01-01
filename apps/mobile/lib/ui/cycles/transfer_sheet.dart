import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../util/format.dart';
import '../sms/sent_sms.dart';

/// Comment la somme a été payée : mobile money (avec le numéro du SMS) ou en main. Rend le moyen et l'ID.
/// Sert à la part du président et à la remise du président qui collecte.
class TransferSheet extends StatefulWidget {
  const TransferSheet({
    super.key,
    required this.title,
    required this.to,
    this.toPhone,
    required this.amountMinor,
    required this.currency,
    required this.submit,
  });

  final String title;

  /// Nom de celui ou celle qui reçoit.
  final String to;
  final String? toPhone;
  final int amountMinor;
  final String currency;
  final String submit;

  @override
  State<TransferSheet> createState() => _TransferSheetState();
}

class _TransferSheetState extends State<TransferSheet> {
  String _method = 'mpesa';
  final _tx = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _tx.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(widget.title, style: Theme.of(context).textTheme.titleMedium),
        SentSms(
          amountMinor: widget.amountMinor,
          currency: widget.currency,
          to: widget.to,
          toPhone: widget.toPhone,
          onYes: (f) async => Navigator.pop(context, (f.method ?? 'other', f.sms.txId)),
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final m in ['mpesa', 'airtel', 'orange', 'cash'])
              ChoiceChip(
                key: Key('transfer_method_$m'),
                label: Text(methodLabels[m] ?? m),
                selected: _method == m,
                onSelected: (_) => setState(() => _method = m),
              ),
          ],
        ),
        if (_method != 'cash') ...[
          const SizedBox(height: 12),
          TextField(
            key: const Key('transfer_tx'),
            controller: _tx,
            textCapitalization: TextCapitalization.characters,
            decoration: InputDecoration(labelText: t('Numéro de la transaction'), errorText: _error),
          ),
        ],
        const SizedBox(height: 16),
        FilledButton(
          key: const Key('send_transfer'),
          onPressed: () {
            if (_method != 'cash' && _tx.text.trim().length < 5) {
              setState(() => _error = t("Entrez le numéro de la transaction reçu par SMS."));
              return;
            }
            Navigator.pop(context, (_method, _method == 'cash' ? null : _tx.text.trim()));
          },
          child: Text(widget.submit),
        ),
      ],
    ),
  );
}
