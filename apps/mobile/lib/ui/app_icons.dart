import 'package:material_ui/material_ui.dart';

/// Toutes les icônes de l'app : Phosphor (phosphoricons.com, licence MIT, polices dans assets/fonts/phosphor).
/// Aucune autre famille d'icônes, pour garder la même harmonie partout.
///
/// La variante suit le rôle :
/// - régulier : informations et champs ;
/// - gras : actions et flèches, à côté d'un texte en gras ;
/// - rempli (`…Fill`) : un état acquis ou une alerte (confirmé, étoile, attention) ;
/// - duotone ([DuoIcons]) : grandes icônes, dans un rond ou sur une page vide.
///
/// Ajouter une icône : son nom et son code sont sur phosphoricons.com.
abstract final class AppIcons {
  static const arrowClockwise = IconData(0xe036, fontFamily: 'PhosphorBold');
  static const arrowCounterClockwise = IconData(0xe038, fontFamily: 'PhosphorBold');
  static const arrowDownLeft = IconData(0xe040, fontFamily: 'PhosphorBold');
  static const arrowLeft = IconData(0xe058, fontFamily: 'PhosphorBold');
  static const arrowRight = IconData(0xe06c, fontFamily: 'PhosphorBold');
  static const arrowUpRight = IconData(0xe092, fontFamily: 'PhosphorBold');
  static const arrowsClockwise = IconData(0xe094, fontFamily: 'PhosphorBold');
  static const arrowsDownUp = IconData(0xe098, fontFamily: 'PhosphorBold');
  static const basket = IconData(0xe964, fontFamily: 'PhosphorRegular');
  static const bookmarkSimpleFill = IconData(0xe0ea, fontFamily: 'PhosphorFill');
  static const briefcase = IconData(0xe0ee, fontFamily: 'PhosphorRegular');
  static const buildings = IconData(0xe102, fontFamily: 'PhosphorRegular');
  static const calendarBlank = IconData(0xe10a, fontFamily: 'PhosphorRegular');
  static const calendarDot = IconData(0xe7b2, fontFamily: 'PhosphorRegular');
  static const calendarDots = IconData(0xe7b4, fontFamily: 'PhosphorRegular');
  static const calendarPlus = IconData(0xe714, fontFamily: 'PhosphorRegular');
  static const camera = IconData(0xe10e, fontFamily: 'PhosphorRegular');
  static const cameraFill = IconData(0xe10e, fontFamily: 'PhosphorFill');
  static const caretDown = IconData(0xe136, fontFamily: 'PhosphorBold');
  static const caretRight = IconData(0xe13a, fontFamily: 'PhosphorBold');
  static const caretUpDown = IconData(0xe140, fontFamily: 'PhosphorBold');
  static const chatCenteredText = IconData(0xe166, fontFamily: 'PhosphorRegular');
  static const chatText = IconData(0xe17a, fontFamily: 'PhosphorRegular');
  static const chatsCircle = IconData(0xe17e, fontFamily: 'PhosphorRegular');
  static const check = IconData(0xe182, fontFamily: 'PhosphorBold');
  static const checkCircle = IconData(0xe184, fontFamily: 'PhosphorRegular');
  static const checkCircleFill = IconData(0xe184, fontFamily: 'PhosphorFill');
  static const circle = IconData(0xe18a, fontFamily: 'PhosphorRegular');
  static const clipboard = IconData(0xe196, fontFamily: 'PhosphorRegular');
  static const clipboardText = IconData(0xe198, fontFamily: 'PhosphorRegular');
  static const clock = IconData(0xe19a, fontFamily: 'PhosphorRegular');
  static const clockCountdown = IconData(0xed2c, fontFamily: 'PhosphorRegular');
  static const clockCounterClockwise = IconData(0xe1a0, fontFamily: 'PhosphorRegular');
  static const clockFill = IconData(0xe19a, fontFamily: 'PhosphorFill');
  static const cloudSlash = IconData(0xe1b6, fontFamily: 'PhosphorRegular');
  static const columns = IconData(0xe546, fontFamily: 'PhosphorRegular');
  static const copy = IconData(0xe1ca, fontFamily: 'PhosphorRegular');
  static const deviceMobile = IconData(0xe1e0, fontFamily: 'PhosphorRegular');
  static const diceFive = IconData(0xe1ee, fontFamily: 'PhosphorRegular');
  static const dotsSixVertical = IconData(0xeae2, fontFamily: 'PhosphorBold');
  static const dotsThreeCircle = IconData(0xe200, fontFamily: 'PhosphorRegular');
  static const dotsThreeVertical = IconData(0xe208, fontFamily: 'PhosphorBold');
  static const envelopeSimple = IconData(0xe218, fontFamily: 'PhosphorRegular');
  static const eye = IconData(0xe220, fontFamily: 'PhosphorRegular');
  static const fileText = IconData(0xe23a, fontFamily: 'PhosphorRegular');
  static const fingerprint = IconData(0xe23e, fontFamily: 'PhosphorRegular');
  static const firstAidKit = IconData(0xe570, fontFamily: 'PhosphorRegular');
  static const flag = IconData(0xe244, fontFamily: 'PhosphorRegular');
  static const graduationCap = IconData(0xe62c, fontFamily: 'PhosphorRegular');
  static const graph = IconData(0xeb58, fontFamily: 'PhosphorRegular');
  static const handHeart = IconData(0xe810, fontFamily: 'PhosphorRegular');
  static const hardDrives = IconData(0xe2a0, fontFamily: 'PhosphorRegular');
  static const hourglass = IconData(0xe2b2, fontFamily: 'PhosphorRegular');
  static const house = IconData(0xe2c2, fontFamily: 'PhosphorRegular');
  static const houseFill = IconData(0xe2c2, fontFamily: 'PhosphorFill');
  static const imageBroken = IconData(0xe7a8, fontFamily: 'PhosphorRegular');
  static const images = IconData(0xe836, fontFamily: 'PhosphorRegular');
  static const key = IconData(0xe2d6, fontFamily: 'PhosphorRegular');
  static const link = IconData(0xe2e2, fontFamily: 'PhosphorBold');
  static const listNumbers = IconData(0xe2f6, fontFamily: 'PhosphorRegular');
  static const lock = IconData(0xe2fa, fontFamily: 'PhosphorRegular');
  static const magnifyingGlass = IconData(0xe30c, fontFamily: 'PhosphorRegular');
  static const mapPin = IconData(0xe316, fontFamily: 'PhosphorRegular');
  static const minus = IconData(0xe32a, fontFamily: 'PhosphorBold');
  static const money = IconData(0xe588, fontFamily: 'PhosphorRegular');
  static const motorcycle = IconData(0xe80a, fontFamily: 'PhosphorRegular');
  static const package = IconData(0xe390, fontFamily: 'PhosphorRegular');
  static const paperPlaneTilt = IconData(0xe398, fontFamily: 'PhosphorBold');
  static const paperPlaneTiltLine = IconData(0xe398, fontFamily: 'PhosphorRegular');
  static const pencilSimple = IconData(0xe3b4, fontFamily: 'PhosphorRegular');
  static const phone = IconData(0xe3b8, fontFamily: 'PhosphorRegular');
  static const piggyBank = IconData(0xea04, fontFamily: 'PhosphorRegular');
  static const plantFill = IconData(0xebae, fontFamily: 'PhosphorFill');
  static const playFill = IconData(0xe3d0, fontFamily: 'PhosphorFill');
  static const plus = IconData(0xe3d4, fontFamily: 'PhosphorBold');
  static const plusCircle = IconData(0xe3d6, fontFamily: 'PhosphorRegular');
  static const prohibit = IconData(0xe3de, fontFamily: 'PhosphorRegular');
  static const prohibitFill = IconData(0xe3de, fontFamily: 'PhosphorFill');
  static const qrCode = IconData(0xe3e6, fontFamily: 'PhosphorRegular');
  static const question = IconData(0xe3e8, fontFamily: 'PhosphorRegular');
  static const receipt = IconData(0xe3ec, fontFamily: 'PhosphorRegular');
  static const receiptFill = IconData(0xe3ec, fontFamily: 'PhosphorFill');
  static const sealCheck = IconData(0xe606, fontFamily: 'PhosphorRegular');
  static const sealCheckFill = IconData(0xe606, fontFamily: 'PhosphorFill');
  static const shareNetwork = IconData(0xe408, fontFamily: 'PhosphorBold');
  static const shieldCheck = IconData(0xe40c, fontFamily: 'PhosphorRegular');
  static const shieldCheckFill = IconData(0xe40c, fontFamily: 'PhosphorFill');
  static const shieldWarning = IconData(0xe412, fontFamily: 'PhosphorRegular');
  static const shieldWarningFill = IconData(0xe412, fontFamily: 'PhosphorFill');
  static const signOut = IconData(0xe42a, fontFamily: 'PhosphorRegular');
  static const signature = IconData(0xebac, fontFamily: 'PhosphorRegular');
  static const speakerHigh = IconData(0xe44a, fontFamily: 'PhosphorRegular');
  static const star = IconData(0xe46a, fontFamily: 'PhosphorRegular');
  static const starFill = IconData(0xe46a, fontFamily: 'PhosphorFill');
  static const steps = IconData(0xecbe, fontFamily: 'PhosphorRegular');
  static const storefront = IconData(0xe470, fontFamily: 'PhosphorRegular');
  static const tag = IconData(0xe478, fontFamily: 'PhosphorRegular');
  static const timer = IconData(0xe492, fontFamily: 'PhosphorRegular');
  static const translate = IconData(0xe4a2, fontFamily: 'PhosphorRegular');
  static const trash = IconData(0xe4a6, fontFamily: 'PhosphorRegular');
  static const trendUp = IconData(0xe4ae, fontFamily: 'PhosphorBold');
  static const trophy = IconData(0xe67e, fontFamily: 'PhosphorRegular');
  static const user = IconData(0xe4c2, fontFamily: 'PhosphorRegular');
  static const userFill = IconData(0xe4c2, fontFamily: 'PhosphorFill');
  static const userCircle = IconData(0xe4c4, fontFamily: 'PhosphorRegular');
  static const userPlus = IconData(0xe4d0, fontFamily: 'PhosphorRegular');
  static const users = IconData(0xe4d6, fontFamily: 'PhosphorRegular');
  static const usersFour = IconData(0xe68c, fontFamily: 'PhosphorRegular');
  static const usersThree = IconData(0xe68e, fontFamily: 'PhosphorRegular');
  static const usersThreeFill = IconData(0xe68e, fontFamily: 'PhosphorFill');
  static const warningCircle = IconData(0xe4e2, fontFamily: 'PhosphorRegular');
  static const warningFill = IconData(0xe4e0, fontFamily: 'PhosphorFill');
  static const warningOctagon = IconData(0xe4e4, fontFamily: 'PhosphorRegular');
  static const whatsappLogo = IconData(0xe5d0, fontFamily: 'PhosphorRegular');
  static const x = IconData(0xe4f6, fontFamily: 'PhosphorBold');
  static const xCircleFill = IconData(0xe4f8, fontFamily: 'PhosphorFill');
}

