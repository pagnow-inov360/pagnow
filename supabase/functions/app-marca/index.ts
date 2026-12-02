// Marca do app do cliente instalado no celular (white label): nome e ícone da empresa contratante.
// GET ?manifest=1&loja=<id>&o=<endereço do app>  -> manifest do PWA com o nome e o ícone da empresa
// GET ?icone=512|192|180&e=<empresa> (ou &loja=) -> ícone quadrado gerado a partir da logo enviada no Painel
// Nome: cores.app_nome (opcional, nome curto) ou nome_exibicao. Sem logo, usa o ícone padrão do app do cliente. Público: só expõe nome e logo, que o app já mostra.
// O ícone gerado fica guardado no bucket "marca" (<empresa>/app/<logo>-<tamanho>.png) e só é refeito
// quando a logo muda (outro arquivo).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };
const PADRAO = "https://app.pagnow.com.br/cliente/";
const SELF = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "") + "/functions/v1/app-marca";
const uuidOk = (s: unknown) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const TAM = new Set([512, 192, 180]);

// endereço do app aceito no manifest (o PWA só instala se o start_url for da mesma origem da página)
function base(o: string | null) {
  try {
    const u = new URL(o ?? "");
    const ok = u.protocol === "https:" && (u.hostname === "app.pagnow.com.br" || u.hostname.endsWith(".github.io")) || /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
    if (ok && /\/cliente\/$/.test(u.pathname)) return u.origin + u.pathname;
  } catch { /* usa o padrão */ }
  return PADRAO;
}

async function empresaDaLoja(loja: string) {
  const { data: l } = await db.from("locais").select("empresa_id, tipo, ativo").eq("id", loja).maybeSingle();
  if (!l || l.tipo !== "loja" || !l.ativo) return null;
  const { data: e } = await db.from("empresas").select("id, nome_exibicao, logo_path, cores").eq("id", l.empresa_id).single();
  return e;
}

// logo no centro de um quadrado: fundo escuro para logo clara, fundo branco para logo escura;
// logo com fundo próprio (sem transparência) usa a cor do canto. Fica dentro da zona segura do Android.
async function gerarIcone(logoPng: Uint8Array, tam: number) {
  const logo = await Image.decode(logoPng);
  const px = logo.bitmap, W = logo.width, H = logo.height;
  const canto = (x: number, y: number) => { const i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
  const cantos = [canto(0, 0), canto(W - 1, 0), canto(0, H - 1), canto(W - 1, H - 1)];
  const opaca = cantos.every((c) => c[3] > 200);
  let fundo: number[];
  if (opaca) fundo = cantos[0].slice(0, 3);
  else {
    let soma = 0, n = 0;
    for (let i = 0; i < px.length; i += 16) if (px[i + 3] > 128) { soma += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; n++; }
    fundo = n && soma / n > 0.6 ? [11, 11, 11] : [255, 255, 255];
  }
  const out = new Image(tam, tam).fill(Image.rgbaToColor(fundo[0], fundo[1], fundo[2], 255));
  const caixa = tam * (opaca ? 0.8 : 0.62);
  const k = Math.min(caixa / W, caixa / H);
  const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  logo.resize(w, h);
  out.composite(logo, Math.round((tam - w) / 2), Math.round((tam - h) / 2));
  return await out.encode(1);
}

async function icone(empresa: string, tam: number) {
  const { data: e } = await db.from("empresas").select("id, logo_path").eq("id", empresa).maybeSingle();
  if (!e?.logo_path) return null;
  const nome = e.logo_path.split("/").pop()!.replace(/\.\w+$/, "");
  const path = `${e.id}/app/${nome}-${tam}.png`;
  const pronto = await db.storage.from("marca").download(path);
  if (pronto.data) return new Uint8Array(await pronto.data.arrayBuffer());
  const logo = await db.storage.from("marca").download(e.logo_path);
  if (!logo.data) return null;
  const png = await gerarIcone(new Uint8Array(await logo.data.arrayBuffer()), tam);
  await db.storage.from("marca").upload(path, png, { contentType: "image/png", upsert: true });
  return png;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "GET") return new Response("use GET", { status: 405, headers: CORS });
  const u = new URL(req.url), q = u.searchParams;

  if (q.has("icone")) {
    const tam = Number(q.get("icone"));
    let e = q.get("e");
    const loja = q.get("loja");
    if (!uuidOk(e) && uuidOk(loja)) e = (await empresaDaLoja(loja!))?.id ?? null;
    let png: Uint8Array | null = null;
    if (TAM.has(tam) && uuidOk(e)) { try { png = await icone(e!, tam); } catch (err) { console.error("icone", err); } }
    if (!png) return Response.redirect(PADRAO + (tam === 180 ? "apple-touch-icon.png" : `icone-${tam === 192 ? 192 : 512}.png`), 302);
    if (q.get("ver") === "1") { // conferência: desenho em texto (48x48) do ícone gerado
      const im = (await Image.decode(png)).resize(48, 48); let t = "";
      for (let y = 1; y <= 48; y++) { for (let x = 1; x <= 48; x++) { const [r, g, b] = Image.colorToRGBA(im.getPixelAt(x, y)); const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; t += r > 200 && g > 160 && b < 90 ? "Y" : " .:-=+*#%@"[9 - Math.min(9, Math.floor(l * 10))]; } t += "\n"; }
      return new Response(t, { headers: { ...CORS, "Content-Type": "text/plain" } });
    }
    return new Response(png, { headers: { ...CORS, "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
  }

  if (q.has("manifest")) {
    const inicio = base(q.get("o"));
    const loja = q.get("loja");
    const e = uuidOk(loja) ? await empresaDaLoja(loja!) : null;
    const nome = (e?.cores?.app_nome || e?.nome_exibicao || "Minha loja").trim();
    const v = e?.logo_path ? encodeURIComponent(e.logo_path.split("/").pop()!.replace(/\.\w+$/, "")) : "";
    const ic = (t: number) => e?.logo_path ? `${SELF}?icone=${t}&e=${e.id}&v=${v}` : `${inicio}icone-${t}.png`;
    const icons = e?.logo_path
      ? [{ src: ic(192), sizes: "192x192", type: "image/png", purpose: "any" }, { src: ic(512), sizes: "512x512", type: "image/png", purpose: "any" }, { src: ic(512), sizes: "512x512", type: "image/png", purpose: "maskable" }]
      : [{ src: `${inicio}icone-192.png`, sizes: "192x192", type: "image/png", purpose: "any" }, { src: `${inicio}icone-512.png`, sizes: "512x512", type: "image/png", purpose: "any" }, { src: `${inicio}icone-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" }];
    const m = { id: inicio, name: nome, short_name: nome, start_url: inicio, scope: inicio, display: "standalone", background_color: "#0b0b0b", theme_color: "#0b0b0b", lang: "pt-BR", icons };
    return new Response(JSON.stringify(m), { headers: { ...CORS, "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
  }

  return new Response("parâmetro faltando", { status: 400, headers: CORS });
});
