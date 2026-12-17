import { TimeInput24 } from "@/components/TimeInput24";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getContext } from "@/lib/context";
import { loadRelated } from "@/lib/data";
import { fmtDateLong, fmtDateTime, fmtTime, mauDateStr, money } from "@/lib/time";
import { UUID_RE } from "@/lib/form";
import type { Appointment } from "@/lib/types";
import { Avatar, Card, Field, PageHeader, SectionTitle, btnDanger, btnPrimary, btnSecondary, inputCls } from "@/components/ui";
import { Alerts } from "@/components/Alerts";
import { Icon, type IconName } from "@/components/Icon";
import { SubmitButton } from "@/components/SubmitButton";
import { waLink, waNumber } from "@/lib/whatsapp";
import { PhoneActions } from "@/components/PhoneActions";
import { channelFor, isNoticeKind, noticeText, type NoticeKind } from "@/lib/notify";
import { moveAppointment, setStatus } from "../actions";
import { getTr } from "@/lib/lang";
import { statusLocked } from "@/lib/status-lock";
import { clientLinks } from "@/lib/client-link";
import { StatusBadge } from "@/components/StatusBadge";
import { contactPrefOf, notesWithoutPref } from "@/lib/contact";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return { title: tr("Rendez-vous") };
}

export default async function AppointmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; sig?: string; ok?: string; notify?: string; mail?: string }>;
}) {
  const tr = await getTr();
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID_RE.test(id)) notFound();
  const { supabase, businessId, business, user } = await getContext();

  const { data } = await supabase.from("appointments").select("*").eq("id", id).eq("business_id", businessId).maybeSingle();
  if (!data) notFound();
  const appt = data as Appointment;
  const related = await loadRelated(supabase, businessId, [appt]);
  const client = related.clients.get(appt.client_id);
  const service = related.services.get(appt.service_id);
  const staffList = [...related.staff.values()].filter((s) => s.active || s.id === appt.staff_id);
  const staff = related.staff.get(appt.staff_id);

  // Préférence réglée sur la fiche client (colonne facultative: sans elle, on lit celle du rendez-vous)
  const { data: clientPrefRow } = await supabase.from("clients").select("contact_preference").eq("id", appt.client_id).maybeSingle();
  const clientPref = (clientPrefRow as { contact_preference?: "whatsapp" | "phone" | "email" | null } | null)?.contact_preference ?? null;
  const apptPref = { contact_preference: clientPref ?? appt.contact_preference ?? null, notes: appt.notes };

  const { data: reminders } = await supabase
    .from("reminders")
    .select("status, send_at, sent_at, error")
    .neq("status", "cancelled") // les lignes annulées ne sont pas des rappels à afficher
    .eq("appointment_id", id)
    .order("created_at", { ascending: false })
    .limit(3);

  const locked = await statusLocked(supabase, businessId, user.email, appt.staff_id);
  const dateStr = mauDateStr(new Date(appt.starts_at));
  const timeStr = fmtTime(appt.starts_at, tr.lang);
  const isActive = appt.status === "pending" || appt.status === "confirmed";

  const reminderText =
    reminders && reminders.length
      ? reminders
          .map((r: { status: string; send_at: string; sent_at: string | null; error: string | null }) =>
            r.status === "sent"
              ? tr("Envoyé le {d}", { d: fmtDateTime(r.sent_at ?? r.send_at, tr.lang) })
              : r.status === "scheduled"
                ? tr("Prévu le {d}", { d: fmtDateTime(r.send_at, tr.lang) })
                : r.status === "failed"
                  ? tr("Échec d'envoi")
                  : tr("Annulé"),
          )
          .join(" · ")
      : client?.email
        ? client.email_consent
          ? tr("Aucun rappel prévu")
          : tr("Le client n'a pas donné son accord pour les emails")
        : tr("Pas d'email pour ce client");

  // Message à envoyer au client (confirmation, annulation ou déplacement)
  const links = appt.status === "confirmed" || appt.status === "cancelled" || isNoticeKind(sp.notify) ? await clientLinks(id) : {};
  const noticeKind: NoticeKind | null = isNoticeKind(sp.notify)
    ? sp.notify
    : appt.status === "confirmed"
      ? "confirmed"
      : appt.status === "cancelled"
        ? "cancelled"
        : null;
  const noticeMsg = noticeKind
    ? noticeText(noticeKind, tr, {
        clientName: client?.full_name ?? "",
        startsAt: appt.starts_at,
        businessName: business.name,
        address: business.address,
        serviceName: service?.name,
        staffName: staff?.name,
        ...links,
      })
    : "";
  const channel = channelFor(apptPref, client);
  const dial = (client?.phone ?? "").replace(/[^\d+]/g, "");
  const hasWa = !!waNumber(client?.phone);

  const rows: { icon: IconName; label: string; value: React.ReactNode }[] = [
    {
      icon: "sparkles",
      label: tr("Service"),
      value: `${service?.name ?? "—"} (${service?.duration_min ?? "?"} min) · ${money(appt.price_minor, tr.lang)}`,
    },
    { icon: "user", label: tr("Intervenant"), value: staff?.name ?? "—" },
    { icon: "globe", label: tr("Origine"), value: appt.source === "online" ? tr("Réservation en ligne") : tr("Saisi par l'équipe") },
    { icon: "bell", label: tr("Rappel email"), value: reminderText },
  ];
  const pref = contactPrefOf(apptPref);
  const prefLabel = pref ? { whatsapp: "WhatsApp", phone: tr("Appel téléphonique"), email: "Email" }[pref] : null;
  // Juste après l'intervenant, bien visible
  rows.splice(2, 0, {
    icon: pref === "email" ? "mail" : "phone",
    label: tr("Contact préféré"),
    value: (
      <span>
        {prefLabel ? <span className="font-semibold">{prefLabel}</span> : <span className="text-ink-500">{tr("Non précisé")}</span>}
        {client ? (
          <>
            {" · "}
            <Link href={`/clients/${client.id}`} className="font-semibold text-brand-700 hover:underline">
              {tr("Modifier")}
            </Link>
          </>
        ) : null}
      </span>
    ),
  });
  const visibleNotes = notesWithoutPref(appt.notes);
  if (visibleNotes) rows.push({ icon: "info", label: tr("Notes"), value: <span className="whitespace-pre-wrap">{visibleNotes}</span> });

  return (
    <div className="max-w-2xl">
      <PageHeader title={tr("Rendez-vous")} back={{ href: `/agenda?date=${dateStr}`, label: "Agenda" }} />
      <Alerts error={sp.error} ok={sp.ok} sig={sp.sig} />

      <Card className="mb-4 !p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-100 p-5 sm:p-6">
          <div>
            <div className="font-display text-3xl font-semibold tabular-nums tracking-tight text-ink-900">{timeStr}</div>
            <div className="mt-1 text-ink-500 first-letter:uppercase">{fmtDateLong(appt.starts_at, tr.lang)}</div>
          </div>
          <StatusBadge status={appt.status} />
        </div>

        <div className="flex items-center gap-3 border-b border-ink-100 px-5 py-4 sm:px-6">
          <Avatar name={client?.full_name ?? tr("Client")} />
          <div className="min-w-0 flex-1">
            {client ? (
              <Link href={`/clients/${client.id}`} className="truncate font-semibold text-ink-900 hover:text-brand-700">
                {client.full_name}
              </Link>
            ) : (
              <span className="font-semibold">—</span>
            )}
            {client?.phone || client?.email ? (
              <div className="mt-0.5 flex flex-col gap-0.5 text-sm text-ink-500">
                {client.phone ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="phone" className="h-3.5 w-3.5 shrink-0" />
                    <PhoneActions phone={client.phone} />
                  </span>
                ) : null}
                {client.email ? (
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <Icon name="mail" className="h-3.5 w-3.5 shrink-0" />
                    <a href={`mailto:${client.email}`} className="truncate font-medium text-brand-700 hover:underline">
                      {client.email}
                    </a>
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
          {client ? (
            <Link href={`/clients/${client.id}`} className="text-sm font-semibold text-brand-700 hover:text-brand-800">
              {tr("Voir la fiche")}
            </Link>
          ) : null}
        </div>

        <dl className="divide-y divide-ink-100">
          {rows.map((r) => (
            <div key={r.label} className="flex items-start gap-3 px-5 py-3.5 text-sm sm:px-6">
              <Icon name={r.icon} className="mt-0.5 h-4 w-4 text-ink-400" />
              <dt className="w-28 shrink-0 text-ink-500">{r.label}</dt>
              <dd className="min-w-0 flex-1 text-ink-900">{r.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {noticeKind ? (
        <Card className={`mb-4 ${sp.notify ? "ring-2 ring-brand-500" : ""}`}>
          <SectionTitle
            title={tr("Prévenir le client")}
            description={
              channel === "email"
                ? tr("Ce client préfère être contacté par email.")
                : channel === "phone"
                  ? tr("Ce client préfère être appelé par téléphone.")
                  : channel === "whatsapp"
                    ? tr("Ce client préfère WhatsApp : le message est prêt, il s'ouvre dans WhatsApp et vous n'avez plus qu'à l'envoyer.")
                    : tr("Ce client n'a ni téléphone ni email.")
            }
          />
          {channel === "email" ? (
            sp.mail === "sent" ? (
              <p className="flex items-center gap-2 text-sm font-medium text-brand-700">
                <Icon name="circle-check" className="h-4 w-4" />
                {tr("Email envoyé automatiquement à {email}.", { email: client?.email ?? "" })}
              </p>
            ) : (
              <>
                <p className="mb-4 text-sm text-ink-600">
                  {sp.mail === "failed"
                    ? tr("L'envoi automatique a échoué. Vous pouvez envoyer le message depuis votre messagerie.")
                    : sp.mail === "none"
                      ? tr("Ce client n'a pas d'email.")
                      : tr("L'email est envoyé automatiquement quand vous confirmez, annulez ou déplacez le rendez-vous.")}
                </p>
                {client?.email ? (
                  <a
                    href={`mailto:${client.email}?subject=${encodeURIComponent(tr("Votre rendez-vous"))}&body=${encodeURIComponent(noticeMsg)}`}
                    className={btnSecondary}
                  >
                    <Icon name="mail" className="h-4 w-4" />
                    {tr("Écrire un email")}
                  </a>
                ) : null}
              </>
            )
          ) : channel ? (
            <>
              <p className="mb-4 whitespace-pre-line rounded-xl bg-ink-50 p-4 text-sm leading-relaxed text-ink-700">{noticeMsg}</p>
              {channel === "phone" && dial ? (
                <p className="mb-3 text-sm text-ink-600">{tr("Appelez le client, ou envoyez-lui ce message par SMS ou WhatsApp.")}</p>
              ) : null}
              {dial ? (
                <div className="flex flex-wrap gap-2">
                  {channel === "phone" ? (
                    <a href={`tel:${dial}`} className={btnPrimary}>
                      <Icon name="phone" className="h-4 w-4" />
                      {tr("Appeler")}
                    </a>
                  ) : null}
                  {hasWa ? (
                    <a
                      href={waLink(client?.phone, noticeMsg)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={channel === "whatsapp" ? btnPrimary : btnSecondary}
                    >
                      <Icon name="share" className="h-4 w-4" />
                      {tr("Envoyer sur WhatsApp")}
                    </a>
                  ) : null}
                  <a href={`sms:${dial}?&body=${encodeURIComponent(noticeMsg)}`} className={btnSecondary}>
                    <Icon name="mail" className="h-4 w-4" />
                    {tr("Envoyer par SMS")}
                  </a>
                </div>
              ) : (
                <p className="text-sm text-ink-500">
                  {tr("Ce client n'a pas de numéro de téléphone.")}{" "}
                  {client ? (
                    <Link href={`/clients/${client.id}`} className="font-semibold text-brand-700 hover:underline">
                      {tr("Ajouter un numéro sur sa fiche")}
                    </Link>
                  ) : null}
                </p>
              )}
            </>
          ) : null}
        </Card>
      ) : null}

      <Card className="mb-4">
        <SectionTitle title={tr("Changer le statut")} />
        {locked ? (
          <p className="text-sm text-ink-500">{tr("Seule la personne concernée peut changer le statut.")}</p>
        ) : (
        <form action={setStatus} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={appt.id} />
          {appt.status === "pending" ? <SubmitButton name="status" value="confirmed">{tr("Confirmer")}</SubmitButton> : null}
          {isActive ? (
            <>
              <SubmitButton name="status" value="done" className={appt.status === "pending" ? btnSecondary : btnPrimary}>
                {tr("Terminé")}
              </SubmitButton>
              <SubmitButton name="status" value="no_show" className={btnSecondary}>
                {tr("Client absent")}
              </SubmitButton>
              <SubmitButton name="status" value="cancelled" className={btnDanger}>
                {tr("Annuler le rendez-vous")}
              </SubmitButton>
            </>
          ) : (
            <SubmitButton name="status" value="confirmed" className={btnSecondary}>
              {tr("Remettre en « Confirmé »")}
            </SubmitButton>
          )}
        </form>
        )}
      </Card>

      {isActive ? (
        <Card>
          <SectionTitle title={tr("Déplacer")} description={tr("Changez la date, l'heure ou l'intervenant.")} />
          <form action={moveAppointment} className="grid gap-4 sm:grid-cols-3">
            <input type="hidden" name="id" value={appt.id} />
            <Field label={tr("Date")}>
              <input type="date" name="date" required defaultValue={dateStr} className={inputCls} />
            </Field>
            <Field label={tr("Heure")}>
              <TimeInput24 name="time" required defaultValue={timeStr} className={inputCls} />
            </Field>
            <Field label={tr("Intervenant")}>
              <select name="staff_id" defaultValue={appt.staff_id} className={inputCls}>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-3">
              <SubmitButton className={btnSecondary}>{tr("Déplacer le rendez-vous")}</SubmitButton>
            </div>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
