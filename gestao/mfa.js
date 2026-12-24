// Verificação em duas etapas do Painel (Supabase Auth MFA, código de 6 números do aplicativo autenticador).
// - Dono: obrigatória. Na primeira entrada depois desta versão, o Painel pede para ligar (QR no celular).
// - Gerente: pode ligar em Configurações › Segurança; depois de ligada, o Painel passa a pedir o código.
// - Quem já confirmou o código neste aparelho não é perguntado de novo enquanto a sessão durar.
// - Perdeu o celular: o suporte PagNow apaga o fator (auth.mfa_factors) e a pessoa liga de novo.
// O servidor também confere: ações sensíveis (credencial de pagamento, estorno) exigem a sessão com código (aal2).

let C = null; // { sb, $, esc, logoPN }

const tela = (corpo) => {
  C.$('#raiz').innerHTML = `<div class="login"><div class="card">
    <img class="pnlogo" src="${C.logoPN()}" alt="PagNow">
    ${corpo}
    <button class="lnk" type="button" id="mfaSair" style="justify-self:center">Sair e entrar com outro login</button>
  </div></div>`;
  C.$('#mfaSair').onclick = async () => { await C.sb.auth.signOut(); location.reload(); };
};

const campoCodigo = `<label class="f">Código de 6 números do aplicativo
  <input type="text" name="codigo" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required
    style="font-size:22px;letter-spacing:.35em;text-align:center;font-variant-numeric:tabular-nums" placeholder="000000"></label>`;

async function verificar(form, factorId, depois) {
  const f = new FormData(form), bt = form.querySelector('button[type=submit]'), er = form.querySelector('.erro');
  const code = String(f.get('codigo') || '').replace(/\D/g, '');
  er.textContent = '';
  if (code.length !== 6) { er.textContent = 'Digite os 6 números que aparecem no aplicativo.'; return; }
  bt.disabled = true;
  const { error } = await C.sb.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    bt.disabled = false;
    er.textContent = /invalid|expired|code/i.test(error.message) ? 'Código errado ou vencido. Espere o próximo código no aplicativo e tente de novo.' : error.message;
    form.querySelector('[name=codigo]').select();
    return;
  }
  await depois();
}

// pede o código de quem já ligou a verificação
async function pedirCodigo(fator, depois) {
  tela(`<div><h1 style="font-size:24px">Confirme que é você</h1>
    <p class="mu sm">Abra o aplicativo autenticador no celular e digite o código do <b>PagNow</b>.</p></div>
    <form id="fMfa" style="display:grid;gap:12px">${campoCodigo}<p class="erro"></p>
    <button class="btn pri" type="submit">Entrar</button></form>
    <p class="mu sm" style="text-align:center">Perdeu o celular? Fale com o suporte PagNow para liberar um novo.</p>`);
  const form = C.$('#fMfa');
  form.querySelector('[name=codigo]').focus();
  form.onsubmit = (e) => { e.preventDefault(); verificar(form, fator.id, depois); };
}

// o Supabase devolve o QR como "data:image/svg+xml;utf-8,<svg ...>" com o SVG cru (aspas e # sem codificar):
// dentro de um <img src> isso quebra. Por isso o SVG é colocado direto na página.
const qrHtml = (q) => {
  const t = String(q || ''), i = t.indexOf('<svg');
  if (i >= 0) return t.slice(i).replace('<svg', '<svg width="184" height="184" style="display:block" role="img" aria-label="QR para o aplicativo autenticador"');
  return `<img src="${C.esc(t)}" alt="QR para o aplicativo autenticador" width="184" height="184" style="width:184px;height:184px;max-width:none;display:block">`;
};

