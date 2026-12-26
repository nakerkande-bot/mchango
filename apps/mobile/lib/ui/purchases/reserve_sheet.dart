import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import '../../api/purchases_api.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';
import 'purchase_widgets.dart';

/// Choisir sa quantité et confirmer. L'identifiant hors ligne est créé une fois : renvoyer
/// après une coupure réseau ne crée pas de seconde commande.
class ReserveSheet extends StatefulWidget {
  const ReserveSheet({super.key, required this.offer});

  final Offer offer;

  @override
  State<ReserveSheet> createState() => _ReserveSheetState();
}

class _ReserveSheetState extends State<ReserveSheet> {
  final _offlineId = uuidV4();
  int _quantity = 1;
  late final _name = TextEditingController();
  bool _nameFilled = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_nameFilled) return;
    _nameFilled = true;
    _name.text = Services.of(context).auth.fullName ?? '';
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _confirm() async {
    final name = _name.text.trim();
    if (name.isEmpty) {
      showInfo(context, t('Indiquez le nom pour le retrait.'));
      return;
    }
    await Services.of(context).purchases.reserve(
      offerId: widget.offer.id,
      quantity: _quantity,
      pickupName: name,
      offlineId: _offlineId,
    );
    if (mounted) Navigator.pop(context, true);
  }

  void _step(int delta) {
    HapticFeedback.selectionClick();
    setState(() => _quantity += delta);
  }

  @override
  Widget build(BuildContext context) {
    final o = widget.offer;
    return SingleChildScrollView(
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
                      t('Participer'),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    Text(
                      '${o.title} · ${o.unitLabel}',
                      style: TextStyle(color: Brand.muted),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: BoxDecoration(
              color: Brand.surface,
              borderRadius: BorderRadius.circular(20),
            ),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    IconButton.filledTonal(
                      key: const Key('qty_minus'),
                      iconSize: 26,
                      constraints: const BoxConstraints.tightFor(
                        width: 52,
                        height: 52,
                      ),
                      onPressed: _quantity > 1 ? () => _step(-1) : null,
                      icon: const Icon(AppIcons.minus),
                    ),
                    SizedBox(
                      width: 96,
                      child: Text(
                        '$_quantity',
                        key: const Key('qty_value'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 38,
                          fontWeight: FontWeight.w600,
                          color: Brand.green,
                        ),
                      ),
                    ),
                    IconButton.filled(
                      key: const Key('qty_plus'),
                      iconSize: 26,
                      style: IconButton.styleFrom(backgroundColor: Brand.green),
                      constraints: const BoxConstraints.tightFor(
                        width: 52,
                        height: 52,
                      ),
                      onPressed: _quantity < 1000 ? () => _step(1) : null,
                      icon: const Icon(AppIcons.plus),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  t('Total indicatif : {amount}', {
                    'amount': formatAmount(
                      _quantity * o.displayPriceMinor,
                      o.currency,
                    ),
                  }),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    fontSize: 16,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  t('Le prix final dépend du palier atteint à la date de fin.'),
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Brand.muted, fontSize: 14),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            key: const Key('pickup_name'),
            controller: _name,
            textCapitalization: TextCapitalization.words,
            textInputAction: TextInputAction.done,
            decoration: InputDecoration(
              labelText: t('Nom pour le retrait'),
              prefixIcon: const Icon(AppIcons.user),
            ),
          ),
          const SizedBox(height: 16),
          BusyButton(
            key: const Key('confirm_reservation'),
            label: t('Confirmer ma réservation'),
            icon: AppIcons.checkCircle,
            onPressed: _confirm,
          ),
        ],
      ),
    );
  }
}
