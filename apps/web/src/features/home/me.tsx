"use client";

import { tr } from "@/lib/i18n";
import { useMyPhoto } from "@/lib/photos";
import { BiometricSetting } from "@/features/auth/biometric";
import { Icon } from "@/components/icons";
import { Avatar, Brand, Languages } from "@/components/ui";

/** Page « Moi » : ma photo, ma langue, mes documents, et la sécurité de ce navigateur. */
export function Me({ name, go, lock, signOut }: { name: string; go: (to: string) => void; lock: () => void; signOut: () => void }) {
  const photo = useMyPhoto();
  return (
    <>
      <h1>{tr("Moi")}</h1>
      <div className="center">
        <button className="me" onClick={() => go("photo")} aria-label={tr("Ma photo")} title={tr("Ma photo")}>
          <Avatar name={name} photo={photo} size="big" />
          <Icon name="camera" size={16} />
        </button>
        <h2>{name}</h2>
      </div>
      <Languages saved />
      <div className="settings">
        <button className="link" onClick={() => go("attestation")}>
          <Icon name="badge" />
          {tr("Attestation de régularité")}
          <Icon name="chevron" size={18} />
        </button>
        <button className="link" onClick={() => go("feedback")}>
          <Icon name="star" />
          {tr("Donner mon avis")}
          <Icon name="chevron" size={18} />
        </button>
      </div>
      <BiometricSetting />
      <div className="settings">
        <button className="link" onClick={lock}>
          <Icon name="lock" />
          {tr("Verrouiller")}
        </button>
        <button
          className="link danger"
          onClick={() => {
            if (window.confirm(tr("Pour revenir, il faudra un code reçu par SMS et votre PIN."))) signOut();
          }}
        >
          <Icon name="leave" />
          {tr("Se déconnecter de ce navigateur")}
        </button>
      </div>
      <footer>
        <Brand />
      </footer>
    </>
  );
}
