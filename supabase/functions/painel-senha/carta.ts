// E-mail de "Esqueci minha senha" do Painel, com a marca PagNow. Só texto aqui (sem rede), para dar para testar.
const ORIGEM = "https://app.pagnow.com.br";
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// o código do link vai depois do #: não passa por servidor nenhum, e o verificador de links do e-mail não gasta o uso único
export const linkSenha = (codigo: string) => `${ORIGEM}/gestao/#senha=${encodeURIComponent(codigo)}`;

export function cartaPainelSenha(email: string, codigo: string) {
  const url = linkSenha(codigo), t = "Crie uma nova senha";
  const a = "Recebemos um pedido para trocar a senha do Painel PagNow deste login:";
  const b = "O link vale uma vez só e vence em pouco tempo. Se o seu login usa o código do celular, deixe o aplicativo autenticador por perto.";
  const z = "Não foi você que pediu? Ignore este e-mail: sua senha continua a mesma.";
  return {
    assunto: "PagNow: crie uma nova senha para o Painel",
    texto: `${t}\n\n${a}\n${email}\n\nCriar nova senha: ${url}\n\n${b}\n\n${z}\n\nPagNow · INOV 360`,
    html: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#16181d"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px"><tr><td align="center" bgcolor="#0b0c0e" style="background:#0b0c0e;border-radius:16px 16px 0 0;padding:16px"><img src="${ORIGEM}/site/marca/logo-email.png" width="200" height="50" alt="PagNow" style="display:block;border:0;color:#ffd60a;font-size:24px;line-height:50px;font-weight:bold;text-align:center"></td></tr><tr><td style="padding:32px;font-size:16px;line-height:24px"><b style="font-size:22px;line-height:28px">${t}</b><div style="margin-top:12px">${a}<br><b style="word-break:break-all">${esc(email)}</b></div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td align="center" bgcolor="#ffd60a" style="background:#ffd60a;border-radius:12px"><a href="${esc(url)}" style="display:block;padding:16px;color:#0b0c0e;font-weight:bold;text-decoration:none">Criar nova senha</a></td></tr></table><div>${b}</div><div style="margin-top:20px;font-size:14px;line-height:21px;color:#5b616e">${z}</div></td></tr></table><p style="margin:20px 0 0;font-size:13px;color:#5b616e">PagNow · INOV 360</p></td></tr></table></body></html>`,
  };
}
