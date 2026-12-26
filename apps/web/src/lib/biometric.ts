// Reconnaissance par l'appareil (empreinte, visage, Windows Hello) avec WebAuthn. Vérification locale,
// comme le PIN : elle ouvre l'app dans ce navigateur, elle ne connecte pas un nouvel appareil.
// WebAuthn accepte aussi le code de l'écran de verrouillage : l'écran d'activation le dit.
const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));

export async function biometricAvailable() {
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Crée la clé de l'appareil ; null si la personne n'est pas reconnue ou annule. */
export async function enroll(name: string): Promise<ArrayBuffer | null> {
  const created = await navigator.credentials
    .create({
      publicKey: {
        challenge: random(32),
        rp: { name: "Mchango" },
        user: { id: random(16), name, displayName: name },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        timeout: 60_000,
      },
    })
    .catch(() => null);
  return created ? (created as PublicKeyCredential).rawId : null;
}

/** Vrai si l'appareil a reconnu la personne (indicateur « user verified » de sa réponse). */
export async function recognize(id: ArrayBuffer): Promise<boolean> {
  const found = await navigator.credentials
    .get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: "public-key", id, transports: ["internal"] }],
        userVerification: "required",
        timeout: 60_000,
      },
    })
    .catch(() => null);
  if (!found) return false;
  const { authenticatorData } = (found as PublicKeyCredential).response as AuthenticatorAssertionResponse;
  return (new Uint8Array(authenticatorData)[32] & 0x04) !== 0;
}
