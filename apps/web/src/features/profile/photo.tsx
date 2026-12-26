"use client";

import { type ReactNode, useEffect, useState } from "react";
import { labels, tr } from "@/lib/i18n";
import { postpone, saveMyPhoto, shrink, useMyPhoto, usePhotoRemoved } from "@/lib/photos";
import { Icon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { Action } from "@/components/ui-extra";

const REMOVED = labels({
  no_face: "L'équipe Mchango a retiré votre photo : on ne voit pas bien votre visage.",
  not_you: "L'équipe Mchango a retiré votre photo : elle montre une autre personne.",
  offensive: "L'équipe Mchango a retiré votre photo : elle n'est pas convenable.",
});

/**
 * Ajouter ou changer ma photo (spec/photos.md). `first` : à l'ouverture, avant l'accueil.
 * « Plus tard » laisse payer et confirmer ; le serveur refuse de créer, rejoindre ou signer sans photo.
 */
export function PhotoScreen({ name, first, done }: { name: string; first?: boolean; done?: () => void }) {
  const mine = useMyPhoto();
  const removed = REMOVED[usePhotoRemoved() ?? ""];
  const [chosen, setChosen] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => () => void (chosen && URL.revokeObjectURL(chosen.url)), [chosen]);

  const pick = async (file?: File) => {
    if (!file) return;
    setError("");
    try {
      const blob = await shrink(file, 480);
      setChosen({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="center photo">
      {chosen ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="avatar huge" src={chosen.url} alt={tr("Ma photo")} />
      ) : (
        <Avatar name={name} photo={mine} size="huge" />
      )}
      {removed && <p className="warning"><b>{removed}</b></p>}
      <h1>{first ? tr("Ajoutez votre photo") : tr("Ma photo")}</h1>
      <p>{tr("Montrez bien votre visage : les membres de vos tontines sauront à qui ils paient. Eux seuls verront la photo.")}</p>
      {error && <p className="error" role="alert">{error}</p>}
      {chosen && (
        <Action
          label={tr("Enregistrer ma photo")}
          run={async () => {
            await saveMyPhoto(chosen.blob);
            done?.();
          }}
        />
      )}
      <Pick camera primary={!chosen} pick={pick}>
        <Icon name="camera" />
        {tr("Prendre une photo")}
      </Pick>
      <Pick pick={pick}>{tr("Choisir une photo")}</Pick>
      {first && (
        <>
          <small>{tr("Sans photo, vous ne pouvez pas créer, rejoindre ou signer une tontine.")}</small>
          <button className="link" onClick={postpone}>
            {tr("Plus tard")}
          </button>
        </>
      )}
    </div>
  );
}

/** Un bouton qui ouvre l'appareil photo (téléphone) ou les fichiers. */
function Pick({ camera, primary, pick, children }: { camera?: boolean; primary?: boolean; pick: (f?: File) => void; children: ReactNode }) {
  return (
    <label className={`${primary ? "primary" : "secondary"} pick ${camera ? "camera" : ""}`}>
      {children}
      <input
        type="file"
        accept="image/*"
        capture={camera ? "user" : undefined}
        onChange={(e) => {
          pick(e.target.files?.[0]);
          // Choisir deux fois le même fichier doit marcher
          e.target.value = "";
        }}
      />
    </label>
  );
}
