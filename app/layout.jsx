import "./globals.css";
import { getLocale } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";
import RegisterSW from "./RegisterSW";

// openGraph : image affichée par WhatsApp (et autres) quand on partage un lien du site
const description = "Bible verses, songs and announcements on your church screen, controlled live from any device.";

export const metadata = {
  title: "Hosanna Cast",
  description,
  applicationName: "Hosanna Cast",
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "Hosanna Cast", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  openGraph: { title: "Hosanna Cast", siteName: "Hosanna Cast", description, images: [{ url: "/og-image.png", width: 1200, height: 630 }] },
};

export const viewport = { themeColor: "#141414", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body>
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <RegisterSW />
      </body>
    </html>
  );
}
