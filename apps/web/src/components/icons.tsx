import type { Icon as Phosphor, IconWeight } from "@phosphor-icons/react/dist/lib/types";
import { ChatTextIcon } from "@phosphor-icons/react/dist/csr/ChatText";
import { ArrowDownIcon } from "@phosphor-icons/react/dist/csr/ArrowDown";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { ArrowUpIcon } from "@phosphor-icons/react/dist/csr/ArrowUp";
import { BasketIcon } from "@phosphor-icons/react/dist/csr/Basket";
import { CalendarBlankIcon } from "@phosphor-icons/react/dist/csr/CalendarBlank";
import { CameraIcon } from "@phosphor-icons/react/dist/csr/Camera";
import { CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
import { CheckCircleIcon } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { ClockIcon } from "@phosphor-icons/react/dist/csr/Clock";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/dist/csr/EnvelopeSimple";
import { GraphIcon } from "@phosphor-icons/react/dist/csr/Graph";
import { HourglassIcon } from "@phosphor-icons/react/dist/csr/Hourglass";
import { LockIcon } from "@phosphor-icons/react/dist/csr/Lock";
import { MoneyIcon } from "@phosphor-icons/react/dist/csr/Money";
import { PiggyBankIcon } from "@phosphor-icons/react/dist/csr/PiggyBank";
import { PlantIcon } from "@phosphor-icons/react/dist/csr/Plant";
import { PlusCircleIcon } from "@phosphor-icons/react/dist/csr/PlusCircle";
import { ProhibitIcon } from "@phosphor-icons/react/dist/csr/Prohibit";
import { ReceiptIcon } from "@phosphor-icons/react/dist/csr/Receipt";
import { SealCheckIcon } from "@phosphor-icons/react/dist/csr/SealCheck";
import { SignOutIcon } from "@phosphor-icons/react/dist/csr/SignOut";
import { SpeakerHighIcon } from "@phosphor-icons/react/dist/csr/SpeakerHigh";
import { StarIcon } from "@phosphor-icons/react/dist/csr/Star";
import { StorefrontIcon } from "@phosphor-icons/react/dist/csr/Storefront";
import { UserPlusIcon } from "@phosphor-icons/react/dist/csr/UserPlus";
import { HouseIcon } from "@phosphor-icons/react/dist/csr/House";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/csr/UsersThree";
import { UserIcon } from "@phosphor-icons/react/dist/csr/User";
import { CopyIcon } from "@phosphor-icons/react/dist/csr/Copy";
import { DeviceMobileIcon } from "@phosphor-icons/react/dist/csr/DeviceMobile";
import { BuildingsIcon } from "@phosphor-icons/react/dist/csr/Buildings";
import { BriefcaseIcon } from "@phosphor-icons/react/dist/csr/Briefcase";
import { HandHeartIcon } from "@phosphor-icons/react/dist/csr/HandHeart";
import { HandshakeIcon } from "@phosphor-icons/react/dist/csr/Handshake";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react/dist/csr/ClockCounterClockwise";
import { WarningIcon } from "@phosphor-icons/react/dist/csr/Warning";
import { XCircleIcon } from "@phosphor-icons/react/dist/csr/XCircle";

/**
 * Toutes les icônes : Phosphor (phosphoricons.com, licence MIT), et aucune autre famille.
 * La variante suit le rôle, comme sur le mobile : régulier pour les informations, gras (bold) pour
 * les flèches et les actions, rempli (fill) pour un état, duotone pour les grandes icônes dans un rond.
 */
const ICONS = {
  sound: [SpeakerHighIcon, "regular"],
  lock: [LockIcon, "regular"],
  pay: [MoneyIcon, "duotone"],
  receive: [PiggyBankIcon, "duotone"],
  join: [UserPlusIcon, "duotone"],
  plus: [PlusCircleIcon, "duotone"],
  basket: [BasketIcon, "duotone"],
  mail: [EnvelopeSimpleIcon, "duotone"],
  shop: [StorefrontIcon, "duotone"],
  camera: [CameraIcon, "fill"],
  chevron: [CaretRightIcon, "bold"],
  back: [ArrowLeftIcon, "bold"],
  up: [ArrowUpIcon, "bold"],
  down: [ArrowDownIcon, "bold"],
  badge: [SealCheckIcon, "regular"],
  sms: [ChatTextIcon, "duotone"],
  verify: [SealCheckIcon, "duotone"],
  star: [StarIcon, "regular"],
  starFill: [StarIcon, "fill"],
  leave: [SignOutIcon, "regular"],
  badgeFill: [SealCheckIcon, "fill"],
  plant: [PlantIcon, "duotone"],
  plantFill: [PlantIcon, "fill"],
  checkFill: [CheckCircleIcon, "fill"],
  clockFill: [ClockIcon, "fill"],
  warningFill: [WarningIcon, "fill"],
  missedFill: [XCircleIcon, "fill"],
  rejectedFill: [ProhibitIcon, "fill"],
  network: [GraphIcon, "regular"],
  waiting: [HourglassIcon, "fill"],
  calendar: [CalendarBlankIcon, "regular"],
  receipt: [ReceiptIcon, "regular"],
  receiptFill: [ReceiptIcon, "fill"],
  home: [HouseIcon, "regular"],
  homeFill: [HouseIcon, "fill"],
  groups: [UsersThreeIcon, "regular"],
  groupsFill: [UsersThreeIcon, "fill"],
  user: [UserIcon, "regular"],
  userFill: [UserIcon, "fill"],
  copy: [CopyIcon, "regular"],
  phone: [DeviceMobileIcon, "regular"],
  cash: [MoneyIcon, "regular"],
  other: [HandshakeIcon, "regular"],
  buildings: [BuildingsIcon, "regular"],
  briefcase: [BriefcaseIcon, "regular"],
  faith: [HandHeartIcon, "regular"],
  history: [ClockCounterClockwiseIcon, "regular"],
} satisfies Record<string, [Phosphor, IconWeight]>;

export type IconName = keyof typeof ICONS;

/** Décorative : le texte à côté (ou `aria-label` du bouton) dit la même chose. */
export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const [Glyph, weight] = ICONS[name];
  return <Glyph className={name === "chevron" ? "chevron" : undefined} size={size} weight={weight} aria-hidden="true" />;
}
