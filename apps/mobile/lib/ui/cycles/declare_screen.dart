import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../../api/models.dart';
import '../../services.dart';
import '../../util/collection.dart';
import '../../util/format.dart';
import '../../sms/operator_sms.dart';
import '../../sms/sms_inbox.dart';
import '../app_icons.dart';
import '../bottom_action.dart';
import '../common.dart';
import '../profile/member_avatar.dart';
import '../profile/person_card.dart';
import '../profile/person_picker.dart';
import '../sms/sent_sms.dart';
import '../sms/sms_check.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';
import 'payee_number.dart';

/// « J'ai payé » : moyen de paiement, puis ID de transaction (mobile money) ou témoin (espèces).
class DeclareScreen extends StatefulWidget {
  const DeclareScreen({super.key, required this.group, required this.cycleNumber, required this.receiver});

  final Group group;
  final int cycleNumber;

  /// Celui que l'on paie : le bénéficiaire du tour, ou le président s'il collecte.
  final Member receiver;

  @override
  State<DeclareScreen> createState() => _DeclareScreenState();
}

class _DeclareScreenState extends State<DeclareScreen> {
  /// Créé une fois : renvoyer la déclaration après une coupure réseau ne crée pas de doublon.
  final String _offlineId = uuidV4();
  final _txReference = TextEditingController();
  String? _method;
  String? _witnessId;

  /// Le président collecte : celui de ses numéros sur lequel on a payé.
  String? _accountId;

  bool get _collects => widget.group.presidentCollects;
  List<CollectionAccount> get _accounts => widget.group.collectionAccounts;

  static const _methods = [
    ('mpesa', AppIcons.deviceMobile),
    ('airtel', AppIcons.deviceMobile),
    ('orange', AppIcons.deviceMobile),
    ('cash', AppIcons.money),
  ];

  @override
  void dispose() {
    _txReference.dispose();
    super.dispose();
  }

  /// Ce que le SMS collé a appris : affiché pour que la personne vérifie avant d'envoyer.
  OperatorSms? _sms;

  /// « Coller le SMS de confirmation » : remplit l'ID, propose le moyen, vérifie le montant.
  Future<void> _pasteSms() async {
    final text = (await Clipboard.getData(Clipboard.kTextPlain))?.text ?? '';
    final sms = parseOperatorSms(text);
    if (!mounted) return;
    if (sms == null || sms.txId == null) {
      setState(() => _sms = null);
      return showInfo(
        context,
        t("Aucun numéro de transaction trouvé. Copiez d'abord le SMS de confirmation de votre opérateur."),
      );
    }
    if (sms.kind == SmsKind.withdrawal || sms.kind == SmsKind.received) {
      setState(() => _sms = null);
      return showInfo(
        context,
        sms.kind == SmsKind.withdrawal
            ? t("Ce SMS est un retrait chez un agent, pas un envoi. Copiez le SMS de l'argent envoyé au bénéficiaire.")
            : t("Ce SMS est de l'argent reçu, pas envoyé. Copiez le SMS de l'argent envoyé au bénéficiaire."),
      );
    }
    setState(() {
      _sms = sms;
      _txReference.text = sms.txId!;
      if (sms.method != null && _method == null) _method = sms.method;
    });
  }

  /// Chez qui payer en espèces : le président, sauf s'il paie ou reçoit lui-même (null : choisir un témoin).
  Member? _president(BuildContext context) => widget.group.members
      .where(
        (m) =>
            m.role == 'president' &&
            m.userId != Services.of(context).auth.userId &&
            m.membershipId != widget.receiver.membershipId,
      )
      .firstOrNull;

  /// « Oui, c'est ça » : le SMS trouvé suffit, la déclaration part sans rien taper.
  Future<void> _useSms(FoundSms found) async {
    final account = _collects ? accountPaid(_accounts, _accountId, found.method) : null;
    if (_collects && account == null) {
      return showInfo(context, t("Choisissez d'abord, plus bas, le numéro sur lequel vous avez payé."));
    }
    setState(() {
      _sms = found.sms;
      _txReference.text = found.sms.txId!;
      _accountId = account?.id;
      _method = account?.operator ?? found.method ?? 'other';
    });
    await _submit();
  }

