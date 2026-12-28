"use client";
import { createClient } from "@/lib/supabase/client";

export default function Logout({ label }) {
  const out = async () => { await createClient().auth.signOut(); window.location.href = "/login"; };
  return <button type="button" onClick={out} className="rounded-lg bg-amber-400 text-black font-medium px-4 py-2 hover:bg-amber-300">{label}</button>;
}
