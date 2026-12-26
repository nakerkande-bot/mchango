import 'package:flutter/foundation.dart';

import 'api/api_client.dart';

/// Photos de profil (spec/photos.md) : la mienne, et celles des membres de mes tontines.
/// L'adresse d'une photo change avec la photo : ce qui est téléchargé une fois le reste.
class ProfilePhotos extends ChangeNotifier {
  ProfilePhotos(this._client);

  final ApiClient _client;
  final Map<String, Future<Uint8List>> _downloads = {};

  /// Adresse de ma photo ; null : pas de photo, ou pas encore su.
  String? mine;

  /// Le serveur a répondu que je n'ai pas de photo.
  bool missing = false;

  /// Motif, si l'équipe a retiré ma photo : no_face, not_you, offensive.
  String? removed;

  /// « Plus tard » : on ne redemande pas avant la prochaine ouverture.
  bool postponed = false;

  /// À chaque ouverture : ai-je une photo ? Sans réseau, on ne bloque personne.
  Future<void> loadMine() async {
    mine = removed = null;
    missing = postponed = false;
    try {
      final me = await _client.get('/me') as Map;
      mine = me['photo'] as String?;
      removed = me['photoRemoved'] as String?;
      missing = mine == null && me.containsKey('photo');
    } catch (_) {
      return;
    }
    notifyListeners();
  }

  void postpone() {
    postponed = true;
    notifyListeners();
  }

  Future<void> save(Uint8List bytes) async {
    final png = bytes.length > 1 && bytes[0] == 0x89 && bytes[1] == 0x50;
    final res = await _client.postBytes('/me/photo', bytes, png ? 'image/png' : 'image/jpeg') as Map;
    mine = res['photo'] as String;
    _downloads[mine!] = Future.value(bytes);
    missing = false;
    removed = null;
    notifyListeners();
  }

  Future<Uint8List> load(String url) => _downloads[url] ??= _client.getBytes(url).catchError((Object e) {
    // Un échec (réseau) ne reste pas : on réessaiera au prochain affichage
    _downloads.remove(url);
    throw e;
  });
}
