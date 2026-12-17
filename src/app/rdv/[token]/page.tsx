import { BusinessLogo } from "@/components/BusinessLogo";
import { brandStyle } from "@/lib/theme";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { fmtDateTime, DATE_RE, mauDateStr } from "@/lib/time";
import { getSlots } from "@/lib/availability";
import { Card, btnDanger, btnPrimary, btnSecondary, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { Icon } from "@/components/Icon";
import { confirmByToken, cancelByToken, rescheduleByToken } from "./actions";
import { getTr } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return { title: tr("Votre rendez-vous"), robots: { index: false } };
}

export default async function TokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ done?: string; date?: string }>;
}) {
  const tr = await getTr();
  const { token } = await params;
  const sp = await searchParams;
  const admin = createAdminClient();

  const invalid = (
    <main className="frost-bg mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <Card className="text-center !p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sun-100 text-sun-700">
          <Icon name="alert" className="h-7 w-7" />
        </span>
        <h1 className="mt-4 font-display text-xl font-semibold tracking-tight">{tr("Lien invalide ou expiré")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">
          {tr("Contactez directement l'établissement pour modifier votre rendez-vous.")}
        </p>
      </Card>
    </main>
  );
  if (!/^[a-f0-9]{48}$/.test(token)) return invalid;

  const { data: reminder } = await admin
    .from("reminders")
    .select("appointment_id, token_expires_at")
    .eq("token", token)
    .maybeSingle();
  if (!reminder || (reminder.token_expires_at && new Date(reminder.token_expires_at) < new Date())) return invalid;

  const { data: appt } = await admin
    .from("appointments")
    .select("starts_at, status, business_id, service_id, staff_id")
    .eq("id", reminder.appointment_id)
    .maybeSingle();
  if (!appt) return invalid;

  const [{ data: business }, { data: service }, { data: staff }] = await Promise.all([
    admin.from("businesses").select("*").eq("id", appt.business_id).single(),
    admin.from("services").select("name").eq("id", appt.service_id).single(),
    admin.from("staff").select("name").eq("id", appt.staff_id).single(),
  ]);

  const future = new Date(appt.starts_at).getTime() > new Date().getTime();
  const active = appt.status === "pending" || appt.status === "confirmed";

  const open = future && active && sp.done !== "cancelled";
  const date = sp.date && DATE_RE.test(sp.date) ? sp.date : "";
  const slots = open && date ? await getSlots(admin, { businessId: appt.business_id, serviceId: appt.service_id, staffId: appt.staff_id, date }) : [];

  return (
    <main className="frost-bg mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12" style={brandStyle(business?.brand_color)}>
      <Card className="!p-0 overflow-hidden">
        <div className="flex items-center gap-4 bg-brand-800 px-6 py-6 text-white">
          {business?.logo_url ? <BusinessLogo name={business.name} logoUrl={business.logo_url} className="h-14 w-14" rounded="rounded-2xl" /> : null}
          <div className="min-w-0">
            <div className="text-sm text-brand-200">{tr("Votre rendez-vous chez")}</div>
            <h1 className="mt-0.5 font-display text-2xl font-semibold tracking-tight">{business?.name}</h1>
          </div>
        </div>

        <div className="p-6">
          <div className="mb-5 rounded-xl bg-ink-50 p-4 text-sm">
            <div className="font-display text-lg font-semibold text-ink-900 first-letter:uppercase">{fmtDateTime(appt.starts_at, tr.lang)}</div>
            <div className="mt-1 text-ink-600">
              {tr("{service} avec {staff}", { service: service?.name ?? "", staff: staff?.name ?? "" })}
            </div>
            {business?.address ? (
              <div className="mt-2 flex items-center gap-1.5 text-ink-500">
                <Icon name="pin" className="h-3.5 w-3.5" />
                {business.address}
              </div>
            ) : null}
          </div>

          {sp.done === "confirmed" ? (
            <p className="flex items-start gap-3 rounded-xl bg-brand-50 p-4 text-sm text-brand-800 ring-1 ring-inset ring-brand-200">
              <Icon name="circle-check" className="mt-0.5 h-4 w-4" />
              {tr("Merci, votre rendez-vous est confirmé.")}
            </p>
          ) : sp.done === "cancelled" || appt.status === "cancelled" ? (
            <p className="rounded-xl bg-ink-50 p-4 text-sm text-ink-700">
              {tr("Ce rendez-vous est annulé.")}
              {business?.phone ? ` ${tr("Pour reprendre rendez-vous, appelez le {phone}.", { phone: business.phone })}` : ""}
            </p>
          ) : !future || !active ? (
            <p className="text-sm text-ink-600">{tr("Ce rendez-vous ne peut plus être modifié en ligne.")}</p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              {appt.status === "pending" ? (
                <form action={confirmByToken} className="flex-1">
                  <input type="hidden" name="token" value={token} />
                  <SubmitButton className={`${btnPrimary} w-full py-3`}>{tr("Je confirme ma venue")}</SubmitButton>
                </form>
              ) : null}
              <form action={cancelByToken} className="flex-1">
                <input type="hidden" name="token" value={token} />
                <SubmitButton className={`${btnDanger} w-full py-3`}>{tr("Annuler")}</SubmitButton>
              </form>
            </div>
          )}

          {sp.done === "moved" ? (
            <p className="mt-4 rounded-xl bg-brand-50 p-4 text-sm text-brand-800">{tr("Votre demande de report est enregistrée. Elle attend la confirmation de l'établissement.")}</p>
          ) : null}

          {open ? (
            <div className="mt-6 border-t border-ink-100 pt-5">
              <h2 className="mb-2 font-semibold text-ink-900">{tr("Reporter mon rendez-vous")}</h2>
              <form method="get" className="flex gap-2">
                <input type="date" name="date" required min={mauDateStr(new Date())} defaultValue={date} className={inputCls} />
                <button type="submit" className={btnSecondary}>{tr("Voir les heures")}</button>
              </form>
              {sp.done === "taken" ? <p className="mt-3 text-sm text-ink-700">{tr("Ce créneau n'est plus disponible.")}</p> : null}
              {date && !slots.length ? <p className="mt-3 text-sm text-ink-600">{tr("Aucun créneau libre ce jour-là.")}</p> : null}
              {slots.length ? (
                <form action={rescheduleByToken} className="mt-3 flex gap-2">
                  <input type="hidden" name="token" value={token} />
                  <input type="hidden" name="date" value={date} />
                  <select name="time" required className={inputCls}>
                    {slots.map((s) => (
                      <option key={s.time} value={s.time}>{s.time}</option>
                    ))}
                  </select>
                  <SubmitButton className={btnPrimary}>{tr("Reporter")}</SubmitButton>
                </form>
              ) : null}
            </div>
          ) : null}

          {business?.slug ? (
            <a href={`/book/${business.slug}`} className="mt-5 block text-center text-sm font-semibold text-brand-700 hover:underline">
              {tr("Prendre un autre rendez-vous")}
            </a>
          ) : null}
        </div>
      </Card>
    </main>
  );
}
