import type { Tr } from "@/lib/tr";
import { makeTr } from "@/lib/tr";
import { esc, sendEmail } from "@/lib/email";
import { fmtDateLong, fmtTime } from "@/lib/time";
import { contactPrefOf, type ContactPref } from "@/lib/contact";
import { accentOf } from "@/lib/theme";
import { siteUrl } from "@/lib/config";
import type { Appointment } from "@/lib/types";

export type NoticeKind = "confirmed" | "cancelled" | "moved";
export const NOTICE_KINDS: NoticeKind[] = ["confirmed", "cancelled", "moved"];

export function isNoticeKind(v: unknown): v is NoticeKind {
  return typeof v === "string" && (NOTICE_KINDS as string[]).includes(v);
}

/** Canal à utiliser: la préférence du client; à défaut WhatsApp s'il a un téléphone, sinon email. */
export function channelFor(
  appt: { contact_preference?: ContactPref | null; notes?: string | null },
  client: { phone?: string | null; email?: string | null } | null | undefined,
): ContactPref | null {
  const pref = contactPrefOf(appt);
  if (pref) return pref;
  if (client?.phone) return "whatsapp";
  if (client?.email) return "email";
  return null;
}

export interface NoticeInfo {
  clientName: string;
  startsAt: string;
  businessName: string;
  address?: string | null;
  serviceName?: string | null;
  staffName?: string | null;
  manageUrl?: string;
  bookUrl?: string;
}

/** Texte du message (WhatsApp, SMS ou email) selon l'événement. */
export function noticeText(kind: NoticeKind, tr: Tr, p: NoticeInfo): string {
  const date = fmtDateLong(p.startsAt, tr.lang);
  const time = fmtTime(p.startsAt, tr.lang);
  const service = p.serviceName
    ? p.staffName
      ? tr("Service : {service} avec {staff}.", { service: p.serviceName, staff: p.staffName })
      : tr("Service : {service}.", { service: p.serviceName })
    : "";
  const address = p.address ? tr("Adresse : {address}.", { address: p.address }) : "";
  const team = tr("L'équipe {business}", { business: p.businessName });
  const hello = tr("Bonjour {name},", { name: p.clientName });

  const manage = p.manageUrl ? tr("Pour annuler ou reporter votre rendez-vous : {link}", { link: p.manageUrl }) : "";
  const rebook = p.bookUrl ? tr("Pour prendre un nouveau rendez-vous : {link}", { link: p.bookUrl }) : "";

  const lines =
    kind === "confirmed"
      ? [
          hello,
          "",
          tr("Votre rendez-vous prévu le {date} à {time} chez {business} a bien été confirmé.", { date, time, business: p.businessName }),
          service,
          address,
          "",
          manage,
          tr("Nous vous attendons avec plaisir. En cas d'empêchement, merci de nous prévenir. À très bientôt !"),
          team,
        ]
      : kind === "cancelled"
        ? [
            hello,
            "",
            tr("Votre rendez-vous prévu le {date} à {time} chez {business} a été annulé.", { date, time, business: p.businessName }),
            "",
            rebook || tr("N'hésitez pas à nous contacter pour prendre un nouveau rendez-vous."),
            team,
          ]
        : [
            hello,
            "",
            tr("Votre rendez-vous chez {business} a été déplacé. Nouvelle date : {date} à {time}.", { date, time, business: p.businessName }),
            service,
            address,
            "",
            manage,
            tr("Si cette nouvelle date ne vous convient pas, merci de nous prévenir. À très bientôt !"),
            team,
          ];

  return lines.filter((l, i, arr) => l !== "" || (arr[i - 1] !== "" && i > 0)).join("\n");
}

function subjectFor(kind: NoticeKind, tr: Tr, p: NoticeInfo): string {
  const when = `${fmtDateLong(p.startsAt, tr.lang)} ${tr.lang === "en" ? "at" : "à"} ${fmtTime(p.startsAt, tr.lang)}`;
  return kind === "confirmed"
    ? tr("Rendez-vous confirmé : {when}", { when })
    : kind === "cancelled"
      ? tr("Rendez-vous annulé : {when}", { when })
      : tr("Rendez-vous déplacé : {when}", { when });
}

/**
 * Envoie automatiquement l'email de confirmation / d'annulation / de déplacement.
 * Résultat: "sent" (envoyé), "failed" (échec d'envoi) ou "none" (le client n'a pas d'email).
 */
