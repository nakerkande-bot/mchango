import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App des membres : tout se passe dans le navigateur (clé de l'appareil, PIN), rien à
  // personnaliser côté serveur.
  poweredByHeader: false,
};

export default nextConfig;
