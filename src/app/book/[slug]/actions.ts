"use server";

import { notifyStaff } from "@/lib/staff-notify";
import { clientLinks } from "@/lib/client-link";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSlots } from "@/lib/availability";
import { go, str, UUID_RE } from "@/lib/form";
import { syncReminder } from "@/lib/reminders";
import { allow, clientIp, fingerprint, verifyTurnstile } from "@/lib/rate-limit";
import { DATE_RE, TIME_RE, toUtc } from "@/lib/time";
import { getTr } from "@/lib/lang";
import { sendBookingAlerts, sendNoticeEmail } from "@/lib/notify";
import type { SupabaseClient } from "@supabase/supabase-js";

const CONTACT_PREFS = ["whatsapp", "phone", "email"] as const;
type ContactPref = (typeof CONTACT_PREFS)[number];
const CONTACT_PREF_LABEL: Record<ContactPref, string> = { whatsapp: "WhatsApp", phone: "Appel", email: "Email" };

/**
 * Ordre de passage "à tour de rôle": l'intervenant à qui on a attribué un rendez-vous (pour ce service)
 * le moins récemment passe en premier; un intervenant jamais attribué passe avant tout le monde;
 * à égalité, ordre alphabétique. Résultat: 1, 2, 3, 1, 2, 3...
 */
async function rotationOrder(
  admin: SupabaseClient,
  businessId: string,
  serviceId: string,
  cands: { id: string; name: string }[],
): Promise<{ id: string; name: string }[]> {
  if (cands.length <= 1) return cands;
  const lasts = await Promise.all(
    cands.map(async (c) => {
      const { data, error } = await admin
        .from("appointments")
        .select("created_at")
        .eq("business_id", businessId)
        .eq("service_id", serviceId)
        .eq("staff_id", c.id)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return error || !data?.created_at ? 0 : new Date(data.created_at as string).getTime();
    }),
  );
  const last = new Map(cands.map((c, i) => [c.id, lasts[i]]));
  return [...cands].sort((a, b) => (last.get(a.id)! - last.get(b.id)!) || a.name.localeCompare(b.name));
}

/**
 * Confirmation automatique: email au client, puis à l'intervenant et au propriétaire.
 * Ne lève jamais d'erreur: un email qui échoue ne doit pas bloquer la réservation.
 */
async function notifyAutoConfirmed(
  admin: SupabaseClient,
  business: { id: string; name: string; address: string | null; logo_url?: string | null; brand_color?: string | null },
  p: {
    appointmentId: string;
    startsAt: string;
    serviceId: string;
    staffId: string;
    name: string;
    phone: string;
    email: string;
    contactPref: ContactPref | null;
    notes: string;
  },
) {
  try {
    const { data: service } = await admin.from("services").select("name").eq("id", p.serviceId).maybeSingle();
    const withEmail = await admin.from("staff").select("name, email").eq("id", p.staffId).maybeSingle();
    // Colonne email absente (base pas encore mise à jour): on retombe sur le nom seul
    const staff = withEmail.error ? (await admin.from("staff").select("name").eq("id", p.staffId).maybeSingle()).data : withEmail.data;

    // Propriétaire: l'adresse email avec laquelle il s'est inscrit
    let ownerEmail: string | null = null;
    try {
      const { data: owner } = await admin
        .from("profiles")
        .select("id")
        .eq("business_id", business.id)
        .eq("role", "owner")
        .limit(1)
        .maybeSingle();
      if (owner) ownerEmail = (await admin.auth.admin.getUserById(owner.id as string)).data?.user?.email ?? null;
    } catch (e) {
      console.error("[auto-confirm owner]", e);
    }

    const serviceName = service?.name ?? null;
    const staffName = staff?.name ?? null;
    const staffEmail = (staff as { email?: string | null } | null)?.email ?? null;

    await Promise.allSettled([
      p.email
        ? sendNoticeEmail("confirmed", p.email, {
            clientName: p.name,
            startsAt: p.startsAt,
            businessName: business.name,
            address: business.address,
            serviceName,
            staffName,
            ...(await clientLinks(p.appointmentId)),
            logoUrl: business.logo_url,
            brandColor: business.brand_color,
          })
        : Promise.resolve("none"),
      sendBookingAlerts([staffEmail, ownerEmail], {
        appointmentId: p.appointmentId,
        startsAt: p.startsAt,
        businessName: business.name,
        serviceName,
        staffName,
        clientName: p.name,
        clientPhone: p.phone || null,
        clientEmail: p.email || null,
        contactPref: p.contactPref,
        notes: p.notes || null,
        logoUrl: business.logo_url,
        brandColor: business.brand_color,
      }),
    ]);
  } catch (e) {
    console.error("[auto-confirm]", e);
  }
}

