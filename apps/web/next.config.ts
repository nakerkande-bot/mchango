import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App des membres : tout se passe dans le navigateur (clé de l'appareil, PIN), rien à
  // personnaliser côté serveur.
  poweredByHeader: false,
  // Image Docker de production : serveur autonome (voir Dockerfile)
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
};

export default nextConfig;
