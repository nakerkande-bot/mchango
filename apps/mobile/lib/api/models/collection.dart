import 'json.dart';

/// Nouveau numéro proposé par le président après une perte, en attente d'accords.
class CollectionProposal {
  CollectionProposal.fromJson(Json j)
    : id = j['id'] as String,
      // Pas encore en service : sans `id`, on ne peut pas dire avoir payé dessus
      account = CollectionAccount(
        operator: j['operator'] as String,
        phone: j['phone'] as String,
        holderName: j['holderName'] as String?,
      ),
      accepted = j['accepted'] as int,
      needed = j['needed'] as int,
      myDecision = j['myDecision'] as String?;

  final String id;
  final CollectionAccount account;
  final int accepted;
  final int needed;

  /// accept, refuse, ou null : pas encore répondu (toujours null pour le président).
  final String? myDecision;
}

/// Numéro Mobile Money du président, où les membres paient quand c'est lui qui collecte.
class CollectionAccount {
  const CollectionAccount({this.id, this.acceptedByMe, required this.operator, required this.phone, this.holderName});

  factory CollectionAccount.fromJson(Json j) => CollectionAccount(
    id: j['id'] as String?,
    acceptedByMe: j['acceptedByMe'] as bool?,
    operator: j['operator'] as String,
    phone: j['phone'] as String,
    holderName: j['holderName'] as String?,
  );

  static List<CollectionAccount> listFrom(Object? json) => [
    for (final a in (json as List? ?? const [])) CollectionAccount.fromJson(a as Json),
  ];

  /// Absent de l'aperçu, et d'un numéro que le président est en train de donner.
  final String? id;

  /// false : numéro de remplacement que je n'ai pas accepté. null : numéro d'origine.
  final bool? acceptedByMe;

  final String operator;

  /// Masqué dans l'aperçu, avant de rejoindre.
  final String phone;

  /// Nom inscrit sur le compte ; absent de l'aperçu.
  final String? holderName;

  Json toJson() => {'operator': operator, 'phone': phone, 'holderName': holderName};
}
