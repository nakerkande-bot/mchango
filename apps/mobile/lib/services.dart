import 'package:flutter/widgets.dart';

import 'api/api_client.dart';
import 'api/mchango_api.dart';
import 'api/network_api.dart';
import 'api/purchases_api.dart';
import 'auth/auth_repository.dart';
import 'auth/biometric.dart';
import 'profile_photos.dart';
import 'sms/sms_inbox.dart';
import 'storage/key_value_store.dart';
import 'voice/speaker.dart';

class AppServices {
  AppServices({required this.client, required this.store, BiometricGate? biometric, Speaker? speaker, SmsInbox? sms})
    : speaker = speaker ?? DeviceSpeaker(),
      sms = sms ?? SmsInbox(),
      api = MchangoApi(client),
      purchases = PurchasesApi(client),
      network = NetworkApi(client),
      photos = ProfilePhotos(client),
      auth =AuthRepository(client, store, biometric ?? DeviceBiometricGate());

  final ApiClient client;
  final KeyValueStore store;
  final MchangoApi api;

  /// Achats groupés (spec/achats.md).
  final PurchasesApi purchases;

  /// Tontines connectées (spec/reseau.md).
  final NetworkApi network;
  final AuthRepository auth;

  /// Photos de profil (spec/photos.md).
  final ProfilePhotos photos;

  /// Lecture à voix haute (bouton « Écouter »).
  final Speaker speaker;

  /// SMS de paiement du téléphone, avec l'accord du membre (spec/cycles.md).
  final SmsInbox sms;
}

/// Donne accès aux services partout dans l'arbre : `Services.of(context)`.
class Services extends InheritedWidget {
  const Services({super.key, required this.services, required super.child});

  final AppServices services;

  static AppServices of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<Services>()!.services;

  @override
  bool updateShouldNotify(Services oldWidget) => services != oldWidget.services;
}
