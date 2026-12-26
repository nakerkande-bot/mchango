import 'package:material_ui/material_ui.dart';
import '../../api/purchases_api.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';
import 'purchase_widgets.dart';
import 'counter_sheet.dart';
import 'merchant_offers_tab.dart';

/// Espace boutique : au comptoir, retrouver une commande par son code, encaisser, remettre.
/// Et publier ses offres.
class MerchantScreen extends StatelessWidget {
  const MerchantScreen({super.key, required this.merchant});

  final Merchant merchant;

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: Text(merchant.name),
          bottom: TabBar(
            labelColor: Brand.green,
            unselectedLabelColor: Brand.muted,
            indicatorColor: Brand.green,
            indicatorWeight: 3,
            dividerColor: Brand.outline,
            labelStyle: const TextStyle(fontWeight: FontWeight.w600),
            tabs: [
              Tab(key: const Key('tab_counter'), text: t('Comptoir')),
              Tab(key: const Key('tab_offers'), text: t('Mes offres')),
            ],
          ),
        ),
        body: TabBarView(
          children: [
            _CounterTab(merchant: merchant),
            MerchantOffersTab(merchant: merchant),
          ],
        ),
      ),
    );
  }
}

class _CounterTab extends StatefulWidget {
  const _CounterTab({required this.merchant});

  final Merchant merchant;

  @override
  State<_CounterTab> createState() => _CounterTabState();
}

class _CounterTabState extends State<_CounterTab> {
  final _code = TextEditingController();
  int _version = 0;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _openOrder(MerchantOrder order) async {
    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => CounterSheet(
        merchantId: widget.merchant.id,
        order: order,
        typedCode: _code.text.trim(),
      ),
    );
    if (changed == true && mounted) {
      _code.clear();
      setState(() => _version++);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = Services.of(context).purchases;
    return Loader<List<MerchantOrder>>(
      key: ValueKey(_version),
      load: () => api.merchantOrders(widget.merchant.id),
      builder: (context, orders, reload) => ListenableBuilder(
        listenable: _code,
        builder: (context, _) {
          final typed = _code.text.trim().toUpperCase();
          final shown = typed.isEmpty
              ? orders
              : orders
                    .where(
                      (o) =>
                          o.pickupCode.toUpperCase().contains(typed) ||
                          o.pickupName.toUpperCase().contains(typed),
                    )
                    .toList();
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              children: [
                TextField(
                  key: const Key('counter_code'),
                  controller: _code,
                  textCapitalization: TextCapitalization.characters,
                  decoration: InputDecoration(
                    labelText: t('Code de retrait ou nom du client'),
                    prefixIcon: const Icon(AppIcons.magnifyingGlass),
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  t("Commandes à encaisser ou à remettre : {n}", {
                    'n': orders.length,
                  }),
                  style: TextStyle(color: Brand.muted),
                ),
                const SizedBox(height: 8),
                for (final o in shown)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: Brand.outline),
                    ),
                    child: Material(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      clipBehavior: Clip.antiAlias,
                      child: ListTile(
                        key: Key('counter_${o.id}'),
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 6,
                        ),
                        leading: ProductThumb(o.title, size: 46),
                        title: Text(
                          '${o.pickupCode} · ${o.pickupName}',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        subtitle: Text(
                          '${o.title} · ${o.quantity} ${o.unitLabel} · ${formatAmount(o.amountDueMinor, o.currency)}',
                        ),
                        trailing: StatusPill(
                          o.status == 'paid' ? t('Payée') : t('À encaisser'),
                          color: o.status == 'paid'
                              ? Brand.green
                              : Brand.goldDark,
                          background: o.status == 'paid'
                              ? Brand.mint
                              : Brand.goldLight,
                        ),
                        onTap: () => _openOrder(o),
                      ),
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}
