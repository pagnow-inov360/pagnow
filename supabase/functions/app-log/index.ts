// Diagnóstico do app Android do caixa: recebe linhas de log (só grava, nunca lê). Limites de tamanho para evitar abuso.
import { createClient } from "jsr:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("use POST", { status: 405 });
  let b: any;
  try { b = await req.json(); } catch { return new Response("json", { status: 400 }); }
  if (b?.app !== "beep-caixa") return new Response("no", { status: 403 });
  const aparelho = String(b.aparelho ?? "").slice(0, 40);
  const versao = String(b.versao ?? "").slice(0, 20);
  const linhas = (Array.isArray(b.linhas) ? b.linhas : []).slice(0, 60).map((m: unknown) => ({ aparelho, versao, msg: String(m).slice(0, 4000) }));
  if (linhas.length) await db.from("app_logs").insert(linhas);
  return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
});
