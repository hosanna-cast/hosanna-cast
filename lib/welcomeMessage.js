// Messages de bienvenue (e-mail Resend et WhatsApp). Côté serveur uniquement.
import { makeT } from "@/lib/i18n";
import { makeActivation } from "@/lib/activation";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function part(locale, { role, name, church, email, link, isOwner, reset }) {
  const t = makeT(locale);
  const title = reset ? t("msg.resetSubject") : name ? t("wel.title", { name }) : t("wel.titleNoName");
  const paras = reset ? [t("msg.resetText")] : [t("wel.intro"), t(`wel.${role}.text`)];
  const rows = [[`⛪ ${t("wel.church")}`, church], [`🙋 ${t("wel.role")}`, t(`role.${role}`)], [`📧 ${t("wel.email")}`, email]];
  const cta = t(isOwner ? "wel.admin.cta" : "msg.choose");
  const note = isOwner ? "" : t("msg.expires");
  const text = [title, ...paras, reset ? "" : t("wel.motto"), rows.map(([k, v]) => `${k} : ${v}`).join("\n"), `👉 ${cta} :\n${link}`, note].filter(Boolean).join("\n\n");
  const p = (s, style = "") => `<p style="margin:0 0 14px;${style}">${esc(s)}</p>`;
  const flag = `<img src="${esc(new URL(link).origin)}/flag-${locale === "en" ? "gb" : "fr"}.png" width="28" alt="${locale === "en" ? "English" : "Français"}" style="display:block;margin:0 0 12px;height:auto">`;
  const html = `<div lang="${locale}" style="padding:28px;color:#1f2937;font-size:15px;line-height:1.6">
${flag}
<h2 style="color:#b45309;margin:0 0 16px;font-size:20px">${esc(title)}</h2>
${paras.map((x) => p(x)).join("")}${reset ? "" : p(t("wel.motto"), "font-weight:bold;color:#b45309")}
${rows.map(([k, v]) => p(`${k} : ${v}`, "font-size:13px;color:#57534e")).join("")}
<p style="text-align:center;margin:22px 0"><a href="${esc(link)}" style="display:inline-block;background:#f59e0b;color:#111827;padding:13px 28px;border-radius:10px;text-decoration:none;font-weight:bold">${esc(cta)}</a></p>
${note ? p(note, "font-size:13px;color:#78716c") : ""}
</div>`;
  return { subject: t(reset ? "msg.resetSubject" : "msg.subject"), text, html };
}

// E-mail bilingue : anglais d'abord, puis français
export function buildEmail(info) {
  const en = part("en", info), fr = part("fr", info);
  const html = `<div style="background:#f5f5f4;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:540px;margin:0 auto;background:#fff;border:1px solid #e7e5e4;border-radius:14px;overflow:hidden">
<div style="background:#171717;padding:22px 24px;border-bottom:4px solid #fbbf24;font-size:24px;font-weight:bold;color:#fff">Hosanna <span style="color:#fbbf24">Cast</span></div>
${en.html}
<hr style="border:0;border-top:1px solid #e7e5e4;margin:0 28px">
${fr.html}
</div></div>`;
  return { subject: `${en.subject} / ${fr.subject}`, text: `🇬🇧\n\n${en.text}\n\n———\n\n🇫🇷\n\n${fr.text}`, html };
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
export async function deliver(req, { channel, userId, ...info }) {
  try {
    const link = `${new URL(req.url).origin}/api/activate?k=${encodeURIComponent(makeActivation(userId))}`;
    if (channel === "whatsapp") return { channel, text: part(info.locale, { ...info, link }).text };
    await sendEmail(info.email, buildEmail({ ...info, link }));
    return { channel };
  } catch (e) { return { channel, error: e.message }; }
}
