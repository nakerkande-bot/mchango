import { tr } from "./i18n";
const b64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const utf8 = (text: string) => new TextEncoder().encode(text);

export interface DeviceKey {
  privateKey: CryptoKey;
  publicKey: string;
}

/** Clé Ed25519 du navigateur. La clé privée n'est pas exportable, même par le code de la page. */
export async function newDeviceKey(): Promise<DeviceKey> {
  if (!globalThis.crypto?.subtle) throw new Error(tr("Ouvrez Mchango avec une adresse sécurisée (https)."));
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]).catch(() => {
    throw new Error(tr("Ce navigateur est trop ancien pour Mchango. Mettez-le à jour."));
  })) as CryptoKeyPair;
  return { privateKey: pair.privateKey, publicKey: b64(await crypto.subtle.exportKey("raw", pair.publicKey)) };
}

/** Message signé pour ouvrir une session (spec/auth.md). */
export async function signChallenge(key: CryptoKey, deviceId: string, nonce: string) {
  return b64(await crypto.subtle.sign({ name: "Ed25519" }, key, utf8(`mchango-auth-v1\n${deviceId}\n${nonce}`)));
}

/** Mêmes règles que le serveur (apps/api/src/auth/pin.ts). */
export function pinWeakness(pin: string): string | null {
  if (!/^\d{6}$/.test(pin)) return tr("Le PIN doit contenir exactement 6 chiffres.");
  if (/^(\d)\1{5}$/.test(pin)) return tr("Le PIN ne doit pas répéter un seul chiffre.");
  const d = [...pin].map(Number);
  const follows = (step: number) => d.every((n, i) => i === 0 || n === (d[i - 1] + step) % 10);
  if (follows(1) || follows(9)) return tr("Le PIN ne doit pas être une suite (123456, 987654…).");
  return null;
}

export interface PinHash {
  salt: string;
  digest: string;
}

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey("raw", utf8(pin), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 600_000 }, key, 256));
}

export async function hashPin(pin: string): Promise<PinHash> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), digest: await derive(pin, salt) };
}

export const verifyPin = async (stored: PinHash, pin: string) => (await derive(pin, fromB64(stored.salt))) === stored.digest;
