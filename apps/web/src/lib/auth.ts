import { language, tr } from "./i18n";
import { api, ApiError, onUnauthorized, setToken } from "./api";
import { enroll, recognize } from "./biometric";
import { type DeviceKey, hashPin, newDeviceKey, type PinHash, signChallenge, verifyPin } from "./crypto";
import { read, remove, write } from "./store";

export interface Device {
  deviceId: string;
  userId: string;
  fullName: string;
  key: CryptoKey;
  pin: PinHash;
  failures: number;
  lockedUntil: number;
  /** Clé WebAuthn de cet appareil, si l'ouverture par empreinte est activée. */
  biometric?: ArrayBuffer;
}

/** « PIN oublié » en attente d'un garant. */
export interface PendingReset {
  requestId: string;
  key: CryptoKey;
  pin: PinHash;
}

export interface Guarantor {
  fullName: string;
  groupName: string;
}

interface Session {
  userId: string;
  deviceId: string;
  accessToken: string;
}

const MAX_FAILURES = 5;
const LOCK_MS = 5 * 60_000;

/**
 * Compte ouvert dans cette page. Deux pages du même navigateur partagent IndexedDB : sans cette copie,
 * une page prendrait le PIN et la session du dernier compte inscrit.
 */
let mine: Device | undefined;

export async function loadDevice() {
  const stored = await read<Device>("device");
  if (!mine || stored?.deviceId === mine.deviceId) mine = stored;
  return mine;
}

/** Enregistre un changement (essais de PIN, empreinte), sans écraser le compte d'une autre page. */
async function update(device: Device) {
  mine = device;
  if ((await read<Device>("device"))?.deviceId === device.deviceId) await write("device", device);
}

export const loadReset = () => read<PendingReset>("reset");

export const requestOtp = (phone: string) => api("/auth/otp/request", { phone });
export const verifyOtp = (phone: string, code: string) =>
  api<{ otpToken: string; accountExists: boolean }>("/auth/otp/verify", { phone, code });

async function save(session: Session, key: DeviceKey, pin: string, fullName?: string) {
  setToken(session.accessToken);
  const name = fullName ?? (await api<{ full_name: string }>("/me")).full_name;
  const device: Device = {
    deviceId: session.deviceId,
    userId: session.userId,
    fullName: name,
    key: key.privateKey,
    pin: await hashPin(pin),
    failures: 0,
    lockedUntil: 0,
  };
  mine = device;
  await write("device", device);
  return device;
}

export async function register(otpToken: string, fullName: string, pin: string) {
  const key = await newDeviceKey();
  const session = await api<Session>("/auth/register", {
    otpToken,
    fullName,
    pin,
    devicePublicKey: key.publicKey,
    language: language(),
    platform: "web",
  });
  return save(session, key, pin, fullName);
}

export async function linkBrowser(otpToken: string, pin: string) {
  const key = await newDeviceKey();
  const session = await api<Session>("/auth/devices", { otpToken, pin, devicePublicKey: key.publicKey, platform: "web" });
  return save(session, key, pin);
}

/** Renvoie l'appareil si le changement est immédiat, sinon les garants qui doivent confirmer. */
export async function requestPinReset(otpToken: string, newPin: string) {
  const key = await newDeviceKey();
  const res = await api<Session & { requestId: string; status: string; guarantors?: Guarantor[] }>("/auth/pin-reset", {
    otpToken,
    newPin,
    devicePublicKey: key.publicKey,
    platform: "web",
  });
  if (res.status === "completed") return { device: await save(res, key, newPin), guarantors: [] };
  await write("reset", { requestId: res.requestId, key: key.privateKey, pin: await hashPin(newPin) } satisfies PendingReset);
  await remove("device");
  return { device: null, guarantors: res.guarantors ?? [] };
}

