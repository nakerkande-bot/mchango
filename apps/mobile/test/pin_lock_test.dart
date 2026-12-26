import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:mchango/api/api_client.dart';
import 'package:mchango/auth/auth_repository.dart';
import 'package:mchango/storage/key_value_store.dart';

import 'fake_backend.dart';

/// Signer le règlement demande le PIN. Une pause (5 PIN faux) restée d'un ancien compte ne doit pas
/// bloquer un compte neuf, et une vraie pause doit être annoncée comme telle.
void main() {
  Future<(AuthRepository, MemoryKeyValueStore)> signedOutDevice() async {
    final backend = FakeBackend()
      ..on('POST', '/auth/register', (_, _) => {'userId': 'u-2', 'deviceId': 'd-2', 'accessToken': 'acces', 'expiresIn': 900});
    final store = MemoryKeyValueStore();
    final services = backend.services(store);
    await services.auth.load();
    return (services.auth, store);
  }

  test('un nouveau compte repart sans la pause d\'un ancien compte', () async {
    final (auth, store) = await signedOutDevice();
    // Restes d'essais ratés sur ce téléphone, avant de créer le compte
    store.data['pin_failures'] = '4';
    store.data['pin_locked_until'] = '${DateTime.now().add(const Duration(minutes: 4)).millisecondsSinceEpoch}';
    expect(await auth.lockRemaining(), isNotNull);

    await auth.register(otpToken: 'jeton', fullName: 'Maman Neema', pin: '482915');

    expect(await auth.lockRemaining(), isNull);
    expect(store.data['pin_failures'], '0');
    expect(await auth.confirmWithPin('482915'), isTrue, reason: 'le PIN choisi à l\'inscription signe');
    expect(await auth.confirmWithPin('111222'), isFalse);
  });

  test('cinq PIN faux : pause annoncée, même avec le bon PIN', () async {
    final (auth, _) = await signedOutDevice();
    await auth.register(otpToken: 'jeton', fullName: 'Maman Neema', pin: '482915');
    for (var i = 0; i < AuthRepository.maxPinFailures; i++) {
      expect(await auth.confirmWithPin('000999'), isFalse);
    }
    expect(await auth.lockRemaining(), isNotNull);
    expect(await auth.confirmWithPin('482915'), isFalse, reason: 'en pause, le bon PIN non plus ne passe pas');
  });

  /// Un téléphone inscrit puis verrouillé, face à un serveur qui répond [status] à l'ouverture.
  Future<(AuthRepository, MemoryKeyValueStore)> lockedAgainst(int status) async {
    final backend = FakeBackend()
      ..on('POST', '/auth/register', (_, _) => {'userId': 'u-2', 'deviceId': 'd-2', 'accessToken': 'acces', 'expiresIn': 900})
      ..on('POST', '/auth/challenge', (_, _) => {'nonce': 'n', 'expiresIn': 120})
      ..on('POST', '/auth/session', (_, _) => http.Response('{"message":"Refus."}', status));
    final store = MemoryKeyValueStore();
    final auth = backend.services(store).auth;
    await auth.load();
    await auth.register(otpToken: 'jeton', fullName: 'Maman Neema', pin: '482915');
    auth.lock();
    return (auth, store);
  }

  test('compte supprimé du serveur : le téléphone oublie tout, nom compris', () async {
    final (auth, store) = await lockedAgainst(401);
    await expectLater(auth.unlock('482915'), throwsA(isA<ApiException>()));
    expect(auth.status, AuthStatus.signedOut);
    expect(auth.fullName, isNull);
    expect(store.data.values, isNot(contains('Maman Neema')));
  });

  test('panne du serveur ou PIN faux : le compte reste sur le téléphone', () async {
    final (auth, store) = await lockedAgainst(503);
    await expectLater(auth.unlock('482915'), throwsA(isA<ApiException>()));
    expect(await auth.unlock('000999'), isFalse);
    expect(auth.status, AuthStatus.locked);
    expect(auth.fullName, 'Maman Neema');
    expect(store.data['device_id'], 'd-2');
  });

  group('deux comptes ouverts dans deux pages du même navigateur', () {
    /// Le président s'inscrit, puis Nana dans une autre page : le stockage ne garde que Nana.
    Future<(AuthRepository, AuthRepository, MemoryKeyValueStore, FakeBackend)> twoPages() async {
      final store = MemoryKeyValueStore();
      final backend = FakeBackend()
        ..on('POST', '/auth/register', (_, body) {
          final id = body['fullName'] == 'Nana' ? 'nana' : 'president';
          return {'userId': 'u-$id', 'deviceId': 'd-$id', 'accessToken': 'acces', 'expiresIn': 900};
        })
        ..on('POST', '/auth/challenge', (_, _) => {'nonce': 'n', 'expiresIn': 120})
        ..on('POST', '/auth/session', (_, _) => {'accessToken': 'neuf', 'expiresIn': 900});
      final president = backend.services(store).auth;
      await president.load();
      await president.register(otpToken: 'j', fullName: 'Président', pin: '482915');
      final nana = backend.services(store).auth;
      await nana.load();
      await nana.register(otpToken: 'j', fullName: 'Nana', pin: '739164');
      return (president, nana, store, backend);
    }

    test('chacun confirme avec son propre PIN, jamais avec celui de l\'autre', () async {
      final (president, nana, _, _) = await twoPages();
      expect(await president.confirmWithPin('482915'), isTrue);
      expect(await president.confirmWithPin('739164'), isFalse);
      expect(await nana.confirmWithPin('739164'), isTrue);
      expect(await nana.confirmWithPin('482915'), isFalse);
    });

    test('la session rouverte est celle du compte affiché', () async {
      final (president, _, _, backend) = await twoPages();
      president.lock();
      expect(await president.unlock('482915'), isTrue);
      expect(backend.bodiesOf('POST', '/auth/session').single['deviceId'], 'd-president');
      expect(president.userId, 'u-president');
    });

    test('se déconnecter dans une page n\'efface pas le compte de l\'autre', () async {
      final (president, nana, store, _) = await twoPages();
      await president.forgetDevice();
      expect(president.status, AuthStatus.signedOut);
      expect(store.data['device_id'], 'd-nana');
      expect(await nana.confirmWithPin('739164'), isTrue);
    });
  });
}
