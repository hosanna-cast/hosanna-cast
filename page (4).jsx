import { getT } from "@/lib/i18n/server";
import LogoutButton from "./Logout";

export default async function Suspended() {
  const t = await getT();
  return (
    <main className="min-h-screen text-white flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">{t("sus.title")}</h1>
      <p className="text-sm text-neutral-300 max-w-sm">{t("sus.desc")}</p>
      <LogoutButton label={t("common.logout")} />
    </main>
  );
}
