"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import LangSwitch from "../LangSwitch";

// Étape de confirmation : le lien n'est utilisé qu'au clic (les aperçus WhatsApp/e-mail ne le consomment pas)
function Activate() {
  const t = useT();
  const token = useSearchParams().get("token_hash") || "";
  return (
    <main className="min-h-screen bg-neutral-900 text-white flex flex-col items-center justify-center p-6 text-center">
      <LangSwitch className="absolute top-4 right-4" />
      <img src="/logo-96.png" alt="" className="h-14 w-14 mb-4" />
      <h1 className="text-2xl font-semibold mb-2">{t("msg.subject")}</h1>
      <p className="text-neutral-300 mb-6 max-w-sm">{t("msg.activate")}</p>
      <button disabled={!token} onClick={() => location.assign(`/auth/callback?type=recovery&token_hash=${encodeURIComponent(token)}`)}
        className="rounded-lg bg-amber-400 text-black font-semibold px-6 py-3 hover:bg-amber-300 disabled:opacity-50">{t("msg.choose")}</button>
    </main>
  );
}
export default function Page() { return <Suspense fallback={null}><Activate /></Suspense>; }
