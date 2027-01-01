import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../profile/person_card.dart';
import '../sms/received_sms.dart';
import '../theme.dart';
import 'payee_number.dart';
import 'payment_checks.dart';
import 'transfer_sheet.dart';

/// La somme que le président remet à la personne dont c'est le tour. Tout le groupe voit où elle en
/// est ; seul le président dit « J'ai remis », seul le bénéficiaire dit « J'ai reçu » (spec/president-collecteur.md).
class RemittanceCard extends StatefulWidget {
  const RemittanceCard({
    super.key,
    required this.group,
    required this.cycle,
    required this.remittance,
    required this.onChanged,
    required this.onReceipt,
  });

  final Group group;
  final CycleDetail cycle;
  final Remittance remittance;
  final VoidCallback onChanged;

  /// Ouvre le reçu de la remise confirmée.
  final ValueChanged<String> onReceipt;

  @override
  State<RemittanceCard> createState() => _RemittanceCardState();
}

class _RemittanceCardState extends State<RemittanceCard> {
  /// Gardé d'un essai à l'autre : un renvoi ne crée pas de doublon.
  final String _offlineId = uuidV4();

  Group get g => widget.group;
  CycleDetail get cycle => widget.cycle;
  Remittance get r => widget.remittance;

  Member? get _to => g.member(cycle.beneficiaryMembershipId);
  String get _name => _to?.fullName ?? '';
  String get _president => g.member(r.presidentMembershipId)?.fullName ?? t('le président');
  String get _sum => formatAmount(r.amountMinor, g.currency);
  bool get _iGive => cycle.myMembershipId == r.presidentMembershipId;
  bool get _iReceive => cycle.iAmBeneficiary;

  Future<void> _give() async {
    final api = Services.of(context).api;
    final given = await showModalBottomSheet<(String, String?)>(
      context: context,
      isScrollControlled: true,
      builder: (_) => TransferSheet(
        title: t('Remise à {name}', {'name': _name}),
        to: _name,
        toPhone: _to?.phone,
        amountMinor: r.amountMinor,
        currency: g.currency,
        submit: t("J'ai remis {amount}", {'amount': _sum}),
      ),
    );
    if (given == null) return;
    await api.declareRemittance(g.id, cycle.cycleNumber, method: given.$1, txReference: given.$2, offlineId: _offlineId);
    if (mounted) showInfo(context, t('Remise déclarée. {name} doit maintenant confirmer.', {'name': _name}));
    widget.onChanged();
  }

  Future<void> _answer(String decision) async {
    final api = Services.of(context).api;
    final note = decision == 'dispute' ? await askReason(context) : null;
    if (decision == 'dispute' && note == null) return;
    await api.decideRemittance(r.payment!.id, decision, note: note);
    if (mounted) {
      showInfo(
        context,
        decision == 'confirm'
            ? t('Merci. Vous avez reçu la somme : le tour est terminé.')
            : t('Contestation enregistrée. Le groupe la voit.'),
      );
    }
    widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final p = r.payment;
    final look = contributionStatusStyles[switch (r.status) {
      'waiting' || 'ready' => 'expected',
      final s => s,
    }]!;
    return PersonCard(
      key: const Key('remittance_card'),
      name: _name,
      photo: _to?.photo,
      title: _iReceive ? t('Remise à {name} (vous)', {'name': _name}) : t('Remise à {name}', {'name': _name}),
      ring: switch (r.status) {
        'confirmed' => 100,
        'declared' || 'disputed' => 50,
        _ => null,
      },
      color: look.color,
      track: look.background,
      details: [
        _sum,
        if (p != null) [methodLabels[p.method] ?? p.method, if (p.txReference != null) 'ID ${p.txReference}'].join(' · '),
      ],
      pill: StatusPill(_status, icon: look.icon, color: look.color, background: look.background),
      trailing: r.status == 'confirmed'
          ? IconButton(
              key: const Key('remittance_receipt'),
              tooltip: t('Reçu'),
              style: roundIconStyle,
              icon: const Icon(AppIcons.receipt),
              onPressed: () => widget.onReceipt(p!.id),
            )
          : null,
      children: switch (r.status) {
        'waiting' => _waiting(),
        'ready' || 'late' => _toGive(),
        'declared' || 'disputed' => _toAnswer(p!),
        _ => const [],
      },
    );
  }

