// E-mails da recuperação de acesso: um para quem recuperou, outro de alerta para o e-mail antigo e para os(as) outros(as) donos(as).
import { mascaraEmail } from "../_shared/smtp.ts";

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ZAP = "https://wa.me/5585992858209", PAINEL = "https://app.pagnow.com.br/gestao/";
export type Tipo = "email" | "celular" | "senha";

function montar(assunto: string, partes: string[], botao: [string, string], fim: string) {
  return {
    assunto,
    texto: `${partes.join("\n\n")}\n\n${botao[0]}: ${botao[1]}\n\n${fim}\n\nPagNow · INOV 360`,
    html: `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#16181d"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px"><tr><td align="center" style="background:#0b0c0e;border-radius:16px 16px 0 0;padding:22px;font-size:22px;font-weight:bold;color:#ffffff">Pag<span style="color:#ffd60a">Now</span></td></tr><tr><td style="padding:32px;font-size:16px;line-height:24px">${partes.map(esc).join("<br><br>")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td align="center" style="background:#ffd60a;border-radius:12px"><a href="${esc(botao[1])}" style="display:block;padding:14px;color:#0b0c0e;font-weight:bold;text-decoration:none">${esc(botao[0])}</a></td></tr></table><span style="font-size:14px;line-height:21px;color:#5b616e">${esc(fim)}</span></td></tr></table><p style="margin:20px 0 0;font-size:13px;color:#5b616e">PagNow · INOV 360</p></td></tr></table></body></html>`,
  };
}

const NAO_FUI = "Não foi você que pediu? Fale agora com o suporte do PagNow no WhatsApp (85) 99285-8209.";

export function cartaAcesso(tipo: Tipo, empresa: string, link: string | null) {
  if (tipo === "celular") return montar("Cadastre o novo celular do Painel PagNow",
    [`O código do celular antigo do seu login no Painel de ${empresa} foi apagado, como você pediu ao suporte.`, "Entre com o mesmo e-mail e a mesma senha. O Painel mostra um QR: leia com o aplicativo autenticador do celular novo."], ["Entrar no Painel", PAINEL], NAO_FUI);
  if (tipo === "email" && link) return montar("Crie a nova senha do Painel PagNow",
    [`Este é agora o e-mail do seu login no Painel de ${empresa}. Toque no botão para criar a nova senha.`, "O link vale uma vez só e por pouco tempo. Se ele vencer, toque em “Esqueci minha senha” no Painel e use este e-mail."], ["Criar nova senha", link], NAO_FUI);
  return montar("Nova senha do Painel PagNow",
    [`O suporte do PagNow liberou a criação de uma nova senha para o seu login no Painel de ${empresa}.`, tipo === "email" ? "No Painel, toque em “Esqueci minha senha” e use este e-mail." : "O link foi enviado no seu WhatsApp cadastrado."], ["Abrir o Painel", PAINEL], NAO_FUI);
}

export function cartaAviso(tipo: Tipo, empresa: string, login: string) {
  const oque = { celular: "teve o código do celular apagado para cadastrar outro aparelho", email: "teve o e-mail ou a senha recuperados", senha: "recebeu um link para criar outra senha" }[tipo];
  return montar("Aviso de segurança do Painel PagNow",
    [`O login ${mascaraEmail(login)}, do Painel de ${empresa}, ${oque}, a pedido feito no suporte.`, "Se você sabe desse pedido, não precisa fazer nada."], ["Falar com o suporte", ZAP], "Não reconhece? Fale agora com o suporte do PagNow no WhatsApp (85) 99285-8209.");
}
