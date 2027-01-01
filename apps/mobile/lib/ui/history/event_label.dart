import 'dart:convert';

import '../../l10n/l10n.dart';
import '../../util/format.dart';

/// Phrase lisible pour un événement du journal. [actor] : nom de l'auteur, ou « Mchango ».
String describeEvent(String action, String payloadJson, String actor) {
  final p = _decode(payloadJson);
  String? s(String key) => p[key]?.toString();
  final a = {'actor': actor};

  switch (action) {
    case 'groups.insert':
      return t('{actor} a créé la tontine « {name} »', {...a, 'name': s('name')});
    case 'groups.update':
      return switch (s('status')) {
        'active' => t('{actor} a démarré la tontine', a),
        'closed' => t('La tontine est terminée : tous les tours sont payés'),
        _ => t('{actor} a modifié la tontine', a),
      };
    case 'group.relaunched':
      return t('{actor} a relancé la tontine pour un nouveau cycle', a);
    case 'memberships.insert':
      // Repris du cycle précédent par le président : pas encore d'accord du membre
      if (s('rules_accepted_at') == null) return t('Un membre du cycle précédent est repris');
      return s('role') == 'president' ? t('{actor} est président(e)', a) : t('{actor} a rejoint la tontine', a);
    case 'memberships.update':
      if (s('status') == 'left') return t('{actor} a quitté la tontine', a);
      if (s('status') == 'removed') return t('{actor} a retiré un membre de la tontine', a);
      return s('turn_order') == null
          ? t('Ordre des tours effacé')
          : t('Un membre reçoit au tour {n}', {'n': s('turn_order')});
    case 'group.invitation_created':
      return t("{actor} a créé un code d'invitation", a);
    case 'network.visibility':
      return p['visible'] == true
          ? t('{actor} a rendu la tontine visible des autres présidents', a)
          : t('{actor} a caché la tontine aux autres présidents', a);
    case 'network.link_requested':
      return t('{actor} a demandé la connexion entre cette tontine et « {name} »', {...a, 'name': s('tontine')});
    case 'network.link_accepted':
      return t('Tontine connectée à « {name} »', {'name': s('tontine')});
    case 'network.link_declined' || 'network.link_cancelled':
      return t('Demande de connexion avec « {name} » sans suite', {'name': s('tontine')});
    case 'network.link_ended':
      return t('Fin de la connexion avec « {name} »', {'name': s('tontine')});
    case 'network.offer_proposed':
      return t('{actor} a proposé un achat à une tontine connectée (« {name} »)', {...a, 'name': s('tontine')});
    case 'group.turn_order_set':
      return s('mode') == 'draw'
          ? t('{actor} a lancé le tirage au sort (graine {seed}…)', {...a, 'seed': s('seed')?.substring(0, 12)})
          : t("{actor} a fixé l'ordre des tours", a);
    case 'staff.member_removed':
      return t('Retrait de {name}. Motif : « {reason} »', {'name': s('member_name'), 'reason': s('reason')});
    case 'cycles.insert':
      return t('Tour {n} prévu le {date}', {'n': s('cycle_number'), 'date': formatDate(s('due_date') ?? '----')});
    case 'cycles.update':
      return t('Tour {n} : {status}', {'n': s('cycle_number'), 'status': cycleStatusLabels[s('status')] ?? s('status')});
    case 'contributions.insert':
      final method = methodLabels[s('method')] ?? s('method');
      return s('tx_reference') != null
          ? t('{actor} a déclaré un paiement de {amount} ({method}, ID {tx})', {
              ...a,
              'amount': _amount(p),
              'method': method,
              'tx': s('tx_reference'),
            })
          : t('{actor} a déclaré un paiement de {amount} ({method})', {...a, 'amount': _amount(p), 'method': method});
    case 'contributions.update':
      return switch (s('status')) {
        'confirmed' => t('Paiement confirmé (reçu {number})', {
          'number': 'MCH-${(s('receipt_number') ?? '').padLeft(8, '0')}',
        }),
        'disputed' => t('Paiement contesté'),
        'rejected' => t('Paiement rejeté'),
        _ => t('Paiement mis à jour'),
      };
    case 'confirmations.insert':
      return switch (s('decision')) {
        'confirm' => t('{actor} a confirmé avoir reçu le paiement', a),
        'witness' => t('{actor} a témoigné de la remise en espèces', a),
        'validate' => t('{actor} a validé le paiement', a),
        'dispute' => t('{actor} a contesté : « {note} »', {...a, 'note': s('note')}),
        _ => t('{actor} a répondu à une déclaration', a),
      };
    case 'collection_accounts.insert':
      return t('Numéro du président pour recevoir les paiements : {method}, {phone}', _number(s));
    case 'collection_accounts.update':
      return s('status') == 'lost'
          ? t('Numéro du président déclaré perdu : {method}, {phone}', _number(s))
          : t('Numéro du président retiré : {method}, {phone}', _number(s));
    case 'collection_account_proposals.insert':
      return t('{actor} a proposé un nouveau numéro : {method}, {phone}', {...a, ..._number(s)});
    case 'collection_account_proposals.update':
      return s('status') == 'accepted'
          ? t('Nouveau numéro accepté par la majorité')
          : t('Nouveau numéro refusé : la proposition est annulée');
    case 'collection_account_votes.insert':
      return p['accepted'] == true
          ? t('{actor} a accepté le nouveau numéro', a)
          : t('{actor} a refusé le nouveau numéro', a);
    case 'remittances.insert':
      return t('{actor} a déclaré avoir remis la somme au bénéficiaire ({method})', {
        ...a,
        'method': [methodLabels[s('method')] ?? s('method'), if (s('tx_reference') != null) 'ID ${s('tx_reference')}'].join(', '),
      });
    case 'remittances.update':
      if (s('status') == 'confirmed' && s('receipt_number') != null) {
        return t('{actor} a confirmé avoir reçu la somme de son tour (reçu MCH-{number})', {
          ...a,
          'number': s('receipt_number')!.padLeft(8, '0'),
        });
      }
      return s('status') == 'confirmed'
          ? t('{actor} a confirmé avoir reçu la somme de son tour', a)
          : t('{actor} a contesté la remise : « {note} »', {...a, 'note': s('note')});
    case 'disputes.insert':
      return t('Litige ouvert');
    case 'disputes.update':
      // Un avis de l'équipe ne ferme pas le litige
      return s('status') == 'open' ? t('Litige mis à jour') : t('Litige clos');
    case 'staff.dispute_note':
      return t("Avis de l'équipe Mchango sur le litige : « {note} »", {'note': s('note')});
    default:
      return '$actor : $action';
  }
}

/// Un numéro du président ; le serveur le masque dans le journal.
Map<String, Object?> _number(String? Function(String) s) => {
  'method': methodLabels[s('operator')] ?? s('operator'),
  'phone': s('phone'),
};

String _amount(Map<String, dynamic> p) {
  final minor = int.tryParse(p['amount_minor']?.toString() ?? '');
  // La devise n'est pas dans la ligne de cotisation : on affiche le montant brut
  return minor == null ? '?' : '$minor';
}

Map<String, dynamic> _decode(String json) {
  try {
    final v = jsonDecode(json);
    return v is Map<String, dynamic> ? v : const {};
  } catch (_) {
    return const {};
  }
}