  Future<void> _submit() async {
    final services = Services.of(context);
    final isCash = _method == 'cash';
    final witness = _president(context)?.membershipId ?? _witnessId;
    if (!isCash && _txReference.text.trim().length < 5) {
      return showInfo(context, t("Entrez le numéro de la transaction reçu par SMS."));
    }
    if (isCash && witness == null) return showInfo(context, t('Choisissez un témoin.'));
    // Ce que le SMS collé a montré (couche 1) : sert au score de risque vu par le bénéficiaire.
    // L'ID retouché à la main après le collage compte comme tapé.
    final sms = _sms;
    final typed = _txReference.text.trim().toUpperCase().replaceAll(' ', '');
    final pasted = sms != null && sms.txId == typed;
    final smsCheck = isCash
        ? null
        : <String, Object>{
            'pasted': pasted,
            if (pasted) 'format': sms.formatName,
            if (pasted && sms.amountMinor != null)
              'amountMatches': sms.amountMinor == widget.group.contributionAmountMinor && sms.currency == widget.group.currency,
          };
    await services.api.declare(
      groupId: widget.group.id,
      cycleNumber: widget.cycleNumber,
      method: _method!,
      amountMinor: widget.group.contributionAmountMinor,
      offlineId: _offlineId,
      txReference: isCash ? null : _txReference.text.trim(),
      witnessMembershipId: isCash ? witness : null,
      collectionAccountId: isCash ? null : _accountId,
      smsCheck: smsCheck,
    );
    if (!mounted) return;
    showInfo(context, t('Paiement déclaré. {name} doit maintenant confirmer.', {'name': widget.receiver.fullName}));
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final g = widget.group;
    final myUserId = Services.of(context).auth.userId;
    final witnesses = g.members
        .where((m) => m.userId != myUserId && m.membershipId != widget.receiver.membershipId)
        .toList();

    final president = _president(context);
    return Scaffold(
      appBar: AppBar(title: Text(t("J'ai payé"))),
      body: Column(
        children: [
          Expanded(child: _form(context, president, witnesses)),
          BottomAction(
            note: Text(noCustodyNotice),
            child: BusyButton(
              label: _method == null ? t('Choisissez comment vous avez payé') : t('Déclarer le paiement'),
              onPressed: _method == null ? null : _submit,
            ),
          ),
        ],
      ),
    );
  }

