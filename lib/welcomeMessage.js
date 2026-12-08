// Messages de bienvenue (e-mail Resend et WhatsApp). Côté serveur uniquement.
import { makeT } from "@/lib/i18n";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Lien à usage unique : la personne choisit elle-même son mot de passe (page /activate)
export async function passwordLink(admin, email, origin) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
  if (error) throw new Error(error.message);
  return `${origin}/activate?token_hash=${encodeURIComponent(data.properties.hashed_token)}`;
}

export function buildMessage({ locale, role, name, church, email, link, isOwner }) {
  const t = makeT(locale);
  const title = name ? t("wel.title", { name }) : t("wel.titleNoName");
  const paras = [t("wel.intro"), t(`wel.${role}.text`)];
  const rows = [[t("wel.church"), church], [t("wel.role"), t(`role.${role}`)], [t("wel.email"), email]];
  const cta = t(isOwner ? "wel.admin.cta" : "msg.choose");
  const note = isOwner ? "" : t("msg.expires");
  const text = [title, ...paras, t("wel.motto"), rows.map(([k, v]) => `${k} : ${v}`).join("\n"), `${cta} :\n${link}`, note].filter(Boolean).join("\n\n");
  const p = (s, style = "") => `<p style="margin:0 0 14px;${style}">${esc(s)}</p>`;
  const html = `<div style="background:#f5f5f4;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:540px;margin:0 auto;background:#fff;border:1px solid #e7e5e4;border-radius:14px;overflow:hidden">
<div style="background:#171717;padding:22px 24px;border-bottom:4px solid #fbbf24;font-size:24px;font-weight:bold;color:#fff">Hosanna <span style="color:#fbbf24">Cast</span></div>
<div style="padding:28px;color:#1f2937;font-size:15px;line-height:1.6">
<h2 style="color:#b45309;margin:0 0 16px;font-size:20px">${esc(title)}</h2>
${paras.map((x) => p(x)).join("")}${p(t("wel.motto"), "font-weight:bold;color:#b45309")}
${rows.map(([k, v]) => p(`${k} : ${v}`, "font-size:13px;color:#57534e")).join("")}
<p style="text-align:center;margin:22px 0"><a href="${esc(link)}" style="display:inline-block;background:#f59e0b;color:#111827;padding:13px 28px;border-radius:10px;text-decoration:none;font-weight:bold">${esc(cta)}</a></p>
${note ? p(note, "font-size:13px;color:#78716c") : ""}
</div></div></div>`;
  return { subject: t("msg.subject"), text, html };
}

export async function sendEmail(to, { subject, text, html }) {
  const key = process.env.RESEND_API_KEY, from = process.env.RESEND_FROM;
  if (!key || !from) throw new Error("RESEND_API_KEY / RESEND_FROM ?");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, text, html }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || `Resend ${res.status}`);
}

// Envoi à un membre : e-mail direct, ou texte renvoyé à l'admin pour WhatsApp
export async function deliver(admin, req, { channel, ...info }) {
  try {
    const link = await passwordLink(admin, info.email, new URL(req.url).origin);
    const msg = buildMessage({ ...info, link });
    if (channel === "whatsapp") return { channel, text: msg.text };
    await sendEmail(info.email, msg);
    return { channel };
  } catch (e) { return { channel, error: e.message }; }
}
