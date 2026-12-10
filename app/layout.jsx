import "./globals.css";
import { getLocale } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";

// openGraph : image affichée par WhatsApp (et autres) quand on partage un lien du site
const description = "Bible verses, songs and announcements on your church screen, controlled live from any device.";

export const metadata = {
  title: "Hosanna Cast",
  description,
  openGraph: { title: "Hosanna Cast", siteName: "Hosanna Cast", description, images: [{ url: "/og-image-v2.png", width: 1200, height: 630 }] },
};

export default async function RootLayout({ children }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body>
        <I18nProvider locale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
