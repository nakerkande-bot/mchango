import 'package:material_ui/material_ui.dart';
import '../../api/models.dart';
import '../../services.dart';
import '../../util/format.dart';
import '../app_icons.dart';
import '../common.dart';
import '../profile/member_avatar.dart';
import '../theme.dart';
import '../../l10n/l10n.dart';

class HomeHeader extends StatelessWidget {
  const HomeHeader({
    super.key,
    required this.name,
    required this.greeting,
    required this.groups,
    required this.onMenu,
    required this.speech,
  });

  /// Ce que le bouton « Écouter » lit : bonjour, et la prochaine chose à faire.
  final String Function() speech;

  /// Nom complet, pour les initiales du rond.
  final String name;
  final String greeting;
  final List<Group> groups;
  final ValueChanged<String> onMenu;

  @override
  Widget build(BuildContext context) {
    final active = groups.where((g) => g.status == 'active').length;
    return SafeArea(
      bottom: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 12, 0),
        child: Row(
          children: [
            // Ma photo : la toucher permet de la changer
            Semantics(
              button: true,
              label: t('Ma photo'),
              child: InkWell(
                key: const Key('my_photo'),
                customBorder: const CircleBorder(),
                onTap: () => onMenu('photo'),
                child: ListenableBuilder(
                  listenable: Services.of(context).photos,
                  builder: (context, _) => MemberAvatar(
                    name: name,
                    photo: Services.of(context).photos.mine,
                    badge: Services.of(context).photos.missing ? const Icon(AppIcons.cameraFill) : null,
                  ),
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    greeting,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600),
                  ),
                  Text(
                    groups.isEmpty
                        ? t('Rejoignez ou créez votre première tontine.')
                        : t("Tontines : {n} · en cours : {active}", {'n': groups.length, 'active': active}),
                    style: TextStyle(color: Brand.muted, fontSize: 14),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            ListenButton(text: speech),
            const SizedBox(width: 4),
            PopupMenuButton<String>(
              style: roundIconStyle,
              icon: const Icon(AppIcons.dotsThreeVertical),
              onSelected: onMenu,
              itemBuilder: (_) => [
                PopupMenuItem(
                  key: const Key('menu_language'),
                  value: 'language',
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(AppIcons.translate),
                    title: Text(t('Langue')),
                    subtitle: Text(Lang.instance.current.label),
                  ),
                ),
                PopupMenuItem(
                  key: const Key('menu_photo'),
                  value: 'photo',
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(AppIcons.userCircle),
                    title: Text(t('Ma photo')),
                  ),
                ),
                PopupMenuItem(
                  value: 'biometric',
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(AppIcons.fingerprint),
                    title: Text(t('Ouverture par empreinte')),
                  ),
                ),
                PopupMenuItem(
                  key: const Key('menu_attestation'),
                  value: 'attestation',
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(AppIcons.sealCheck),
                    title: Text(t('Attestation de régularité')),
                  ),
                ),
                PopupMenuItem(
                  key: const Key('menu_feedback'),
                  value: 'feedback',
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(AppIcons.chatCenteredText),
                    title: Text(t('Donner mon avis')),
                  ),
                ),
                PopupMenuItem(
                  value: 'lock',
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(AppIcons.lock),
                    title: Text(t('Verrouiller')),
                  ),
                ),
                PopupMenuItem(
                  value: 'forget',
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(AppIcons.signOut),
                    title: Text(t('Se déconnecter de ce téléphone')),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Raccourci de l'accueil : une icône et un mot, sans cadre. Quatre tiennent sur une ligne.
class HomeShortcut extends StatelessWidget {
  const HomeShortcut({
    super.key,
    required this.icon,
    required this.label,
    required this.hint,
    required this.onTap,
    this.count = 0,
    this.gold = false,
  });

  final DuoIcon icon;
  final String label;

  /// Précision lue par le lecteur d'écran : « Rejoindre, avec un code ».
  final String hint;
  final VoidCallback onTap;

  /// Nombre de choses qui attendent, sur une pastille.
  final int count;
  final bool gold;

  @override
  Widget build(BuildContext context) => Expanded(
    child: Semantics(
      button: true,
      label: '$label, $hint',
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Column(
            children: [
              Badge(
                isLabelVisible: count > 0,
                label: Text('$count'),
                backgroundColor: Brand.goldDark,
                child: RoundIcon(
                  icon,
                  size: 54,
                  color: gold ? Brand.goldDark : Brand.green,
                  background: gold ? Brand.goldLight : Brand.mint,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                label,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 14, height: 1.2, fontWeight: FontWeight.w500),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

/// La prochaine chose à faire, en grand : payer qui, ou recevoir combien, et quand.
class NextStepCard extends StatelessWidget {
  const NextStepCard({super.key, required this.step, required this.onOpen});

  final CarnetStep step;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final s = step;
    // Espaces insécables : le montant n'est jamais coupé en fin de ligne
    final amount = formatAmount(s.amountMinor, s.currency).replaceAll(' ', '\u00A0');
    final when = s.late
        ? t('en retard depuis le {date}', {'date': formatDate(s.dueDate)})
        : t('le {date}', {'date': formatDate(s.dueDate)});
    return HeroCard(
      key: const Key('next_step'),
      action: FilledButton(style: HeroCard.buttonStyle, onPressed: onOpen, child: Text(t('Voir le tour'))),
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            RoundIcon(
              s.isPayment ? DuoIcons.money : DuoIcons.piggyBank,
              color: Colors.white,
              background: Colors.white.withValues(alpha: 0.16),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    s.isPayment ? t('À payer à {name}', {'name': s.counterpart}) : t('Mon tour de recevoir'),
                    style: TextStyle(color: Colors.white.withValues(alpha: 0.9), fontSize: 15),
                  ),
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerLeft,
                    child: Text(
                      amount,
                      style: const TextStyle(color: Colors.white, fontSize: 26, height: 1.35, fontWeight: FontWeight.w700),
                    ),
                  ),
                  Text(
                    '${s.groupName} · $when',
                    style: TextStyle(color: Colors.white.withValues(alpha: 0.9), fontSize: 14),
                  ),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class NoGroupYet extends StatelessWidget {
  const NoGroupYet({super.key});

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 16),
    child: Column(
      children: [
        const Illustration('seul', height: 160),
        const SizedBox(height: 12),
        Text(
          t("Vous n'êtes encore dans aucune tontine."),
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 4),
        Text(
          t('Seul, épargner prend du temps. Ensemble, chacun reçoit à son tour.'),
          textAlign: TextAlign.center,
          style: TextStyle(color: Brand.ink.withValues(alpha: 0.65)),
        ),
      ],
    ),
  );
}
