import type { Icon as Phosphor } from "@phosphor-icons/react/dist/lib/types";
import { BellIcon } from "@phosphor-icons/react/dist/ssr/Bell";
import { CalendarBlankIcon } from "@phosphor-icons/react/dist/ssr/CalendarBlank";
import { ChartBarIcon } from "@phosphor-icons/react/dist/ssr/ChartBar";
import { ChatTextIcon } from "@phosphor-icons/react/dist/ssr/ChatText";
import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { ClockIcon } from "@phosphor-icons/react/dist/ssr/Clock";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/dist/ssr/EnvelopeSimple";
import { GearIcon } from "@phosphor-icons/react/dist/ssr/Gear";
import { LockIcon } from "@phosphor-icons/react/dist/ssr/Lock";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";
import { MapPinIcon } from "@phosphor-icons/react/dist/ssr/MapPin";
import { NoteIcon } from "@phosphor-icons/react/dist/ssr/Note";
import { PauseCircleIcon } from "@phosphor-icons/react/dist/ssr/PauseCircle";
import { ReceiptIcon } from "@phosphor-icons/react/dist/ssr/Receipt";
import { ShieldCheckIcon } from "@phosphor-icons/react/dist/ssr/ShieldCheck";
import { SparkleIcon } from "@phosphor-icons/react/dist/ssr/Sparkle";
import { SquaresFourIcon } from "@phosphor-icons/react/dist/ssr/SquaresFour";
import { StorefrontIcon } from "@phosphor-icons/react/dist/ssr/Storefront";
import { TagIcon } from "@phosphor-icons/react/dist/ssr/Tag";
import { TrayIcon } from "@phosphor-icons/react/dist/ssr/Tray";
import { UsersIcon } from "@phosphor-icons/react/dist/ssr/Users";
import { UsersFourIcon } from "@phosphor-icons/react/dist/ssr/UsersFour";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { WarningIcon } from "@phosphor-icons/react/dist/ssr/Warning";

/** Icônes du menu et des chiffres clés : Phosphor (phosphoricons.com, licence MIT), couleur du texte. */
const icons = {
  dashboard: SquaresFourIcon,
  inbox: TrayIcon,
  users: UsersIcon,
  groups: UsersThreeIcon,
  disputes: WarningIcon,
  search: MagnifyingGlassIcon,
  receipt: ReceiptIcon,
  check: CheckCircleIcon,
  clock: ClockIcon,
  lock: LockIcon,
  sms: ChatTextIcon,
  pause: PauseCircleIcon,
  note: NoteIcon,
  calendar: CalendarBlankIcon,
  ai: SparkleIcon,
  alert: BellIcon,
  audit: ShieldCheckIcon,
  shop: StorefrontIcon,
  offer: TagIcon,
  chart: ChartBarIcon,
  map: MapPinIcon,
  mail: EnvelopeSimpleIcon,
  team: UsersFourIcon,
  account: GearIcon,
} satisfies Record<string, Phosphor>;

export type IconName = keyof typeof icons;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const Glyph = icons[name];
  return <Glyph size={size} aria-hidden="true" />;
}
