import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/collection.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../pin_dialog.dart';
import '../theme.dart';
import 'collection_numbers.dart';
import 'number_fields.dart';
import 'payout_picker.dart';

const _warning = TextStyle(color: Brand.warning, fontWeight: FontWeight.w600);

/// Onglet « Infos » : les numéros du président, ceux qu'il a perdus, et leur remplacement
/// (spec/president-collecteur.md).
class PresidentAccounts extends StatelessWidget {
  const PresidentAccounts({super.key, required this.group, required this.onChanged});

  final Group group;
  final VoidCallback onChanged;

  /// Président : retirer un numéro perdu, avec son PIN. Sans retour possible.
  Future<void> _lose(BuildContext context, CollectionAccount a) async {
    final api = Services.of(context).api;
    final done = await confirmWithPinDialog(
      context,
      title: t('Retirer le numéro {phone} ?', {'phone': a.phone}),
      text: t(
        'Il est retiré tout de suite et pour toujours : plus personne ne pourra payer dessus. Ensuite, vous pourrez proposer un autre numéro.',
      ),
      label: t('Retirer ce numéro'),
      action: () => api.loseCollectionAccount(group.id, a.id!),
    );
    if (done) onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final g = group;
    final canLose = g.isPresident && (g.status == 'active' || g.status == 'suspended');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final a in g.collectionAccounts) ...[
          CollectionNumbers([a]),
          if (canLose)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                key: Key('lose_${a.id}'),
                onPressed: () => _lose(context, a),
                child: Text(t("J'ai perdu ce numéro")),
              ),
            ),
        ],
        // Une proposition en attente rappelle déjà l'ancien numéro
        for (final l in g.proposal == null ? g.lostAccounts : const <CollectionAccount>[])
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              t('Numéro perdu, ne payez plus dessus : {method}, {phone}', {
                'method': methodLabels[l.operator] ?? l.operator,
                'phone': l.phone,
              }),
              style: _warning,
            ),
          ),
        NumberReplacement(group: g, onChanged: onChanged),
      ],
    );
  }
}

/// Après une perte : le nouveau numéro et les accords reçus, ou de quoi le proposer. Rien sinon.
class NumberReplacement extends StatelessWidget {
  const NumberReplacement({super.key, required this.group, required this.onChanged});

  final Group group;
  final VoidCallback onChanged;

  /// Onglet « Tour » : seulement ce qui attend une réponse, ou l'absence de tout numéro.
  static bool urgent(Group g) =>
      g.status == 'active' && g.presidentCollects && (g.proposal != null || g.collectionAccounts.isEmpty);

  @override
  Widget build(BuildContext context) {
    final g = group;
    if (g.status != 'active') return const SizedBox.shrink();
    final Widget content;
    if (g.proposal case final p?) {
      content = _Proposal(group: g, proposal: p, onChanged: onChanged);
    } else if (g.isPresident && g.numbersMissing > 0) {
      content = _Propose(group: g, onChanged: onChanged);
    } else {
      return const SizedBox.shrink();
    }
    return Card(
      margin: const EdgeInsets.symmetric(vertical: 12),
      child: Padding(padding: const EdgeInsets.all(16), child: content),
    );
  }
}

/// Président : un nouveau numéro, soumis aux autres membres.
class _Propose extends StatefulWidget {
  const _Propose({required this.group, required this.onChanged});

  final Group group;
  final VoidCallback onChanged;

  @override
  State<_Propose> createState() => _ProposeState();
}

class _ProposeState extends State<_Propose> {
  late final List<String> _used = [for (final a in widget.group.collectionAccounts) a.operator];
  late final _draft = PayoutDraft(mode: Group.president, first: collectionOperators.firstWhere((o) => !_used.contains(o)));
  bool _open = false;

