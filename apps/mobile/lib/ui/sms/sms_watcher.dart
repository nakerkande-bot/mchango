import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../sms/sms_inbox.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';

/// Cherche les SMS de paiement à l'ouverture, puis chaque fois que la personne revient dans l'app
/// (elle vient de payer avec son menu Mobile Money). Rien ne s'affiche là où c'est impossible (web, iPhone).
class SmsWatcher extends StatefulWidget {
  const SmsWatcher({super.key, required this.days, required this.why, required this.builder});

  final int days;

  /// À quoi servira la lecture : dit avant de demander l'accord.
  final String why;
  final Widget Function(BuildContext context, List<FoundSms> found, Future<void> Function() search) builder;

  @override
  State<SmsWatcher> createState() => _SmsWatcherState();
}

class _SmsWatcherState extends State<SmsWatcher> with WidgetsBindingObserver {
  SmsAccess _access = SmsAccess.unavailable;
  List<FoundSms>? _found;
  bool _started = false;

  SmsInbox get _inbox => Services.of(context).sms;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _search();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _search();
  }

  Future<void> _search() async {
    final inbox = _inbox;
    var access = await inbox.access();
    var found = <FoundSms>[];
    if (access == SmsAccess.granted) {
      // Une lecture ratée ne bloque pas la déclaration : il reste « Coller le SMS »
      try {
        found = await inbox.recent(days: widget.days);
      } catch (_) {
        access = SmsAccess.unavailable;
      }
    }
    if (!mounted) return;
    setState(() {
      // « blocked » n'est connu qu'après une demande : on le garde tant que l'accord n'est pas donné
      _access = access == SmsAccess.denied && _access == SmsAccess.blocked ? _access : access;
      _found = found;
    });
  }

  Future<void> _allow() async {
    final inbox = _inbox;
    if (_access == SmsAccess.blocked) return inbox.openSettings();
    final answer = await inbox.request();
    if (!mounted) return;
    if (answer == SmsAccess.granted) return _search();
    setState(() => _access = answer);
  }

  @override
  Widget build(BuildContext context) {
    if (_found == null || _access == SmsAccess.unavailable) return const SizedBox.shrink();
    if (_access == SmsAccess.granted) return widget.builder(context, _found!, _search);
    final privacy = t("Mchango lit seulement les SMS de paiement. Leur texte reste sur votre téléphone. Vous pouvez refuser.");
    final blocked = _access == SmsAccess.blocked;
    return SmsPanel(
      key: const Key('sms_allow'),
      title: widget.why,
      speech: '${widget.why}. $privacy',
      children: [
        Text(privacy),
        if (blocked) Text(t("Dans les réglages, touchez « Autorisations », puis « SMS », puis « Autoriser ».")),
        BusyButton(
          label: blocked ? t('Ouvrir les réglages') : t("Oui, j'autorise"),
          icon: AppIcons.check,
          onPressed: _allow,
        ),
      ],
    );
  }
}

/// Carte des SMS : grande icône, titre, bouton « Écouter » pour qui lit peu.
class SmsPanel extends StatelessWidget {
  const SmsPanel({super.key, required this.title, required this.speech, required this.children, this.good = false});

  final String title;
  final String speech;
  final List<Widget> children;
  final bool good;

  @override
  Widget build(BuildContext context) => Card(
    color: good ? Brand.mint : Brand.goldLight,
    margin: const EdgeInsets.symmetric(vertical: 8),
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          Row(
            children: [
              RoundIcon(
                good ? DuoIcons.sealCheck : DuoIcons.chatText,
                color: good ? Brand.green : Brand.goldDark,
                background: Colors.white,
              ),
              const SizedBox(width: 12),
              Expanded(child: Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
              ListenButton(text: () => spoken([speech])),
            ],
          ),
          ...children,
        ],
      ),
    ),
  );
}
