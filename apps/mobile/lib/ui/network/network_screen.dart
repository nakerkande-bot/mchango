import 'package:material_ui/material_ui.dart';

import '../../api/models.dart';
import '../../l10n/l10n.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../groups/group_widgets.dart';
import '../scores/score_widgets.dart';
import '../purchases/offer_screen.dart';
import '../theme.dart';
import 'network_sheets.dart';

/// Tontines crédibles connectées à la mienne (spec/reseau.md). Les membres voient les connexions ;
/// le président les gère.
class NetworkScreen extends StatelessWidget {
  const NetworkScreen({super.key, required this.group});

  final Group group;

  @override
  Widget build(BuildContext context) {
    final api = Services.of(context).network;
    return Scaffold(
      appBar: AppBar(title: Text(t('Tontines connectées'))),
      body: Loader<(Network, List<OtherTontine>)>(
        load: () async {
          final network = await api.network(group.id);
          final canSearch = group.isPresident && network.credible && network.visible;
          return (network, canSearch ? await api.discover(group.id) : <OtherTontine>[]);
        },
        builder: (context, data, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
            children: _content(context, data.$1, data.$2, reload),
          ),
        ),
      ),
    );
  }

  List<Widget> _content(BuildContext context, Network n, List<OtherTontine> found, Future<void> Function() reload) {
    final api = Services.of(context).network;
    final muted = TextStyle(color: Brand.muted);
    // Une action, puis l'état à jour du serveur
    Future<void> Function() then(Future<void> Function() action) => () async {
      await action();
      await reload();
    };
    return [
      Text(
        t(
          "Votre tontine se connecte à d'autres tontines crédibles : pour se parler, acheter ensemble et se recommander des membres. Aucun argent ne passe d'une tontine à l'autre.",
        ),
      ),
      const SizedBox(height: 12),
      Align(alignment: Alignment.centerLeft, child: ScorePill(n.score)),
      if (!n.credible)
        Padding(
          key: const Key('not_credible'),
          padding: const EdgeInsets.only(top: 8),
          child: Text(
            t('Il faut un score de {min} ou plus. Payez à temps : le score monte à chaque cotisation confirmée.', {
              'min': n.minScore,
            }),
          ),
        ),
      if (group.isPresident && (n.credible || n.visible)) ...[
        const SizedBox(height: 8),
        _VisibleSwitch(visible: n.visible, onChanged: (v) => then(() => api.setVisible(group.id, v))()),
      ],
      if (n.incoming.isNotEmpty) ...[
        SectionTitle(t('Demandes reçues')),
        for (final o in n.incoming)
          _card(o, [
            Text(t("Si vous acceptez, l'autre président verra votre nom et votre numéro."), style: muted),
            BusyButton(label: t('Accepter'), onPressed: then(() => api.decideLink(o.id, 'accept'))),
            BusyButton(label: t('Refuser'), outlined: true, onPressed: then(() => api.decideLink(o.id, 'decline'))),
          ]),
      ],
      if (n.offers.isNotEmpty) ...[
        SectionTitle(t("Achats proposés par d'autres tontines")),
        for (final o in n.offers) _offer(context, o, then, reload),
      ],
      if (n.recommendations.isNotEmpty) ...[
        SectionTitle(t('Membres recommandés')),
        for (final r in n.recommendations)
          _box([
            Text(r.fullName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
            Align(alignment: Alignment.centerLeft, child: ScorePill(r.score)),
            Text(t('Recommandé par « {name} »', {'name': r.tontine}), style: muted),
            BusyButton(label: t('Accepter'), onPressed: then(() => api.decideRecommendation(r.id, 'approve'))),
            BusyButton(
              label: t('Refuser'),
              outlined: true,
              onPressed: then(() => api.decideRecommendation(r.id, 'decline')),
            ),
          ]),
      ],
      SectionTitle(t('Connectées')),
      if (n.connected.isEmpty) Text(t("Aucune tontine connectée pour l'instant."), style: muted),
      for (final o in n.connected) _connected(context, o, then, reload),
      if (n.outgoing.isNotEmpty) ...[
        SectionTitle(t('Demandes envoyées')),
        for (final o in n.outgoing)
          _card(o, [
            BusyButton(
              label: t('Annuler la demande'),
              outlined: true,
              onPressed: then(() => api.decideLink(o.id, 'cancel')),
            ),
          ]),
      ],
      if (group.isPresident && n.credible && n.visible) ...[
        SectionTitle(t('Trouver des tontines')),
        if (found.isEmpty) Text(t("Aucune autre tontine visible pour l'instant."), style: muted),
        for (final o in found)
          _card(o, [
            Text(t("S'il accepte, l'autre président verra votre nom et votre numéro."), style: muted),
            BusyButton(
              label: t('Se connecter'),
              icon: AppIcons.link,
              onPressed: then(() => api.request(group.id, o.id)),
            ),
          ]),
      ],
      if (n.sent.isNotEmpty) ...[
        SectionTitle(t('Mes recommandations')),
        for (final r in n.sent)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text('${r.fullName} → ${r.tontine}'),
            subtitle: Text(switch (r.status) {
              'joined' => t('A rejoint la tontine'),
              'declined' => t("N'a pas abouti"),
              _ => t('En attente'),
            }),
          ),
      ],
      const SizedBox(height: 16),
      Text(
        t("Le score n'est pas une garantie de Mchango : parlez-vous avant de vous engager."),
        style: muted,
      ),
    ];
  }

  Widget _connected(
    BuildContext context,
    OtherTontine o,
    Future<void> Function() Function(Future<void> Function()) then,
    Future<void> Function() reload,
  ) {
    final api = Services.of(context).network;
    return _card(o, [
      if (o.presidentPhone != null) ...[
        Text(t('Président(e) : {name}', {'name': o.presidentName ?? ''})),
        SelectableText(o.presidentPhone!, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
      ],
      if (group.isPresident) ...[
        BusyButton(
          label: t('Proposer un achat'),
          icon: AppIcons.basket,
          onPressed: () => proposeOffer(context, group, o),
        ),
        if (o.freeSeats > 0)
          BusyButton(
            label: t('Recommander un membre'),
            icon: AppIcons.userPlus,
            outlined: true,
            onPressed: () async {
              if (await recommendMember(context, group, o)) await reload();
            },
          ),
        TextButton(
          style: TextButton.styleFrom(foregroundColor: Brand.danger),
          onPressed: () async {
            if (await confirmEnd(context, o) != true) return;
            try {
              await then(() => api.decideLink(o.id, 'end'))();
            } catch (e) {
              if (context.mounted) showError(context, e);
            }
          },
          child: Text(t('Mettre fin à la connexion')),
        ),
      ],
    ]);
  }

  Widget _offer(
    BuildContext context,
    NetworkOffer o,
    Future<void> Function() Function(Future<void> Function()) then,
    Future<void> Function() reload,
  ) {
    final services = Services.of(context);
    return _box([
      Text(o.title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
      Text('${o.tontine} · ${formatDateTime(o.endsAt)}', style: TextStyle(color: Brand.muted)),
      TextButton(
        onPressed: () =>
            Navigator.push(context, MaterialPageRoute<void>(builder: (_) => OfferScreen(offerId: o.offerId))),
        child: Text(t("Voir l'offre")),
      ),
      BusyButton(
        label: t('Proposer à mes membres'),
        onPressed: then(() => services.purchases.proposeToGroup(o.offerId, group.id)),
      ),
      BusyButton(label: t('Non merci'), outlined: true, onPressed: then(() => services.network.dismissOffer(o.id))),
    ]);
  }

  Widget _card(OtherTontine o, List<Widget> actions) => _box([
    Text(o.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
    Align(alignment: Alignment.centerLeft, child: ScorePill(o.score)),
    Text(t('{n} membres', {'n': o.memberCount}), style: TextStyle(color: Brand.muted)),
    ...actions,
  ]);

  Widget _box(List<Widget> children) => Card(
    margin: const EdgeInsets.only(bottom: 12),
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 8, children: children),
    ),
  );
}

class _VisibleSwitch extends StatefulWidget {
  const _VisibleSwitch({required this.visible, required this.onChanged});

  final bool visible;
  final Future<void> Function(bool) onChanged;

  @override
  State<_VisibleSwitch> createState() => _VisibleSwitchState();
}

class _VisibleSwitchState extends State<_VisibleSwitch> {
  bool _busy = false;

  Future<void> _change(bool value) async {
    setState(() => _busy = true);
    try {
      await widget.onChanged(value);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => SwitchListTile(
    key: const Key('network_visible'),
    contentPadding: EdgeInsets.zero,
    title: Text(t('Visible des autres présidents')),
    subtitle: Text(t('Ils voient seulement son nom, son score et le nombre de membres.')),
    value: widget.visible,
    onChanged: _busy ? null : _change,
  );
}
