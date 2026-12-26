"use client";

import { useCallback, useEffect, useState } from "react";
import { disableBiometric, enableBiometric, loadDevice } from "@/lib/auth";
import { biometricAvailable } from "@/lib/biometric";
import { tr } from "@/lib/i18n";
import { Action } from "@/components/ui-extra";

/** null : pas de capteur (ou pas encore lu) ; sinon, option activée ou non dans ce navigateur. */
export function useBiometric() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const reload = useCallback(
    () => Promise.all([biometricAvailable(), loadDevice()]).then(([available, device]) => setEnabled(available ? !!device?.biometric : null)),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return { enabled, reload };
}

export function BiometricSetting() {
  const { enabled, reload } = useBiometric();
  if (enabled === null) return null;
  return (
    <Action
      secondary
      label={enabled ? tr("Couper l'ouverture par empreinte") : tr("Ouverture par empreinte")}
      run={async () => {
        if (enabled) {
          if (!window.confirm(tr("Vous ouvrirez Mchango avec votre PIN seulement."))) return;
          await disableBiometric();
        } else {
          if (!window.confirm(tr("Votre PIN reste valable à tout moment. Attention : toute empreinte, tout visage ou le code de verrouillage de cet appareil pourra ouvrir Mchango. Ne l'activez pas si quelqu'un d'autre peut déverrouiller cet appareil."))) return;
          await enableBiometric();
        }
        await reload();
      }}
    />
  );
}