export async function bookAppointment(formData: FormData) {
  const tr = await getTr();
  const slug = str(formData, "slug");
  const serviceId = str(formData, "service");
  let staffId = str(formData, "staff");
  // "Peu importe": le client n'a pas choisi d'intervenant, on répartit à tour de rôle
  const staffAny = str(formData, "staff_any") === "1";
  const date = str(formData, "date");
  const time = str(formData, "time");
  // Lien personnel d'un membre: on le garde si l'on revient sur la page après une erreur
  const avec = UUID_RE.test(str(formData, "avec")) ? str(formData, "avec") : "";
  const home = `/book/${slug}${avec ? `?avec=${avec}` : ""}`;
  const withLock = (q: string) => `/book/${slug}?${q}${avec ? `&avec=${avec}` : ""}`;
  const back = withLock(`service=${serviceId}&date=${date}&time=${time}&staff=${staffId}`);

  // Champ piège pour les robots: invisible pour les humains
  if (str(formData, "website")) redirect(home);

  const name = str(formData, "name").slice(0, 100);
  const phone = str(formData, "phone").slice(0, 30);
  const email = str(formData, "email").slice(0, 150).toLowerCase();
  const notes = str(formData, "notes").slice(0, 500);
  const consent = formData.get("consent") === "on" && !!email;
  const rawPref = str(formData, "contact_pref");
  const contactPref = (CONTACT_PREFS as readonly string[]).includes(rawPref) ? (rawPref as ContactPref) : null;

  if (!UUID_RE.test(serviceId) || !UUID_RE.test(staffId) || !DATE_RE.test(date) || !TIME_RE.test(time)) {
    go(home, "error", tr("Réservation invalide. Veuillez recommencer."));
  }
  if (avec && staffId !== avec) go(home, "error", tr("Réservation invalide. Veuillez recommencer."));
  if (!name) go(back, "error", tr("Entrez votre nom."));
  if (!phone && !email) go(back, "error", tr("Entrez un numéro de téléphone ou un email pour que nous puissions vous joindre."));
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) go(back, "error", tr("Adresse email invalide."));
  if (!contactPref) go(back, "error", tr("Choisissez comment vous préférez être contacté."));
  if ((contactPref === "whatsapp" || contactPref === "phone") && !phone) {
    go(back, "error", tr("Entrez votre numéro de téléphone pour être contacté par WhatsApp ou par appel."));
  }
  if (contactPref === "email" && !email) go(back, "error", tr("Entrez votre email pour être contacté par email."));

  // Captcha (actif dès que TURNSTILE_SECRET_KEY est défini)
  const ip = await clientIp();
  if (!(await verifyTurnstile(str(formData, "cf-turnstile-response"), ip))) {
    go(back, "error", tr("Vérification anti-robot échouée. Veuillez réessayer."));
  }

  const admin = createAdminClient();

  // Limites par adresse IP et par contact (email, à défaut téléphone)
  const contactKey = email ? fingerprint("email", email) : fingerprint("phone", phone.replace(/\D/g, ""));
  const okIp = await allow(admin, fingerprint("book-ip", ip), 6, 3600);
  const okContact = okIp && (await allow(admin, contactKey, 3, 3600));
  if (!okIp || !okContact) {
    go(back, "error", tr("Trop de tentatives. Réessayez dans une heure ou contactez l'établissement."));
  }

  const { data: business } = await admin.from("businesses").select("*").eq("slug", slug).maybeSingle();
  if (!business) redirect("/");

  // On revérifie que le créneau est toujours libre
  const daySlots = await getSlots(admin, { businessId: business.id, serviceId, date });
  const freeStaff = daySlots.filter((x) => x.time === time).map((x) => ({ id: x.staffId, name: x.staffName }));
  const requested = freeStaff.find((x) => x.id === staffId);
  if (!requested && !(staffAny && freeStaff.length)) {
    go(
      withLock(`service=${serviceId}&date=${date}`),
      "error",
      tr("Ce créneau n'est plus disponible. Choisissez-en un autre."),
    );
  }
  // Intervenants à essayer, dans l'ordre: celui choisi par le client, ou la rotation s'il n'a pas de préférence
  const candidates = staffAny ? await rotationOrder(admin, business.id, serviceId, freeStaff) : [requested!];

  const { data: service } = await admin
    .from("services")
    .select("duration_min, price_minor")
    .eq("id", serviceId)
    .eq("business_id", business.id)
    .single();
  if (!service) go(home, "error", tr("Service introuvable."));

  // Client existant (même email ou même téléphone) ou nouveau
  let client: { id: string; email: string | null; email_consent: boolean } | null = null;
  let matchedByEmail = false;
  if (email) {
    // ilike traite % et _ comme des jokers: on les échappe pour une comparaison exacte (insensible à la casse)
    const exactEmail = email.replace(/[\\%_]/g, "\\$&");
    const { data } = await admin
      .from("clients")
      .select("id, email, email_consent")
      .eq("business_id", business.id)
      .ilike("email", exactEmail)
      .limit(1)
      .maybeSingle();
    client = data;
    matchedByEmail = !!data;
  }
  if (!client && phone) {
    const { data } = await admin
      .from("clients")
      .select("id, email, email_consent")
      .eq("business_id", business.id)
      .eq("phone", phone)
      .limit(1)
      .maybeSingle();
    client = data;
  }
  if (!client) {
    const { data, error } = await admin
      .from("clients")
      .insert({
        business_id: business.id,
        full_name: name,
        phone: phone || null,
        email: email || null,
        email_consent: consent,
        consent_at: consent ? new Date().toISOString() : null,
      })
      .select("id, email, email_consent")
      .single();
    if (error || !data) go(back, "error", tr("Réservation impossible pour le moment. Réessayez dans un instant."));
    client = data;
  } else if (matchedByEmail && consent && !client.email_consent && email) {
    // Uniquement si la fiche a été retrouvée par cet email: on ne modifie JAMAIS l'email d'une fiche
    // retrouvée par téléphone depuis le formulaire public (sinon détournement des rappels).
    await admin
      .from("clients")
      .update({ email, email_consent: true, consent_at: new Date().toISOString() })
      .eq("id", client.id);
    client = { ...client, email, email_consent: true };
  }

  // Plafond de demandes en attente par client
  const { count: pendingCount } = await admin
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("business_id", business.id)
    .eq("client_id", client!.id)
    .eq("source", "online")
    .eq("status", "pending")
    .gte("starts_at", new Date().toISOString());
  if ((pendingCount ?? 0) >= 3) {
    go(
      home,
      "error",
      tr("Vous avez déjà plusieurs demandes en attente. Attendez la confirmation de l'établissement ou contactez-le."),
    );
  }

  const startsAt = toUtc(date, time);
  // Confirmation automatique (option des Paramètres, désactivée par défaut)
  const autoConfirm = (business as { auto_confirm?: boolean | null }).auto_confirm === true;
  const row = {
    business_id: business.id,
    client_id: client!.id,
    service_id: serviceId,
    starts_at: startsAt.toISOString(),
    ends_at: new Date(startsAt.getTime() + service!.duration_min * 60_000).toISOString(),
    status: autoConfirm ? "confirmed" : "pending",
    source: "online",
    price_minor: service!.price_minor,
  };
  const insertAppt = (staff: string, extra: Record<string, unknown>) =>
    admin.from("appointments").insert({ ...row, staff_id: staff, ...extra }).select("id, status, starts_at, staff_id").single();

  let appt: { id: string; status: string; starts_at: string; staff_id: string } | null = null;
  let error: { code?: string; message?: string } | null = null;
  for (const cand of candidates) {
    let r = await insertAppt(cand.id, { notes: notes || null, contact_preference: contactPref });
    if (r.error && (r.error.code === "42703" || r.error.code === "PGRST204")) {
      // La colonne contact_preference n'existe pas encore dans la base: on ne perd pas la demande,
      // la préférence est ajoutée aux notes du rendez-vous.
      const line = `Préférence de contact : ${CONTACT_PREF_LABEL[contactPref!]}`;
      r = await insertAppt(cand.id, { notes: [line, notes].filter(Boolean).join("\n").slice(0, 600) });
    }
    appt = r.data;
    error = r.error;
    // Créneau pris entre-temps pour cet intervenant: on passe au suivant dans la rotation
    if (!r.error || r.error.code !== "23P01") break;
  }
  if (error || !appt) {
    go(
      withLock(`service=${serviceId}&date=${date}`),
      "error",
      error?.code === "23P01"
        ? tr("Ce créneau vient d'être pris ou est complet. Choisissez-en un autre.")
        : tr("Réservation impossible pour le moment. Réessayez dans un instant."),
    );
  }
  staffId = appt!.staff_id;

  await syncReminder(admin, business.id, appt!, client!);
  if (autoConfirm) {
    await notifyAutoConfirmed(admin, business, {
      appointmentId: appt!.id,
      startsAt: appt!.starts_at,
      serviceId,
      staffId,
      name,
      phone,
      email: email || client!.email || "",
      contactPref,
      notes,
    });
  }
  // Demande en attente: le membre est prévenu pour la confirmer (la confirmation auto envoie déjà son email)
  if (!autoConfirm) await notifyStaff("new", appt!.id, staffId);
  redirect(`/book/${slug}/merci?id=${appt!.id}`);
}
