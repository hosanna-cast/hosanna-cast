// Manifest PWA : servi sur /manifest.webmanifest et lié automatiquement par Next.js
export default function manifest() {
  return {
    id: "/",
    name: "Hosanna Cast",
    short_name: "Hosanna Cast",
    description: "Project the Word, simply.",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#141414",
    theme_color: "#141414",
    lang: "fr",
    categories: ["productivity", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
