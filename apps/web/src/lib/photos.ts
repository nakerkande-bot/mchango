import { useEffect, useState, useSyncExternalStore } from "react";
import { api, download, upload } from "./api";
import { tr } from "./i18n";

// Photos de profil (spec/photos.md). Une photo se lit avec la session : pas de simple <img src>.

/** L'adresse d'une photo change avec la photo : ce qui est téléchargé une fois le reste. */
const downloads = new Map<string, Promise<string>>();

function load(path: string) {
  let url = downloads.get(path);
  if (!url) {
    url = download(path).then((blob) => URL.createObjectURL(blob));
    // Un échec (réseau) ne reste pas : on réessaiera au prochain affichage
    url.catch(() => downloads.delete(path));
    downloads.set(path, url);
  }
  return url;
}

export function usePhoto(path?: string | null) {
  const [photo, setPhoto] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let current = true;
    load(path).then(
      (url) => current && setPhoto({ path, url }),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [path]);
  return photo && photo.path === path ? photo.url : null;
}

/** Ma photo : undefined tant qu'on ne sait pas, null si je n'en ai pas. */
let mine: string | null | undefined;
let postponed = false;
/** Motif, si l'équipe a retiré ma photo : no_face, not_you, offensive. */
let removed: string | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useMyPhoto = () => useSyncExternalStore(subscribe, () => mine, () => undefined);
export const usePhotoRemoved = () => useSyncExternalStore(subscribe, () => removed, () => null);
export const usePostponed = () => useSyncExternalStore(subscribe, () => postponed, () => false);

/** « Plus tard » : on ne redemande pas avant la prochaine ouverture. */
export function postpone() {
  postponed = true;
  changed();
}

/** À chaque ouverture : ai-je une photo ? Sans réseau, on ne bloque personne. */
export async function loadMyPhoto() {
  mine = undefined;
  postponed = false;
  changed();
  const me = await api<{ photo?: string | null; photoRemoved?: string | null }>("/me").catch(() => null);
  mine = me?.photo;
  removed = me?.photoRemoved ?? null;
  changed();
}

export async function saveMyPhoto(photo: Blob) {
  mine = (await upload<{ photo: string }>("/me/photo", photo)).photo;
  removed = null;
  changed();
}

/** Réduit une image (data chère) et la convertit en JPEG, ce qui retire aussi le lieu de la prise de vue. */
export async function shrink(file: File, max: number): Promise<Blob> {
  const unreadable = () => new Error(tr("Photo illisible."));
  const image = await createImageBitmap(file).catch(() => {
    throw unreadable();
  });
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(unreadable())), "image/jpeg", 0.8));
}
