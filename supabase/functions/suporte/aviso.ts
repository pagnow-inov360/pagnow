// Aviso para a equipe PagNow quando Caio ou Téo não resolvem: e-mail para quem está em kit_admins,
// de suporte@inov360.com.br, com o link para abrir a conversa com o cliente no WhatsApp.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { emailOk, enviar } from "../_shared/smtp.ts";

const POR_HORA = 20; // acima disso o chamado fica só no painel, para não encher a caixa de e-mail
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const PAINEL = "https://app.pagnow.com.br/pagnow/#suporte";

export type Pedido = { tipo: string; empresa: string; nome?: string; telefone?: string; resumo: string; detalhes?: string; etapa?: string | null; atendente: string };

// número com 55 para o wa.me
export function whats(t?: string) {
  const d = String(t ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return "https://wa.me/55" + d;
  return d.length === 12 || d.length === 13 ? "https://wa.me/" + d : null;
}

export function carta(p: Pedido) {
  const link = whats(p.telefone);
  const linhas = [["Empresa", p.empresa], ["Quem", [p.nome, p.telefone].filter(Boolean).join(" · ")], ["Etapa do teste", p.etapa ?? ""], ["O que houve", p.resumo], ["Detalhes", p.detalhes ?? ""], ["Atendente", p.atendente]].filter(([, v]) => v);
  const uma = (t: string) => t.replace(/\s+/g, " ").trim();
  return {
    assunto: uma(`Suporte PagNow: ${p.tipo} · ${p.empresa}`).slice(0, 120),
    texto: [...linhas.map(([n, v]) => `${n}: ${v}`), "", ...(link ? [`Falar com o cliente: ${link}`] : []), `Ver o chamado: ${PAINEL}`].join("\n"),
    html: `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#16181d"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px"><tr><td align="center" style="background:#0b0c0e;border-radius:16px 16px 0 0;padding:22px;font-size:22px;font-weight:bold;color:#ffffff">Pag<span style="color:#ffd60a">Now</span></td></tr><tr><td style="padding:28px 32px 32px;font-size:16px;line-height:24px"><b style="font-size:18px">${esc(p.tipo)}</b>${linhas.map(([n, v]) => `<div style="margin-top:14px"><span style="font-size:13px;color:#5b616e">${n}</span><br>${esc(v)}</div>`).join("")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px">${link ? `<tr><td align="center" style="background:#ffd60a;border-radius:12px"><a href="${link}" style="display:block;padding:14px;color:#0b0c0e;font-weight:bold;text-decoration:none">Falar com o cliente no WhatsApp</a></td></tr>` : ""}<tr><td align="center" style="padding-top:14px"><a href="${PAINEL}" style="color:#16181d">Ver o chamado no painel</a></td></tr></table></td></tr></table></td></tr></table></body></html>`,
  };
}

export async function avisarEquipe(db: SupabaseClient, p: Pedido) {
  try {
    const { count } = await db.from("suporte_registros").select("id", { count: "exact", head: true }).in("acao", ["chamado", "pedir_ajuda"]).or("tipo_chamado.is.null,tipo_chamado.neq.atendimento").gte("criado_em", new Date(Date.now() - 3600_000).toISOString());
    if ((count ?? 0) > POR_HORA) return;
    const { data } = await db.rpc("email_segredo");
    const c = Array.isArray(data) ? data[0] : data;
    if (!c?.senha) return console.error("suporte aviso: e-mail de envio não está ligado");
    const { data: equipe } = await db.from("kit_admins").select("user_id");
    for (const { user_id } of equipe ?? []) {
      const { data: u } = await db.auth.admin.getUserById(user_id);
      const para = u?.user?.email;
      if (emailOk(para)) await enviar({ host: "smtp.titan.email", porta: 465, usuario: c.usuario, senha: c.senha }, { de: "Suporte PagNow", para, ...carta(p) });
    }
  } catch (e) { console.error("suporte aviso", String((e as Error)?.message ?? e)); } // o chamado já está gravado: a falha do e-mail não atrapalha
}
