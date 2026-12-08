import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeRole } from "@/lib/roles";
import { cookies } from "next/headers";
import { COOKIE } from "@/lib/i18n";
import { buildMessage, sendEmail } from "@/lib/welcomeMessage";

// E-mail de bienvenue à l'administrateur, une seule fois, après la création de son église
export async function POST(req) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const { data: m } = await db.from("memberships").select("role, churches(name)").eq("user_id", user.id).limit(1).maybeSingle();
  const admin = createAdminClient();
  if (!admin || !m?.churches || normalizeRole(m.role) !== "admin" || user.app_metadata?.welcome_sent) return NextResponse.json({ ok: false });
  try {
    const locale = (await cookies()).get(COOKIE)?.value;
    await sendEmail(user.email, buildMessage({ locale, role: "admin", name: "", church: m.churches.name, email: user.email, link: `${new URL(req.url).origin}/control`, isOwner: true }));
    await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, welcome_sent: true } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("welcome email:", e.message);
    return NextResponse.json({ ok: false });
  }
}
