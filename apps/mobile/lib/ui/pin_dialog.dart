import 'package:material_ui/material_ui.dart';

import '../l10n/l10n.dart';
import '../services.dart';
import 'app_icons.dart';
import 'common.dart';
import 'theme.dart';

/// Une action grave, confirmée par le PIN (ou l'empreinte) vérifié sur le téléphone. [action] part
/// seulement après ; une erreur reste dans la boîte. Renvoie true si c'est fait.
Future<bool> confirmWithPinDialog(
  BuildContext context, {
  required String title,
  required String text,
  required String label,
  required Future<void> Function() action,
}) async =>
    await showDialog<bool>(
      context: context,
      builder: (_) => _PinDialog(title: title, text: text, label: label, action: action),
    ) ??
    false;

class _PinDialog extends StatefulWidget {
  const _PinDialog({required this.title, required this.text, required this.label, required this.action});

  final String title;
  final String text;
  final String label;
  final Future<void> Function() action;

  @override
  State<_PinDialog> createState() => _PinDialogState();
}

class _PinDialogState extends State<_PinDialog> {
  final _pin = TextEditingController();
  bool _biometric = false;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final auth = Services.of(context).auth;
      final ok = await auth.biometricEnabled() && await auth.biometricAvailable();
      if (mounted) setState(() => _biometric = ok);
    });
  }

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  Future<void> _confirm({required bool withBiometric}) async {
    final auth = Services.of(context).auth;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final ok = withBiometric ? await auth.confirmWithBiometric(widget.title) : await auth.confirmWithPin(_pin.text);
      if (!ok) {
        _pin.clear();
        // Après trop d'essais ratés, le PIN est mis en pause : on le dit, au lieu de « PIN incorrect »
        final wait = await auth.lockRemaining();
        _error = wait != null
            ? t("Trop d'essais. Réessayez dans {n} minute(s).", {'n': wait.inMinutes + 1})
            : withBiometric
            ? t('Empreinte non reconnue.')
            : t('PIN incorrect.');
        return;
      }
      await widget.action();
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      _error = errorMessage(e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.title),
    scrollable: true,
    content: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(widget.text),
        const SizedBox(height: 12),
        PinField(key: const Key('confirm_pin'), controller: _pin, label: t('Confirmez avec votre PIN')),
        if (_error != null) ...[
          const SizedBox(height: 6),
          Text(_error!, style: const TextStyle(color: Brand.danger)),
        ],
      ],
    ),
    actions: [
      TextButton(onPressed: _busy ? null : () => Navigator.pop(context, false), child: Text(t('Annuler'))),
      if (_biometric)
        IconButton(
          tooltip: t('Utiliser mon empreinte'),
          onPressed: _busy ? null : () => _confirm(withBiometric: true),
          icon: const Icon(AppIcons.fingerprint),
        ),
      FilledButton(
        key: const Key('confirm_action'),
        style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
        onPressed: _busy ? null : () => _confirm(withBiometric: false),
        child: Text(widget.label),
      ),
    ],
  );
}
