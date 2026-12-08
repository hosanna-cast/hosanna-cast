// Lien d'invitation réutilisable tant que le mot de passe n'est pas choisi (7 jours). Côté serveur uniquement.
import { createHmac, timingSafeEqual } from "crypto";

const sign = (data) => createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY).update(`activate:${data}`).digest("base64url");

export function makeActivation(userId) {
  const data = `${userId}.${Date.now() + 7 * 24 * 3600 * 1000}`;
  return `${data}.${sign(data)}`;
}

export function readActivation(token) {
  const [userId, exp, mac] = String(token || "").split(".");
  if (!mac || Number(exp) < Date.now()) return null;
  const a = Buffer.from(mac), b = Buffer.from(sign(`${userId}.${exp}`));
  return a.length === b.length && timingSafeEqual(a, b) ? userId : null;
}