/// Icône à deux tons : le trait, et une ombre pâle dessous.
class DuoIcon {
  const DuoIcon(this.line, [this.shade]);

  final IconData line;

  /// null : icône simple, sans ombre.
  final IconData? shade;
}

abstract final class DuoIcons {
  static const basket = DuoIcon(
    IconData(0xe965, fontFamily: 'PhosphorDuotone'),
    IconData(0xe964, fontFamily: 'PhosphorDuotone'),
  );
  static const chatText = DuoIcon(
    IconData(0xe17b, fontFamily: 'PhosphorDuotone'),
    IconData(0xe17a, fontFamily: 'PhosphorDuotone'),
  );
  static const money = DuoIcon(
    IconData(0xe589, fontFamily: 'PhosphorDuotone'),
    IconData(0xe588, fontFamily: 'PhosphorDuotone'),
  );
  static const piggyBank = DuoIcon(
    IconData(0xea05, fontFamily: 'PhosphorDuotone'),
    IconData(0xea04, fontFamily: 'PhosphorDuotone'),
  );
  static const plant = DuoIcon(
    IconData(0xebaf, fontFamily: 'PhosphorDuotone'),
    IconData(0xebae, fontFamily: 'PhosphorDuotone'),
  );
  static const plusCircle = DuoIcon(
    IconData(0xe3d7, fontFamily: 'PhosphorDuotone'),
    IconData(0xe3d6, fontFamily: 'PhosphorDuotone'),
  );
  static const receipt = DuoIcon(
    IconData(0xe3f1, fontFamily: 'PhosphorDuotone'),
    IconData(0xe3ec, fontFamily: 'PhosphorDuotone'),
  );
  static const sealCheck = DuoIcon(
    IconData(0xe607, fontFamily: 'PhosphorDuotone'),
    IconData(0xe606, fontFamily: 'PhosphorDuotone'),
  );
  static const tag = DuoIcon(
    IconData(0xe479, fontFamily: 'PhosphorDuotone'),
    IconData(0xe478, fontFamily: 'PhosphorDuotone'),
  );
  static const userPlus = DuoIcon(
    IconData(0xe4d1, fontFamily: 'PhosphorDuotone'),
    IconData(0xe4d0, fontFamily: 'PhosphorDuotone'),
  );
  static const usersThree = DuoIcon(
    IconData(0xe68f, fontFamily: 'PhosphorDuotone'),
    IconData(0xe68e, fontFamily: 'PhosphorDuotone'),
  );
}

/// Dessine une [DuoIcon].
class DuoIconView extends StatelessWidget {
  const DuoIconView(this.icon, {super.key, required this.size, required this.color});

  final DuoIcon icon;
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => Stack(
    alignment: Alignment.center,
    children: [
      if (icon.shade != null) Icon(icon.shade, size: size, color: color.withValues(alpha: 0.25)),
      Icon(icon.line, size: size, color: color),
    ],
  );
}
