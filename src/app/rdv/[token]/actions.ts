"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { str } from "@/lib/form";
import { notifyStaff } from "@/lib/staff-notify";
import { getSlots } from "@/lib/availability";
import { syncReminder } from "@/lib/reminders";
import { DATE_RE, TIME_RE, toUtc } from "@/lib/time";

// Les liens des emails passent par un bouton (formulaire) et non par un simple lien,
// pour éviter qu'un robot de messagerie qui "visite" le lien annule le rendez-vous.
export async function confirmByToken(formData: FormData) {
  const token = str(formData, "token");
  if (!/^[a-f0-9]{48}$/.test(token)) redirect("/");
  const admin = createAdminClient();
  const { data } = await admin.rpc("confirm_appointment_by_token", { p_token: token });
  redirect(`/rdv/${token}${data ? "?done=confirmed" : ""}`);
}

export async function cancelByToken(formData: FormData) {
  const token = str(formData, "token");
  if (!/^[a-f0-9]{48}$/.test(token)) redirect("/");
  const admin = createAdminClient();
  const { data } = await admin.rpc("cancel_appointment_by_token", { p_token: token });
  if (data) {
    const { data: reminder } = await admin.from("reminders").select("appointment_id").eq("token", token).maybeSingle();
    if (reminder) {
      const { data: appt } = await admin.from("appointments").select("staff_id").eq("id", reminder.appointment_id).maybeSingle();
      if (appt) await notifyStaff("cancelled", reminder.appointment_id, appt.staff_id);
    }
  }
  redirect(`/rdv/${token}${data ? "?done=cancelled" : ""}`);
}

/** Le client choisit un autre créneau (même service, même intervenant). La demande repasse « en attente ». */
export async function rescheduleByToken(formData: FormData) {
  const token = str(formData, "token");
  const date = str(formData, "date");
  const time = str(formData, "time");
  if (!/^[a-f0-9]{48}$/.test(token)) redirect("/");
  const back = `/rdv/${token}`;
  if (!DATE_RE.test(date) || !TIME_RE.test(time)) redirect(back);

  const admin = createAdminClient();
  const { data: reminder } = await admin.from("reminders").select("appointment_id, token_expires_at").eq("token", token).maybeSingle();
  if (!reminder || (reminder.token_expires_at && new Date(reminder.token_expires_at) < new Date())) redirect(back);
  const { data: appt } = await admin
    .from("appointments")
    .select("id, business_id, client_id, service_id, staff_id, status, starts_at, ends_at")
    .eq("id", reminder!.appointment_id)
    .maybeSingle();
  if (!appt || !["pending", "confirmed"].includes(appt.status) || new Date(appt.starts_at) < new Date()) redirect(back);

  const slots = await getSlots(admin, { businessId: appt!.business_id, serviceId: appt!.service_id, staffId: appt!.staff_id, date });
  if (!slots.some((s) => s.time === time)) redirect(`${back}?date=${date}&done=taken`);

  const start = toUtc(date, time);
  const duration = new Date(appt!.ends_at).getTime() - new Date(appt!.starts_at).getTime();
  const { error } = await admin
    .from("appointments")
    .update({ starts_at: start.toISOString(), ends_at: new Date(start.getTime() + duration).toISOString(), status: "pending" })
    .eq("id", appt!.id);
  if (error) redirect(`${back}?date=${date}&done=taken`);

  const { data: client } = await admin.from("clients").select("email, email_consent").eq("id", appt!.client_id).maybeSingle();
  await syncReminder(admin, appt!.business_id, { id: appt!.id, status: "pending", starts_at: start.toISOString() }, client ?? {});
  // Le lien utilisé reste valable jusqu'au lendemain du nouveau créneau
  await admin.from("reminders").update({ token_expires_at: new Date(start.getTime() + 24 * 3_600_000).toISOString() }).eq("token", token);
  await notifyStaff("moved", appt!.id, appt!.staff_id);
  redirect(`${back}?done=moved`);
}
