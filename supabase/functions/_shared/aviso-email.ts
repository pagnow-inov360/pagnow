// E-mail dos avisos urgentes do caixa: o segundo caminho, para quando ninguém vê a notificação no celular.
// Só texto e regras aqui (sem rede), para dar para testar. Quem envia é a função "avisos", pela conta da função "email".
export type AvisoEmail = { titulo: string; texto: string; itens?: string[]; botao?: string; url: string; porque: string };

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uma = (t: string) => t.replace(/\s+/g, " ").trim();

// loja parada há dias: lembra no 1º, no 3º e no 7º dia e depois uma vez por semana, para não virar ruído
export const diaDeLembrar = (dias: number) => Number.isInteger(dias) && dias > 0 && (dias === 1 || dias === 3 || dias % 7 === 0);
export const diasParado = (ultimo: string, agora: number) => Math.floor((agora - Date.parse(ultimo)) / 86400000);

// Tablet trocado costuma ficar ativo no cadastro: não conta se outro caixa da mesma loja está no ar.
type Caixa = { id: string; local_id: string; ultimo_sinal: string };
export function paradosDeVerdade<T extends Caixa>(caixas: T[], agora: number): T[] {
  const noAr = new Set(caixas.filter((c) => agora - Date.parse(c.ultimo_sinal) < 86400000).map((c) => c.local_id));
  const porLoja = new Map<string, T>();
  for (const c of caixas) {
    if (noAr.has(c.local_id)) continue;
    const ja = porLoja.get(c.local_id);
    if (!ja || Date.parse(c.ultimo_sinal) > Date.parse(ja.ultimo_sinal)) porLoja.set(c.local_id, c);
  }
  return [...porLoja.values()];
}

// a cópia do banco roda de madrugada, mas o GitHub às vezes atrasa até o fim da manhã: a conferência é às 15h30,
// e ali a cópia de hoje já tem que existir (a de ontem teria mais de 24 h)
export const backupAtrasado = (ultima: string | null, agora: number, horas = 24) => !ultima || agora - Date.parse(ultima) > horas * 3600000;

export function cartaAviso(a: AvisoEmail) {
  const itens = a.itens ?? [], botao = a.botao ?? "Abrir o Painel";
  return {
    assunto: uma(a.titulo).slice(0, 120),
    texto: [a.texto, ...itens.map((i) => `- ${i}`), "", `${botao}: ${a.url}`, "", a.porque].join("\n"),
    html: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#16181d"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px"><tr><td align="center" style="background:#0b0c0e;border-radius:16px 16px 0 0;padding:22px;font-size:22px;font-weight:bold;color:#ffffff">Pag<span style="color:#ffd60a">Now</span></td></tr><tr><td style="padding:28px 32px 32px;font-size:16px;line-height:24px"><b style="font-size:18px">${esc(a.titulo)}</b><div style="margin-top:12px">${esc(a.texto)}</div>${itens.length ? `<ul style="margin:14px 0 0;padding-left:20px">${itens.map((i) => `<li style="margin-top:6px">${esc(i)}</li>`).join("")}</ul>` : ""}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr><td align="center" style="background:#ffd60a;border-radius:12px"><a href="${esc(a.url)}" style="display:block;padding:14px;color:#0b0c0e;font-weight:bold;text-decoration:none">${esc(botao)}</a></td></tr></table><div style="margin-top:20px;font-size:13px;line-height:20px;color:#5b616e">${esc(a.porque)}</div></td></tr></table></td></tr></table></body></html>`,
  };
}
