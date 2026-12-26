import { tr } from "./i18n";
import { serverMessage } from "./i18n/server";
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let token: string | null = null;
let refresh: (() => Promise<boolean>) | null = null;

export const setToken = (value: string | null) => {
  token = value;
};
/** Appelé quand le jeton (15 min) a expiré : re-signe un défi puis rejoue la requête. */
export const onUnauthorized = (handler: () => Promise<boolean>) => {
  refresh = handler;
};

export async function api<T>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST", retry = true): Promise<T> {
  const sent = token;
  const res = await fetch(API_URL + path, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(sent ? { Authorization: `Bearer ${sent}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  }).catch(() => {
    throw new ApiError(0, tr("Pas de connexion au serveur. Vérifiez le réseau."));
  });
  if (res.status === 401 && sent && retry && refresh && (await refresh())) {
    return api<T>(path, body, method, false);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, (data?.message && serverMessage(String(data.message))) ?? tr("Une erreur est survenue."));
  return data as T;
}

/** Lecture d'une image réservée aux membres (photo de profil). */
export async function download(path: string, retry = true): Promise<Blob> {
  const res = await fetch(API_URL + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (res.status === 401 && retry && refresh && (await refresh())) return download(path, false);
  if (!res.ok) throw new ApiError(res.status, "");
  return res.blob();
}

/** Envoi d'un fichier en octets bruts (photo). */
export async function upload<T = void>(path: string, file: Blob): Promise<T> {
  // Une lecture d'abord : renouvelle le jeton s'il a expiré, avant d'envoyer la photo
  await api("/me");
  const res = await fetch(API_URL + path, {
    method: "POST",
    headers: { "Content-Type": file.type, Authorization: `Bearer ${token}` },
    body: file,
  });
  if (!res.ok) throw new ApiError(res.status, serverMessage((await res.json().catch(() => null))?.message ?? tr("La photo n'a pas pu être envoyée.")));
  return (await res.json().catch(() => null)) as T;
}