// liga a verificação (mostra o QR para o aplicativo do celular)
export async function ligar(depois, obrigatoria = true) {
  const { data: lista } = await C.sb.auth.mfa.listFactors();
  // tentativa anterior que não foi confirmada: descarta e começa de novo
  for (const f of (lista?.all || []).filter((x) => x.factor_type === 'totp' && x.status !== 'verified')) await C.sb.auth.mfa.unenroll({ factorId: f.id });
  const nome = 'PagNow ' + new Date().toLocaleDateString('pt-BR') + ' ' + Math.random().toString(36).slice(2, 6);
  const { data, error } = await C.sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: nome, issuer: 'PagNow' });
  if (error) {
    tela(`<div><h1 style="font-size:24px">Verificação em duas etapas</h1><p class="erro">Não foi possível começar agora: ${C.esc(error.message)}</p></div>
      <button class="btn pri" type="button" id="mfaDeNovo">Tentar de novo</button>`);
    C.$('#mfaDeNovo').onclick = () => location.reload();
    return;
  }
  tela(`<div><h1 style="font-size:24px">${obrigatoria ? 'Proteja o acesso do dono' : 'Ligar verificação em duas etapas'}</h1>
    <p class="mu sm">${obrigatoria ? 'Para entrar no Painel, o dono da empresa usa senha e um código do celular. Leva um minuto, uma vez só por aparelho.' : 'Depois de ligada, o Painel pede senha e um código do celular.'}</p></div>
    <ol class="mu sm" style="margin:0;padding-left:18px;display:grid;gap:6px">
      <li>Instale no celular o <b>Google Authenticator</b> ou o <b>Microsoft Authenticator</b>.</li>
      <li>No aplicativo, toque em <b>+</b> e leia este QR.</li>
      <li>Digite abaixo o código de 6 números que aparecer.</li>
    </ol>
    <div class="mfaqr" style="justify-self:center;display:grid;place-items:center;background:#fff;border-radius:12px;width:208px;height:208px;box-sizing:border-box;line-height:0;overflow:hidden">${qrHtml(data.totp.qr_code)}</div>
    <details class="mu sm"><summary style="cursor:pointer">Não consegue ler o QR? Digite a chave</summary>
      <p style="margin:8px 0 0;font-family:ui-monospace,monospace;letter-spacing:.08em;word-break:break-all;color:var(--ink)">${C.esc(data.totp.secret)}</p></details>
    <form id="fMfa" style="display:grid;gap:12px">${campoCodigo}<p class="erro"></p>
    <button class="btn pri" type="submit">Confirmar e entrar</button></form>`);
  const form = C.$('#fMfa');
  form.onsubmit = (e) => { e.preventDefault(); verificar(form, data.id, depois); };
}

// Portão do Painel: true = pode seguir; false = mostrou a tela do código (chama "depois" ao confirmar)
// opcional=true (ambiente de demonstração do teste grátis): o dono pode ligar depois, em Configurações › Segurança
export async function portao(ctx, papel, depois, opcional = false) {
  C = ctx;
  const { data: nivel, error } = await C.sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) return true; // sem resposta do servidor de login: não trava o Painel (o servidor confere nas ações sensíveis)
  if (nivel.currentLevel === 'aal2') return true;
  if (nivel.nextLevel === 'aal2') {
    const { data: lista } = await C.sb.auth.mfa.listFactors();
    const fator = (lista?.totp || []).find((f) => f.status === 'verified');
    if (fator) { await pedirCodigo(fator, depois); return false; }
  }
  if (papel === 'dono' && !opcional) { await ligar(depois, true); return false; }
  return true;
}

// Configurações › Segurança: estado e botões
export async function estado(ctx) {
  C = ctx;
  const [{ data: lista }, { data: nivel }] = await Promise.all([C.sb.auth.mfa.listFactors(), C.sb.auth.mfa.getAuthenticatorAssuranceLevel()]);
  const ativos = (lista?.totp || []).filter((f) => f.status === 'verified');
  return { ligada: ativos.length > 0, nesteAparelho: nivel?.currentLevel === 'aal2', fatores: ativos };
}
