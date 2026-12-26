import 'package:material_ui/material_ui.dart';
import '../../api/purchases_api.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../sms/sent_sms.dart';
import '../theme.dart';

/// Ouvre une feuille d'action sur ma commande ; vrai si la commande a changé.
Future<bool> showOrderSheet(BuildContext context, Widget sheet) async =>
    await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => sheet,
    ) ??
    false;

class _SheetBody extends StatelessWidget {
  const _SheetBody({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(title, style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 16),
        ...children,
      ],
    ),
  );
}

/// Changer la quantité réservée, tant que l'offre est ouverte.
class QuantitySheet extends StatefulWidget {
  const QuantitySheet({super.key, required this.order});

  final PurchaseOrder order;

  @override
  State<QuantitySheet> createState() => _QuantitySheetState();
}

class _QuantitySheetState extends State<QuantitySheet> {
  late final _quantity = TextEditingController(text: '${widget.order.quantity}');

  @override
  void dispose() {
    _quantity.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final quantity = int.tryParse(_quantity.text.trim()) ?? 0;
    if (quantity < 1 || quantity > 1000) {
      showInfo(context, t('Entrez une quantité entre 1 et 1000.'));
      return;
    }
    await Services.of(context).purchases.updateOrder(widget.order.id, quantity: quantity);
    if (mounted) Navigator.pop(context, true);
  }

  @override
  Widget build(BuildContext context) => _SheetBody(
    title: t('Changer la quantité'),
    children: [
      TextField(
        key: const Key('order_quantity'),
        controller: _quantity,
        keyboardType: TextInputType.number,
        decoration: InputDecoration(labelText: t('Quantité'), suffixText: widget.order.unitLabel),
      ),
      const SizedBox(height: 16),
      BusyButton(key: const Key('save_quantity'), label: t('Changer la quantité'), onPressed: _save),
    ],
  );
}

/// « J'ai payé » : déclarer le paiement fait à la boutique. Mchango ne touche pas l'argent.
class DeclarePaymentSheet extends StatefulWidget {
  const DeclarePaymentSheet({super.key, required this.order});

  final PurchaseOrder order;

  @override
  State<DeclarePaymentSheet> createState() => _DeclarePaymentSheetState();
}

class _DeclarePaymentSheetState extends State<DeclarePaymentSheet> {
  String _method = 'cash';
  final _txRef = TextEditingController();

  @override
  void dispose() {
    _txRef.dispose();
    super.dispose();
  }

  Future<void> _declare() async {
    final ref = _txRef.text.trim();
    if (_method != 'cash' && ref.isEmpty) {
      showInfo(context, t('Saisissez le numéro de la transaction du mobile money.'));
      return;
    }
    await Services.of(context).purchases.declareOrderPayment(
      widget.order.id,
      method: _method,
      txReference: _method == 'cash' ? null : ref,
    );
    if (mounted) Navigator.pop(context, true);
  }

  @override
  Widget build(BuildContext context) {
    final o = widget.order;
    return _SheetBody(
      title: t('J\'ai payé'),
      children: [
        Text(
          '${o.merchantName} · ${formatAmount(o.amountDueMinor ?? 0, o.currency)}',
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
        ),
        const SizedBox(height: 6),
        Text(
          t('La boutique vérifie, puis confirme. Mchango ne touche pas l\'argent.'),
          style: TextStyle(color: Brand.muted),
        ),
        if (o.amountDueMinor != null)
          SentSms(
            amountMinor: o.amountDueMinor!,
            currency: o.currency,
            to: o.merchantName,
            onYes: (f) {
              setState(() {
                _method = f.method ?? 'other';
                _txRef.text = f.sms.txId!;
              });
              return _declare();
            },
          ),
        const SizedBox(height: 14),
        DropdownButtonFormField<String>(
          icon: const Icon(AppIcons.caretDown, size: 20),
          key: const Key('order_method'),
          initialValue: _method,
          decoration: InputDecoration(labelText: t('Moyen de paiement')),
          items: [
            for (final e in methodLabels.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
          ],
          onChanged: (v) => setState(() => _method = v ?? 'cash'),
        ),
        if (_method != 'cash') ...[
          const SizedBox(height: 8),
          TextField(
            key: const Key('order_txref'),
            controller: _txRef,
            textCapitalization: TextCapitalization.characters,
            decoration: InputDecoration(labelText: t('Numéro de la transaction')),
          ),
        ],
        const SizedBox(height: 16),
        BusyButton(key: const Key('declare_payment'), label: t('J\'ai payé'), icon: AppIcons.check, onPressed: _declare),
      ],
    );
  }
}
