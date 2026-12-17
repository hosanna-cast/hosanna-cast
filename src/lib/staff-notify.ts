import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { esc, sendEmail } from "@/lib/email";
import { fmtDateLong, fmtTime } from "@/lib/time";
import { accentOf } from "@/lib/theme";
import { siteUrl } from "@/lib/config";
import { businessAccounts } from "@/lib/members";

export type StaffEvent = "new" | "moved" | "cancelled" | "removed";

const TITLES: Record<StaffEvent, string> = {
  new: "Nouveau rendez-vous",
  moved: "Rendez-vous déplacé",
  cancelled: "Rendez-vous annulé",
  removed: "Rendez-vous retiré de votre agenda",
};

/**
 * Prévient par email le membre concerné. Rien n'est envoyé s'il est suspendu, sans email,
 * ou s'il a fait l'action lui-même. Une erreur n'empêche jamais l'action en cours.
 */
export async function notifyStaff(event: StaffEvent, appointmentId: string, staffId: string, actorEmail?: string | null) {
  try {
    const admin = createAdminClient();
    const { data: appt } = await admin
      .from("appointments")
      .select("business_id, starts_at, status, client_id, service_id")
      .eq("id", appointmentId)
      .maybeSingle();
    if (!appt) return;
    const [{ data: staff }, { data: client }, { data: service }, { data: business }] = await Promise.all([
      admin.from("staff").select("*").eq("id", staffId).eq("business_id", appt.business_id).maybeSingle(),
      admin.from("clients").select("full_name, phone").eq("id", appt.client_id).maybeSingle(),
      admin.from("services").select("name").eq("id", appt.service_id).maybeSingle(),
      admin.from("businesses").select("name, brand_color").eq("id", appt.business_id).maybeSingle(),
    ]);
    if (!staff) return;
    const actor = (actorEmail ?? "").trim().toLowerCase();

    const when = `${fmtDateLong(appt.starts_at, "fr")} à ${fmtTime(appt.starts_at, "fr")}`;
    const link = event === "removed" ? `${siteUrl()}/agenda` : `${siteUrl()}/agenda/${appointmentId}`;
    const title = TITLES[event];
    const rows = [
      `Client : ${client?.full_name ?? "—"}`,
      `Téléphone : ${client?.phone ?? "—"}`,
      `Service : ${service?.name ?? "—"}`,
      `Date et heure : ${when}`,
      ...(event === "new" && appt.status === "pending" ? ["Statut : en attente de votre confirmation"] : []),
    ];
    const text = [`Bonjour ${staff.name},`, "", `${title} :`, ...rows, "", `Voir : ${link}`].join("\n");
    const color = accentOf(business?.brand_color);
    const to = ((staff.email as string | null) ?? "").trim();
    if (event === "cancelled") {
      // Hiérarchie : le manager du membre, sinon le propriétaire
      let boss: string[] = [];
      if (staff.manager_id) {
        const { data: manager } = await admin.from("staff").select("email, active").eq("id", staff.manager_id).eq("business_id", appt.business_id).maybeSingle();
        if (manager?.active && manager.email) boss = [String(manager.email).trim()];
      }
      if (!boss.length) {
        const accounts = await businessAccounts(admin, appt.business_id);
        boss = accounts.filter((a) => a.role === "owner").map((a) => a.email);
      }
      const bossText = [`Un rendez-vous de ${staff.name} a été annulé :`, ...rows, "", `Voir : ${link}`].join("\n");
      const bossHtml = `<div style="font-family:Arial,sans-serif">${bossText.split("\n").map(esc).join("<br>")}</div>`;
      for (const addr of boss) {
        const low = addr.toLowerCase();
        if (!addr || low === actor || low === to.toLowerCase()) continue;
        const r = await sendEmail({ to: addr, subject: `Annulation (${staff.name}) : ${when}`, html: bossHtml, text: bossText });
        if (!r.ok) console.error("[hierarchy email]", r.error);
      }
    }
    if (!to || !staff.active || to.toLowerCase() === actor) return;

    const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#0f172a">
<div style="border-top:4px solid ${color};padding-top:12px"></div>
<h2 style="margin:0 0 4px">${esc(business?.name ?? "")}</h2>
<p>Bonjour ${esc(staff.name)},</p>
<p><strong>${esc(title)}</strong></p>
<div style="background:#f1f5f9;border-radius:10px;padding:14px 16px;line-height:1.8">${rows.map(esc).join("<br>")}</div>
<p><a href="${esc(link)}" style="display:inline-block;background:${color};color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">Voir dans mon agenda</a></p>
</div>`;
    const res = await sendEmail({ to, subject: `${title} : ${when}`, html, text });
    if (!res.ok) console.error("[staff email]", res.error);
  } catch (e) {
    console.error("[staff email]", e);
  }
}
