/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        // le service worker ne doit jamais rester en cache, sinon les mises à jour n'arrivent pas
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600" }],
      },
      {
        // Bibles : générées au build, elles ne changent presque jamais → 1 jour en cache, puis rafraîchies en arrière-plan
        source: "/bible/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        // dictionnaires du correcteur orthographique (copiés dans public/dict au démarrage / au build)
        source: "/dict/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }],
      },
      {
        source: "/flags/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }],
      },
      {
        // les fichiers de /public ne sont sinon pas mis en cache par le navigateur
        source: "/:logo(logo.png|logo-96.png)",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }],
      },
    ];
  },
};
export default nextConfig;
