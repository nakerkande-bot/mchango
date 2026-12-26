import 'package:material_ui/material_ui.dart';

import '../../api/purchases_api.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../sms/received_sms.dart';
import '../theme.dart';
import 'purchase_widgets.dart';

/// Une commande au comptoir : encaisser (espèces ou mobile money), puis remettre le produit
/// contre le code que montre le client.
class CounterSheet extends StatefulWidget {
  const CounterSheet({
    super.key,
    required this.merchantId,
    required this.order,
    required this.typedCode,
  });

  final String merchantId;
  final MerchantOrder order;
  final String typedCode;

  @override
  State<CounterSheet> createState() => _CounterSheetState();
}

class _CounterSheetState extends State<CounterSheet> {
  late MerchantOrder _order = widget.order;
  String _method = 'cash';
  final _txRef = TextEditingController();
  late final _code = TextEditingController(text: widget.typedCode);

  @override
  void dispose() {
    _txRef.dispose();
    _code.dispose();
    super.dispose();
  }

  /// Le client a déjà déclaré : on vérifie et on confirme ce qu'il a déclaré.
  bool get _declared => _order.paymentStatus == 'declared';

  Future<void> _pay() async {
    final ref = _txRef.text.trim();
    if (!_declared && _method != 'cash' && ref.isEmpty) {
      showInfo(
        context,
        t('Saisissez le numéro de la transaction du mobile money.'),
      );
      return;
    }
    final updated = await Services.of(context).purchases.confirmPayment(
      widget.merchantId,
      _order.id,
      method: _declared ? _order.paymentMethod ?? 'cash' : _method,
      txReference: _declared
          ? _order.paymentTxReference
          : (_method == 'cash' ? null : ref),
    );
    setState(() => _order = updated);
  }

  Future<void> _handOver() async {
    await Services.of(context).purchases
        .confirmPickup(widget.merchantId, _order.id, _code.text.trim());
    if (mounted) {
      Navigator.pop(context, true);
      showInfo(context, t('Produit remis. Merci !'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final o = _order;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) Navigator.pop(context, o.status != widget.order.status);
      },
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          20,
          0,
          20,
          20 + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                ProductThumb(o.title, size: 48),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        o.pickupName,
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      Text(
                        '${o.title} · ${o.quantity} ${o.unitLabel}',
                        style: TextStyle(color: Brand.muted),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Brand.surface,
                borderRadius: BorderRadius.circular(16),
              ),
              child: InfoRow(
                t('Montant'),
                formatAmount(o.amountDueMinor, o.currency),
                icon: AppIcons.money,
              ),
            ),
            if (o.status == 'ready') ...[
              if (_declared) ...[
                const SizedBox(height: 8),
                Text(
                  t('Le client dit avoir payé : vérifiez avant de confirmer.'),
                  style: const TextStyle(
                    color: Brand.warning,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  [
                    methodLabels[o.paymentMethod] ?? '',
                    ?o.paymentTxReference,
                  ].join(' · '),
                  key: const Key('declared_payment'),
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 16,
                  ),
                ),
                if (o.paymentTxReference != null)
                  ReceivedSms(
                    txReference: o.paymentTxReference!,
                    amountMinor: o.amountDueMinor,
                    currency: o.currency,
                  ),
              ] else ...[
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  icon: const Icon(AppIcons.caretDown, size: 20),
                  key: const Key('counter_method'),
                  initialValue: _method,
                  decoration: InputDecoration(
                    labelText: t('Moyen de paiement'),
                  ),
                  items: [
                    for (final e in methodLabels.entries)
                      DropdownMenuItem(value: e.key, child: Text(e.value)),
                  ],
                  onChanged: (v) => setState(() => _method = v ?? 'cash'),
                ),
                if (_method != 'cash') ...[
                  const SizedBox(height: 8),
                  TextField(
                    key: const Key('counter_txref'),
                    controller: _txRef,
                    textCapitalization: TextCapitalization.characters,
                    decoration: InputDecoration(
                      labelText: t('Numéro de la transaction'),
                    ),
                  ),
                ],
              ],
              const SizedBox(height: 16),
              BusyButton(
                key: const Key('confirm_payment'),
                label: t('J\'ai reçu {amount}', {
                  'amount': formatAmount(o.amountDueMinor, o.currency),
                }),
                icon: AppIcons.check,
                onPressed: _pay,
              ),
            ] else ...[
              Row(
                children: [
                  const Icon(
                    AppIcons.checkCircleFill,
                    color: Brand.success,
                    size: 20,
                  ),
                  const SizedBox(width: 8),
                  Text(
                    t('Paiement confirmé.'),
                    style: const TextStyle(
                      color: Brand.success,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                key: const Key('handover_code'),
                controller: _code,
                textCapitalization: TextCapitalization.characters,
                decoration: InputDecoration(
                  labelText: t('Code montré par le client'),
                ),
              ),
              const SizedBox(height: 16),
              BusyButton(
                key: const Key('confirm_pickup'),
                label: t('Remettre le produit'),
                icon: AppIcons.package,
                onPressed: _handOver,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
