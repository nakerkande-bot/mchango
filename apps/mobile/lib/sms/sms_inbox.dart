import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import 'operator_sms.dart';

enum SmsAccess {
  /// Web, iPhone : impossible de lire les SMS. On garde « Coller le SMS ».
  unavailable,
  denied,

  /// Refusé pour de bon : Android ne repose plus la question, il faut passer par les réglages.
  blocked,
  granted,
}

/// Un SMS de paiement trouvé sur le téléphone. Le texte n'est pas gardé.
class FoundSms {
  const FoundSms({required this.sms, required this.method, required this.receivedAt});

  final OperatorSms sms;

  /// mpesa, airtel, orange, ou null : l'expéditeur n'est pas reconnu.
  final String? method;
  final DateTime receivedAt;
}

/// SMS de paiement récents du téléphone, avec l'accord du membre (Android seulement ; `SmsReader.kt`).
class SmsInbox {
  static const _channel = MethodChannel('mchango/sms');

  Future<SmsAccess> access() async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return SmsAccess.unavailable;
    try {
      return await _channel.invokeMethod<bool>('granted') == true ? SmsAccess.granted : SmsAccess.denied;
    } on MissingPluginException {
      return SmsAccess.unavailable;
    }
  }

  Future<SmsAccess> request() async => switch (await _channel.invokeMethod<String>('request')) {
    'granted' => SmsAccess.granted,
    'blocked' => SmsAccess.blocked,
    _ => SmsAccess.denied,
  };

  Future<void> openSettings() => _channel.invokeMethod('settings');

  Future<List<FoundSms>> recent({int days = 3}) async {
    final rows = await _channel.invokeListMethod<Map<Object?, Object?>>('recent', {'days': days}) ?? const [];
    return [
      for (final r in rows)
        if (parseOperatorSms(r['body']! as String) case final sms? when sms.txId != null)
          FoundSms(
            sms: sms,
            method: methodOfSender(r['sender']! as String) ?? sms.method,
            receivedAt: DateTime.fromMillisecondsSinceEpoch(r['at']! as int),
          ),
    ];
  }
}

/// L'opérateur d'après le nom de l'expéditeur. Les noms exacts restent à vérifier avec de vrais SMS.
String? methodOfSender(String sender) {
  final s = sender.toLowerCase().replaceAll(RegExp('[^a-z]'), '');
  if (s.contains('mpesa') || s.contains('vodacom')) return 'mpesa';
  if (s.contains('airtel')) return 'airtel';
  if (s.contains('orange')) return 'orange';
  return null;
}

/// Les envois qui correspondent à ce que je dois payer : bon montant, et jamais un envoi à un autre numéro.
List<FoundSms> matchingSent(
  List<FoundSms> all, {
  required int amountMinor,
  required String currency,
  String? toPhone,
}) {
  final seen = <String>{};
  final to = toPhone == null ? null : lastNineDigits(toPhone);
  return [
    for (final f in all)
      if ((f.sms.kind == SmsKind.sent || f.sms.kind == SmsKind.unknown) &&
          f.sms.amountMinor == amountMinor &&
          f.sms.currency == currency &&
          !f.sms.isStale(DateTime.now()) &&
          (f.sms.phone == null || to == null || f.sms.phone == to) &&
          seen.add(f.sms.txId!))
        f,
  ];
}

/// Le SMS d'argent reçu qui porte ce numéro de transaction.
FoundSms? receivedWithId(List<FoundSms> all, String txReference) {
  final id = txReference.toUpperCase().replaceAll(' ', '');
  for (final f in all) {
    if (f.sms.txId == id && f.sms.kind != SmsKind.withdrawal && f.sms.kind != SmsKind.sent) return f;
  }
  return null;
}