  Widget _form(BuildContext context, Member? president, List<Member> witnesses) {
    final g = widget.group;
    return ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        children: [
          // On voit à qui l'on paie avant de déclarer
          Row(
            children: [
              MemberAvatar(name: widget.receiver.fullName, photo: widget.receiver.photo, radius: 32),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      t('À {name}', {'name': widget.receiver.fullName}),
                      style: TextStyle(fontSize: 15, color: Brand.muted),
                    ),
                    Text(
                      formatAmount(g.contributionAmountMinor, g.currency),
                      style: const TextStyle(fontSize: 28, height: 1.2, letterSpacing: -0.6, fontWeight: FontWeight.w700),
                    ),
                    Text(
                      '${g.name} · ${t('Tour {n}', {'n': widget.cycleNumber})}',
                      style: TextStyle(fontSize: 14, color: Brand.muted),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          if (_collects)
            PresidentNumbers(_accounts)
          else if (widget.receiver.phone case final phone?)
            PayeeNumber(phone),
          // Aucun numéro valable : rien à retrouver dans un SMS
          if (!_collects || _accounts.isNotEmpty)
            SentSms(
              amountMinor: g.contributionAmountMinor,
              currency: g.currency,
              to: widget.receiver.fullName,
              toPhone: _collects ? (_accounts.length == 1 ? _accounts.single.phone : null) : widget.receiver.phone,
              onYes: _useSms,
            ),
          const SizedBox(height: 16),
          Text(_collects && _accounts.isNotEmpty ? t('Sur quel numéro avez-vous payé ?') : t('Comment avez-vous payé ?'), style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          if (_collects)
            for (final a in _accounts)
              _MethodTile(
                key: Key('account_${a.id}'),
                icon: AppIcons.deviceMobile,
                label: '${methodLabels[a.operator] ?? a.operator}\n${a.phone}',
                selected: _accountId == a.id && _method != 'cash',
                onTap: () => setState(() {
                  _accountId = a.id;
                  _method = a.operator;
                }),
              ),
          for (final (method, icon) in _collects ? _methods.where((m) => m.$1 == 'cash') : _methods)
            _MethodTile(
              key: Key('method_$method'),
              icon: icon,
              label: methodLabels[method]!,
              selected: _method == method,
              onTap: () => setState(() => _method = method),
            ),
          const SizedBox(height: 16),
          if (_method != null && _method != 'cash') ...[
            OutlinedButton.icon(
              key: const Key('paste_sms'),
              onPressed: _pasteSms,
              icon: const Icon(AppIcons.clipboard),
              label: Text(t('Coller le SMS de confirmation')),
            ),
            const SizedBox(height: 4),
            Text(
              t("Appuyez longuement sur le SMS de votre opérateur, copiez-le, puis touchez ce bouton. Le SMS reste sur votre téléphone."),
              style: Theme.of(context).textTheme.bodySmall,
            ),
            if (_sms != null) SmsCheck(sms: _sms!, expectedMinor: g.contributionAmountMinor, currency: g.currency),
            const SizedBox(height: 12),
            TextField(
              key: const Key('tx_reference'),
              controller: _txReference,
              textCapitalization: TextCapitalization.characters,
              decoration: InputDecoration(
                labelText: t('Numéro de la transaction'),
                helperText: t('Dans le SMS de confirmation de votre opérateur'),
              ),
            ),
          ],
          if (_method == 'cash') ...[
            Text(
              president == null
                  ? _collects
                        ? t('Un autre membre doit avoir vu la remise. Il confirmera, en plus du président.')
                        : t('Un autre membre doit avoir vu la remise. Il confirmera, en plus du bénéficiaire.')
                  : t("En espèces, payez chez le président. Vous ou lui marquez le paiement ; il suffit d'une fois."),
            ),
            const SizedBox(height: 8),
            if (president != null)
              PersonCard(
                key: const Key('cash_president'),
                name: president.fullName,
                photo: president.photo,
                ring: 100,
                color: Brand.green,
                track: Brand.mint,
                highlighted: true,
                details: [t('Président'), ?president.phone],
              )
            else ...[
              Text(t('Touchez la personne qui a vu :'), style: const TextStyle(fontWeight: FontWeight.w600)),
              PersonPicker(people: witnesses, selected: _witnessId, onPick: (id) => setState(() => _witnessId = id)),
            ],
            if (witnesses.isEmpty)
              Text(t("Aucun autre membre ne peut être témoin dans ce groupe : payez par mobile money.")),
          ],
        ],
      );
  }
}

/// Un moyen de paiement : toute la ligne se touche, le rond dit ce qui est choisi.
class _MethodTile extends StatelessWidget {
  const _MethodTile({super.key, required this.icon, required this.label, required this.selected, required this.onTap});

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Semantics(
      inMutuallyExclusiveGroup: true,
      checked: selected,
      child: Material(
        color: selected ? Brand.mint : Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(color: selected ? Brand.green : Brand.outline, width: selected ? 1.5 : 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 15),
            child: Row(
              children: [
                Icon(icon, size: 24, color: selected ? Brand.green : Brand.muted),
                const SizedBox(width: 12),
                Expanded(child: Text(label, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600))),
                Icon(
                  selected ? AppIcons.checkCircleFill : AppIcons.circle,
                  color: selected ? Brand.green : Brand.ink.withValues(alpha: 0.35),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