export async function sendNoticeEmail(
  kind: NoticeKind,
  to: string | null | undefined,
  p: NoticeInfo & { logoUrl?: string | null; brandColor?: string | null },
): Promise<"sent" | "failed" | "none"> {
  if (!to) return "none";
  // Les emails partent en français, comme les rappels
  const tr = makeTr("fr");
  const text = noticeText(kind, tr, p);
  const color = accentOf(p.brandColor);
  const body = text
    .split("\n")
    .map((l) => (l === "" ? "" : `<p style="margin:0 0 6px">${esc(l)}</p>`))
    .join("\n")
    .replace(/\n\n/g, '<div style="height:10px"></div>');
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#0f172a">
${p.logoUrl ? `<img src="${esc(p.logoUrl)}" alt="" style="max-height:56px;max-width:160px;display:block;margin:0 0 12px">` : ""}<div style="border-top:4px solid ${color};padding-top:12px"></div>
<h2 style="margin:0 0 12px">${esc(p.businessName)}</h2>
${body}
</div>`;
  const res = await sendEmail({ to, subject: subjectFor(kind, tr, p), html, text });
  if (!res.ok) console.error("[notice email]", res.error);
  return res.ok ? "sent" : "failed";
}

const PREF_LABEL: Record<ContactPref, string> = { whatsapp: "WhatsApp", phone: "Appel téléphonique", email: "Email" };

export interface BookingAlertInfo {
  appointmentId: string;
  startsAt: string;
  businessName: string;
  serviceName?: string | null;
  staffName?: string | null;
  clientName: string;
  clientPhone?: string | null;
  clientEmail?: string | null;
  contactPref?: ContactPref | null;
  notes?: string | null;
  logoUrl?: string | null;
  brandColor?: string | null;
}

/**
 * Prévient l'intervenant et le propriétaire qu'un rendez-vous vient d'être pris en ligne
 * (confirmation automatique). Chaque envoi est indépendant: un échec n'empêche jamais les autres
 * et ne lève jamais d'erreur. Les adresses en double (même personne) ne reçoivent qu'un seul email.
 */
export async function sendBookingAlerts(
  recipients: (string | null | undefined)[],
  p: BookingAlertInfo,
): Promise<{ sent: number; failed: number }> {
  const seen = new Set<string>();
  const to = recipients
    .map((r) => (r ?? "").trim())
    .filter((r) => r && !seen.has(r.toLowerCase()) && (seen.add(r.toLowerCase()), true));
  if (!to.length) return { sent: 0, failed: 0 };

  const tr = makeTr("fr");
  const when = `${fmtDateLong(p.startsAt, "fr")} à ${fmtTime(p.startsAt, "fr")}`;
  const link = `${siteUrl()}/agenda/${p.appointmentId}`;
  const color = accentOf(p.brandColor);
  const rows: [string, string][] = [
    ["Client", p.clientName],
    ["Téléphone", p.clientPhone || "—"],
    ["Email", p.clientEmail || "—"],
    ["Préférence de contact", p.contactPref ? PREF_LABEL[p.contactPref] : "—"],
    ["Service", p.serviceName || "—"],
    ["Intervenant", p.staffName || "—"],
    ["Date et heure", when],
  ];
  if (p.notes) rows.push(["Message du client", p.notes]);

  const subject = tr("Nouveau rendez-vous : {client}, {when}", { client: p.clientName, when });
  const text = [
    tr("Un nouveau rendez-vous a été réservé en ligne et confirmé automatiquement."),
    "",
    ...rows.map(([k, v]) => `${k} : ${v}`),
    "",
    `Voir le rendez-vous : ${link}`,
  ].join("\n");
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#0f172a">
${p.logoUrl ? `<img src="${esc(p.logoUrl)}" alt="" style="max-height:56px;max-width:160px;display:block;margin:0 0 12px">` : ""}<div style="border-top:4px solid ${color};padding-top:12px"></div>
<h2 style="margin:0 0 12px">${esc(p.businessName)}</h2>
<p style="margin:0 0 12px">Un nouveau rendez-vous a été réservé en ligne et <strong>confirmé automatiquement</strong>.</p>
<table style="border-collapse:collapse;width:100%;background:#f1f5f9;border-radius:10px">
${rows
  .map(
    ([k, v]) =>
      `<tr><td style="padding:8px 12px;color:#64748b;font-size:13px;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:8px 12px;font-weight:bold;white-space:pre-line">${esc(v)}</td></tr>`,
  )
  .join("\n")}
</table>
<p style="margin:16px 0"><a href="${esc(link)}" style="display:inline-block;background:${color};color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">Voir le rendez-vous</a></p>
<p style="color:#64748b;font-size:13px">Si le bouton ne fonctionne pas, copiez ce lien : ${esc(link)}</p>
</div>`;

  let sent = 0;
  let failed = 0;
  await Promise.all(
    to.map(async (addr) => {
      try {
        const res = await sendEmail({ to: addr, subject, html, text });
        if (res.ok) sent++;
        else {
          failed++;
          console.error("[booking alert email]", res.error);
        }
      } catch (e) {
        failed++;
        console.error("[booking alert email]", e);
      }
    }),
  );
  return { sent, failed };
}
