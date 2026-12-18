import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      { source: "/taches", destination: "/objectifs", permanent: true },
      { source: "/feuille-de-match", destination: "/matchs", permanent: true },
      { source: "/compos-gagnantes", destination: "/matchs", permanent: true },
      { source: "/temps-de-jeu", destination: "/matchs", permanent: true },
      { source: "/entrainement", destination: "/", permanent: true },
    ];
  },
  // Accès téléphone sur le Wi‑Fi local (Next 16 bloque sinon les assets /_next)
  allowedDevOrigins: [
    "192.168.99.152",
    "192.168.1.129",
    "192.168.0.1",
    "192.168.1.1",
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