  /// Le statut, écrit : « pas encore », « déclarée le… », « confirmée le… ».
  String get _status => switch (r.status) {
    'ready' => t('À remettre'),
    'late' => t('Remise en retard'),
    'declared' => t('Déclarée le {date}', {'date': formatDateTime(r.payment!.declaredAt)}),
    'disputed' => t('Problème signalé'),
    'confirmed' => t('Confirmée le {date}', {'date': formatDateTime(r.payment!.decidedAt!)}),
    _ => t('Pas encore'),
  };

  /// Les paiements ne sont pas tous confirmés : un nombre de paiements, jamais un solde.
  List<Widget> _waiting() {
    final total = cycle.payers.length;
    final paid = cycle.payers.where((p) => p.status == 'confirmed').length;
    // Travailleurs : on ne compte pas ce que je n'ai pas le droit de voir
    final hidden = cycle.payers.any((p) => p.status == 'private');
    if (cycle.status == 'upcoming' && !hidden && paid == total) {
      return [Text(t('La remise se fera quand le tour précédent sera terminé.'))];
    }
    return [
      if (!hidden) Text(t('Paiements reçus : {done} sur {total}', {'done': paid, 'total': total})),
      Text(
        _iGive
            ? t('Attendez que tous les paiements soient confirmés, puis remettez toute la somme à {name}.', {'name': _name})
            : t('{name} remettra toute la somme quand tous les paiements seront confirmés.', {'name': _president}),
      ),
    ];
  }

  List<Widget> _toGive() => [
    if (r.late)
      Text(
        t("Tous les paiements sont confirmés depuis le {date}, et la somme n'est pas encore remise.", {
          'date': formatDateTime(r.readySince!),
        }),
        style: const TextStyle(color: Brand.warning, fontWeight: FontWeight.w600),
      )
    else if (!_iGive)
      Text(t('Tous les paiements sont confirmés. {name} doit maintenant remettre la somme.', {'name': _president})),
    if (_iGive) ...[
      Text(
        t('Remettez {amount} à {name}, en une seule fois. Votre part est comprise dans cette somme.', {
          'amount': _sum,
          'name': _name,
        }),
      ),
      if (_to?.phone case final phone?) PayeeNumber(phone),
      BusyButton(
        key: const Key('give_remittance'),
        label: t("J'ai remis {amount}", {'amount': _sum}),
        icon: AppIcons.check,
        onPressed: _give,
      ),
    ],
  ];

  List<Widget> _toAnswer(RemittancePayment p) => [
    if (p.status == 'disputed') ...[
      if (p.note != null) Text('« ${p.note} »', style: const TextStyle(fontStyle: FontStyle.italic)),
      if (!_iReceive) Text(t('Parlez-en ensemble. Seule la réponse de {name} termine ce tour.', {'name': _name})),
    ] else if (!_iReceive)
      Text(t("{name} doit encore dire « J'ai reçu ».", {'name': _name})),
    if (_iReceive) ...[
      Text(
        t("{name} dit vous avoir remis {amount}. Regardez votre compte, ou l'argent en main, avant de répondre.", {
          'name': _president,
          'amount': _sum,
        }),
      ),
      if (p.txReference != null)
        ReceivedSms(txReference: p.txReference!, amountMinor: r.amountMinor, currency: g.currency),
      BusyButton(
        key: const Key('confirm_remittance'),
        label: t("J'ai reçu {amount}", {'amount': _sum}),
        icon: AppIcons.check,
        onPressed: () => _answer('confirm'),
      ),
      if (p.status == 'declared')
        BusyButton(
          key: const Key('dispute_remittance'),
          label: t('Il y a un problème'),
          icon: AppIcons.warningOctagon,
          outlined: true,
          onPressed: () => _answer('dispute'),
        ),
    ],
  ];
}