  @override
  void dispose() {
    _draft.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final ok = _draft.validate();
    setState(() {});
    if (!ok) return;
    await Services.of(context).api.proposeCollectionAccount(widget.group.id, _draft.accounts!.single);
    widget.onChanged();
  }

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('propose_number'),
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 10,
    children: [
      Text(t('Proposer un nouveau numéro'), style: Theme.of(context).textTheme.titleMedium),
      Text(
        t("Il servira quand plus de la moitié des autres membres l'auront accepté. En attendant, ils ne peuvent pas payer dessus."),
      ),
      if (widget.group.collectionAccounts.isEmpty)
        Text(
          t("Vous n'avez plus de numéro : pour l'instant, les membres peuvent seulement payer en espèces."),
          style: _warning,
        ),
      if (_open) ...[
        NumberFields(
          title: t('Nouveau numéro'),
          number: _draft.numbers.single,
          used: _used,
          onOperator: (o) => setState(() => _draft.numbers.single.operator = o),
        ),
        BusyButton(key: const Key('send_proposal'), label: t('Proposer ce numéro'), onPressed: _send),
      ] else
        FilledButton(
          key: const Key('open_proposal'),
          onPressed: () => setState(() => _open = true),
          child: Text(t('Proposer un nouveau numéro')),
        ),
    ],
  );
}

/// Le nouveau numéro et les accords reçus. Le président attend ; chaque autre membre répond une fois.
class _Proposal extends StatefulWidget {
  const _Proposal({required this.group, required this.proposal, required this.onChanged});

  final Group group;
  final CollectionProposal proposal;
  final VoidCallback onChanged;

  @override
  State<_Proposal> createState() => _ProposalState();
}

class _ProposalState extends State<_Proposal> {
  bool _called = false;

  Future<void> _answer(String decision) async {
    if (decision == 'accept' && !_called) return showInfo(context, t("Appelez d'abord, puis cochez la case."));
    await Services.of(context).api.decideCollectionProposal(widget.proposal.id, decision);
    widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final g = widget.group;
    final p = widget.proposal;
    final president = {'name': g.presidentName ?? t('le président')};
    return Column(
      key: const Key('number_proposal'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 8,
      children: [
        Text(
          g.isPresident ? t('Vous avez proposé un nouveau numéro') : t('{name} propose un nouveau numéro', president),
          style: Theme.of(context).textTheme.titleMedium,
        ),
        for (final l in g.lostAccounts)
          Text(
            t('Ancien numéro, perdu : {method}, {phone}', {
              'method': methodLabels[l.operator] ?? l.operator,
              'phone': l.phone,
            }),
            style: TextStyle(color: Brand.muted),
          ),
        CollectionNumbers([p.account]),
        Text(t('Accords reçus : {done}. Il en faut {needed}.', {'done': p.accepted, 'needed': p.needed})),
        if (!g.isPresident)
          Text(t('Ne payez pas encore sur ce numéro.'), style: const TextStyle(fontWeight: FontWeight.w600)),
        if (g.isPresident)
          Text(t('Appelez les membres pour leur dire que ce numéro est bien le vôtre.'))
        else if (p.myDecision != null)
          Text(p.myDecision == 'accept' ? t('Vous avez accepté ce numéro.') : t('Vous avez refusé ce numéro.'))
        else ...[
          Text(t("Appelez {name} avant d'accepter. Un voleur pourrait proposer son propre numéro.", president), style: _warning),
          CheckboxListTile(
            key: const Key('called_president'),
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: _called,
            onChanged: (v) => setState(() => _called = v!),
            title: Text(t("J'ai appelé {name} : c'est bien son numéro.", president)),
          ),
          BusyButton(
            key: const Key('accept_number'),
            label: t("J'accepte ce numéro"),
            icon: AppIcons.check,
            onPressed: () => _answer('accept'),
          ),
          BusyButton(
            key: const Key('refuse_number'),
            label: t('Je refuse'),
            outlined: true,
            onPressed: () => _answer('refuse'),
          ),
        ],
      ],
    );
  }
}