export async function checkPinReset(reset: PendingReset) {
  const res = await api<{ status: string; deviceId: string | null; guarantors: Guarantor[] }>(
    `/auth/pin-reset/${reset.requestId}`,
  );
  if (res.status === "completed" && res.deviceId) {
    const accessToken = await openSession(res.deviceId, reset.key);
    setToken(accessToken);
    const me = await api<{ id: string; full_name: string }>("/me");
    const device: Device = {
      deviceId: res.deviceId,
      userId: me.id,
      fullName: me.full_name,
      key: reset.key,
      pin: reset.pin,
      failures: 0,
      lockedUntil: 0,
    };
    mine = device;
    await write("device", device);
    await remove("reset");
    return { status: res.status, device, guarantors: [] as Guarantor[] };
  }
  if (res.status !== "pending") await remove("reset");
  return { status: res.status, device: null, guarantors: res.guarantors };
}

export const cancelPinReset = () => remove("reset");

async function openSession(deviceId: string, key: CryptoKey) {
  setToken(null);
  const { nonce } = await api<{ nonce: string }>("/auth/challenge", { deviceId });
  const session = await api<Session>("/auth/session", { deviceId, nonce, signature: await signChallenge(key, deviceId, nonce) });
  return session.accessToken;
}

function checkPause(device: Device) {
  const wait = device.lockedUntil - Date.now();
  if (wait > 0) throw new Error(tr("Trop d'essais. Réessayez dans {1} min.", Math.ceil(wait / 60_000)));
}

/** Vérifie le PIN dans le navigateur, avec pause de 5 minutes après 5 essais faux. */
export async function confirmPin(pin: string) {
  const device = await loadDevice();
  if (!device) throw new ApiError(401, tr("Ce navigateur n'est plus connecté."));
  checkPause(device);
  if (!(await verifyPin(device.pin, pin))) {
    const failures = device.failures + 1;
    const locked = failures >= MAX_FAILURES;
    await update({ ...device, failures: locked ? 0 : failures, lockedUntil: locked ? Date.now() + LOCK_MS : 0 });
    throw new Error(tr("PIN incorrect."));
  }
  await update({ ...device, failures: 0, lockedUntil: 0 });
  return device;
}

export async function enableBiometric() {
  const device = await loadDevice();
  const biometric = device && (await enroll(device.fullName));
  if (!biometric) throw new Error(tr("Empreinte non reconnue : rien n'a changé."));
  await update({ ...device, biometric });
}

export async function disableBiometric() {
  const device = await loadDevice();
  if (device) await update({ ...device, biometric: undefined });
}

/** À la place du PIN, avec la même pause après 5 PIN faux. */
export async function confirmBiometric() {
  const device = await loadDevice();
  if (!device?.biometric) throw new Error(tr("Empreinte non reconnue. Utilisez votre PIN."));
  checkPause(device);
  if (!(await recognize(device.biometric))) throw new Error(tr("Empreinte non reconnue. Utilisez votre PIN."));
  await update({ ...device, failures: 0 });
  return device;
}

/** Ouvre l'app avec le PIN, ou par empreinte si `pin` est absent. */
export async function unlock(pin?: string) {
  const device = await (pin === undefined ? confirmBiometric() : confirmPin(pin));
  await reopen(device);
  return device;
}

export async function forget() {
  setToken(null);
  const stored = await read<Device>("device");
  if (!mine || stored?.deviceId === mine.deviceId) await remove("device");
  mine = undefined;
}

let onRevoked = () => {};

/**
 * Navigateur inconnu du serveur (compte supprimé, autre navigateur lié) : on efface ce qui reste ici,
 * nom compris, sinon la page resterait bloquée sur l'ancien compte. Hors ligne, rien n'est effacé.
 */
async function reopen(device: Device) {
  try {
    setToken(await openSession(device.deviceId, device.key));
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      await forget();
      onRevoked();
    }
    throw e;
  }
}

/** `revoked` : appareil refusé par le serveur, à l'ouverture ou en cours d'usage. */
export function watchSession(revoked: () => void) {
  onRevoked = revoked;
  onUnauthorized(async () => {
    const device = await loadDevice();
    if (!device) return false;
    try {
      await reopen(device);
      return true;
    } catch {
      return false;
    }
  });
}
