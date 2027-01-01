/// Le ou les numéros du président, quand c'est lui qui collecte (spec/president-collecteur.md).
/// Le serveur revérifie tout : ici, on dit au président quoi corriger, sous sa saisie.
library;

import '../api/models.dart';

const collectionOperators = ['mpesa', 'airtel', 'orange', 'other'];

/// « 0990000001 », « 243 99… » → « +243990000001 », comme le serveur ; null si ce n'est pas un mobile valide.
String? normalizePhone(String input) {
  final found = RegExp(r'^(?:\+243|00243|243|0)?([89]\d{8})$').firstMatch(input.replaceAll(RegExp(r'[\s.\-()]'), ''));
  return found == null ? null : '+243${found[1]}';
}

/// Le numéro du président payé, d'après le SMS : celui que la personne a choisi, sinon le seul du même
/// opérateur, sinon le seul qui existe. null : c'est à elle de le dire.
CollectionAccount? accountPaid(List<CollectionAccount> accounts, String? chosen, String? operator) {
  final same = accounts.where((a) => a.operator == operator).toList();
  return accounts.where((a) => a.id == chosen).firstOrNull ??
      (same.length == 1
          ? same.single
          : accounts.length == 1
          ? accounts.single
          : null);
}
