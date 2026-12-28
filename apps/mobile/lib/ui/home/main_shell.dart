import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../carnet/carnet_screen.dart';
import '../common.dart';
import '../cycles/to_verify_screen.dart';
import '../theme.dart';
import 'home_screen.dart';
import 'my_groups_screen.dart';
import 'profile_screen.dart';

/// Les cinq pages du menu, dans l'ordre.
enum HomeTab { home, groups, verify, carnet, me }

/// Après connexion : les cinq pages, et le menu toujours visible en bas.
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  /// Prévient le menu quand on revient d'un écran ouvert par-dessus.
  static final routes = RouteObserver<PageRoute<void>>();

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> with RouteAware {
  HomeTab _tab = HomeTab.home;

  /// Pages déjà ouvertes : elles gardent leur contenu et leur position.
  final _opened = {HomeTab.home};
  final _bells = {for (final t in HomeTab.values) t: RefreshBell()};

  /// Paiements qui attendent ma réponse (pastille du menu).
  int _waiting = 0;
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (ModalRoute.of(context) case final PageRoute<void> route) MainShell.routes.subscribe(this, route);
    if (_started) return;
    _started = true;
    _count();
  }

  @override
  void dispose() {
    MainShell.routes.unsubscribe(this);
    for (final b in _bells.values) {
      b.dispose();
    }
    super.dispose();
  }

  /// Retour d'un écran ouvert par-dessus : un paiement ou une tontine a pu changer.
  @override
  void didPopNext() {
    _bells[_tab]!.ring();
    if (_tab != HomeTab.verify) _count();
  }

  Future<void> _count() async {
    try {
      final payments = await Services.of(context).api.paymentsToVerify();
      if (mounted) setState(() => _waiting = payments.length);
    } catch (_) {
      // Sans réseau, la pastille garde son dernier nombre
    }
  }

  void _select(HomeTab tab) {
    final again = _opened.contains(tab);
    setState(() {
      _tab = tab;
      _opened.add(tab);
    });
    if (again) _bells[tab]!.ring();
    if (tab != HomeTab.verify) _count();
  }

  Widget _page(HomeTab tab) => switch (tab) {
    HomeTab.home => HomeScreen(refresh: _bells[tab], onTab: _select),
    HomeTab.groups => MyGroupsScreen(refresh: _bells[tab]),
    HomeTab.verify => ToVerifyScreen(
      refresh: _bells[tab],
      onCount: (n) {
        if (mounted && n != _waiting) setState(() => _waiting = n);
      },
    ),
    HomeTab.carnet => CarnetScreen(refresh: _bells[tab]),
    HomeTab.me => const ProfileScreen(),
  };

  @override
  Widget build(BuildContext context) => PopScope(
    // « Retour » ramène d'abord à l'accueil, puis quitte l'app
    canPop: _tab == HomeTab.home,
    onPopInvokedWithResult: (popped, _) {
      if (!popped) _select(HomeTab.home);
    },
    child: Scaffold(
      body: IndexedStack(
        index: _tab.index,
        children: [for (final tab in HomeTab.values) _opened.contains(tab) ? _page(tab) : const SizedBox.shrink()],
      ),
      bottomNavigationBar: _BottomMenu(selected: _tab, waiting: _waiting, onSelect: _select),
    ),
  );
}

class _BottomMenu extends StatelessWidget {
  const _BottomMenu({required this.selected, required this.waiting, required this.onSelect});

  final HomeTab selected;
  final int waiting;
  final ValueChanged<HomeTab> onSelect;

  @override
  Widget build(BuildContext context) {
    final items = {
      HomeTab.home: (AppIcons.house, AppIcons.houseFill, t('Accueil')),
      HomeTab.groups: (AppIcons.usersThree, AppIcons.usersThreeFill, t('Tontines')),
      HomeTab.verify: (AppIcons.sealCheck, AppIcons.sealCheckFill, t('À vérifier')),
      HomeTab.carnet: (AppIcons.receipt, AppIcons.receiptFill, t('Carnet')),
      HomeTab.me: (AppIcons.user, AppIcons.userFill, t('Moi')),
    };
    return DecoratedBox(
      decoration: BoxDecoration(
        color: Brand.surface,
        border: Border(top: BorderSide(color: Brand.outline)),
      ),
      child: Material(
        type: MaterialType.transparency,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final MapEntry(key: tab, value: (icon, filled, label)) in items.entries)
              Expanded(
                child: Semantics(
                  button: true,
                  selected: tab == selected,
                  label: tab == HomeTab.verify && waiting > 0
                      ? '$label, ${waiting == 1 ? t('1 paiement attend votre réponse') : t('{n} paiements attendent votre réponse', {'n': waiting})}'
                      : label,
                  excludeSemantics: true,
                  child: InkWell(
                    key: Key('tab_${tab.name}'),
                    onTap: () => onSelect(tab),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 9),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Badge(
                            isLabelVisible: tab == HomeTab.verify && waiting > 0,
                            label: Text('$waiting'),
                            backgroundColor: Brand.goldDark,
                            child: Icon(
                              tab == selected ? filled : icon,
                              size: 25,
                              color: tab == selected ? Brand.green : Brand.muted,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: tab == selected ? FontWeight.w700 : FontWeight.w500,
                              color: tab == selected ? Brand.green : Brand.muted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
