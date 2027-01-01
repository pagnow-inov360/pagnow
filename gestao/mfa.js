// Verificação em duas etapas do Painel (Supabase Auth MFA, código de 6 números do aplicativo autenticador).
// - Dono: obrigatória. Na primeira entrada depois desta versão, o Painel pede para ligar (QR no celular).
// - Gerente: pode ligar em Configurações › Segurança; depois de ligada, o Painel passa a pedir o código.
// - Quem já confirmou o código neste aparelho não é perguntado de novo enquanto a sessão durar.
// - Perdeu o celular: o suporte PagNow apaga o fator (auth.mfa_factors) e a pessoa liga de novo.
// O servidor também confere: ações sensíveis (credencial de pagamento, estorno) exigem a sessão com código (aal2).

// - O QR não muda ao recarregar a página nem ao entrar de novo na mesma aba (vale 15 min): antes cada carregamento criava
//   outro QR, e o código do QR anterior, já lido no celular, dava "errado".

let C = null; // { sb, $, esc, logoPN }

const GUARDA = 'pn_mfa_qr', VALE = 15 * 60 * 1000;
const guardado = (uid) => {
  try { const g = JSON.parse(sessionStorage.getItem(GUARDA)); return g && g.uid === uid && Date.now() - g.em < VALE ? g : null; } catch (e) { return null; }
};
const guardar = (g) => { try { g ? sessionStorage.setItem(GUARDA, JSON.stringify(g)) : sessionStorage.removeItem(GUARDA); } catch (e) { /* sem armazenamento: só não reaproveita o QR */ } };
const usuario = async () => (await C.sb.auth.getSession()).data?.session?.user || {};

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

async function verificar(form, factorId, depois, msgErro) {
  const f = new FormData(form), bt = form.querySelector('button[type=submit]'), er = form.querySelector('.erro');
  const code = String(f.get('codigo') || '').replace(/\D/g, '');
  er.textContent = '';
  if (code.length !== 6) { er.textContent = 'Digite os 6 números que aparecem no aplicativo.'; return; }
  bt.disabled = true;
  const { error } = await C.sb.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    bt.disabled = false;
    if (error.code === 'mfa_factor_not_found' || /factor.*not found/i.test(error.message)) {
      guardar(null);
      er.textContent = 'Este QR foi trocado por outro mais novo. Atualize a página e leia o QR que aparecer.';
      return;
    }
    er.textContent = /invalid|expired|code/i.test(error.message) ? msgErro : error.message;
    form.querySelector('[name=codigo]').select();
    return;
  }
  guardar(null);
  await depois();
}

// pede o código de quem já ligou a verificação
async function pedirCodigo(fator, depois, novaSenha = false) {
  const { email = '' } = await usuario();
  tela(`<div><h1 style="font-size:24px">Confirme que é você</h1>
    <p class="mu sm">${novaSenha ? 'Antes de criar a nova senha, abra' : 'Abra'} o aplicativo autenticador no celular e digite o código do <b>PagNow</b>${email ? ` com o e-mail <b style="overflow-wrap:anywhere">${C.esc(email)}</b>` : ''}.</p></div>
    <form id="fMfa" style="display:grid;gap:12px">${campoCodigo}<p class="erro"></p>
    <button class="btn pri" type="submit">${novaSenha ? 'Continuar' : 'Entrar'}</button></form>
    <p class="mu sm" style="text-align:center">Perdeu o celular? Fale com o suporte PagNow para liberar um novo.</p>`);
  const form = C.$('#fMfa');
  form.querySelector('[name=codigo]').focus();
  form.onsubmit = (e) => { e.preventDefault(); verificar(form, fator.id, depois, `Código errado ou vencido. Confira se é o do PagNow${email ? ' com o e-mail ' + email : ''}, espere o próximo e tente de novo.`); };
}

// O QR é desenhado aqui (vendor/qrcode.js), inteiro e com margem branca, para qualquer tamanho de e-mail. O SVG do Supabase vem
// em tamanho fixo e sem viewBox: com e-mail comprido ele era cortado na caixa e nenhum celular lia.
async function qrHtml(totp, email) {
  const attr = 'width="232" height="232" style="display:block" role="img" aria-label="QR para o aplicativo autenticador"';
  try {
    const qrcode = (await import('../vendor/qr-esm.js')).default;
    const uri = totp.uri || `otpauth://totp/PagNow:${encodeURIComponent(email)}?algorithm=SHA1&digits=6&issuer=PagNow&period=30&secret=${totp.secret}`;
    const q = qrcode(0, 'L'); q.addData(uri); q.make();
    const n = q.getModuleCount(), m = 4; let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n;) {
      if (!q.isDark(r, c)) { c++; continue; }
      let k = c; while (k < n && q.isDark(r, k)) k++;
      d += `M${c + m} ${r + m}h${k - c}v1h${c - k}z`; c = k;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" ${attr}><path d="${d}" fill="#000"/></svg>`;
  } catch (e) { // reserva: o SVG do Supabase, com viewBox para caber inteiro
    const t = String(totp.qr_code || ''), i = t.indexOf('<svg');
    if (i < 0) return '<p class="mu sm" style="line-height:1.4;padding:12px;text-align:center">Use a chave abaixo.</p>';
    return t.slice(i).replace(/<svg([^>]*)>/, (_, x) => {
      const med = (k) => (x.match(new RegExp(`\\s${k}="([\\d.]+)`)) || [])[1], w = med('width'), h = med('height');
      return `<svg${x.replace(/\s(width|height)="[^"]*"/g, '')}${/viewBox=/.test(x) || !w || !h ? '' : ` viewBox="0 0 ${w} ${h}"`} ${attr}>`;
    });
  }
}

// liga a verificação (mostra o QR para o aplicativo do celular)
export async function ligar(depois, obrigatoria = true) {
  const { id: uid, email = '' } = await usuario();
  const { data: lista } = await C.sb.auth.mfa.listFactors();
  const pendentes = (lista?.all || []).filter((x) => x.factor_type === 'totp' && x.status !== 'verified');
  // mesmo QR de há pouco, se ele ainda existe no servidor
  const g = guardado(uid);
  let data = g && pendentes.some((f) => f.id === g.data.id) ? g.data : null, error = null;
  // as outras tentativas que não foram confirmadas são descartadas
  for (const f of pendentes) if (f.id !== data?.id) await C.sb.auth.mfa.unenroll({ factorId: f.id });
  if (!data) {
    const nome = 'PagNow ' + new Date().toLocaleDateString('pt-BR') + ' ' + Math.random().toString(36).slice(2, 6);
    ({ data, error } = await C.sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: nome, issuer: 'PagNow' }));
    if (!error) guardar({ uid, em: Date.now(), data: { id: data.id, totp: { uri: data.totp.uri, qr_code: data.totp.qr_code, secret: data.totp.secret } } });
  }
  if (error) {
    tela(`<div><h1 style="font-size:24px">Verificação em duas etapas</h1><p class="erro">Não foi possível começar agora: ${C.esc(error.message)}</p></div>
      <button class="btn pri" type="button" id="mfaDeNovo">Tentar de novo</button>`);
    C.$('#mfaDeNovo').onclick = () => location.reload();
    return;
  }
  const qr = await qrHtml(data.totp, email);
  tela(`<div><h1 style="font-size:24px">${obrigatoria ? 'Proteja o acesso do(a) dono(a)' : 'Ligar verificação em duas etapas'}</h1>
    <p class="mu sm">${obrigatoria ? 'Para entrar no Painel, o(a) dono(a) da empresa usa senha e um código do celular. Leva um minuto, uma vez só por aparelho.' : 'Depois de ligada, o Painel pede senha e um código do celular.'}</p></div>
    <ol class="mu sm" style="margin:0;padding-left:18px;display:grid;gap:6px">
      <li>Instale no celular o <b>Google Authenticator</b> ou o <b>Microsoft Authenticator</b>.</li>
      <li>Se já houver um <b>PagNow</b> com este mesmo e&#8209;mail no aplicativo, apague: ele é de um QR antigo.</li>
      <li>Toque em <b>+</b> e leia este QR.</li>
      <li>Digite abaixo o código do <b>PagNow</b>${email ? ` com o e&#8209;mail <b style="overflow-wrap:anywhere">${C.esc(email)}</b>` : ''}.</li>
    </ol>
    <div class="mfaqr" style="justify-self:center;display:grid;place-items:center;background:#fff;border-radius:12px;width:240px;height:240px;box-sizing:border-box;line-height:0;overflow:hidden">${qr}</div>
    <details class="mu sm"><summary style="cursor:pointer">Não consegue ler o QR? Digite a chave</summary>
      <p style="margin:8px 0 0;font-family:ui-monospace,monospace;letter-spacing:.08em;word-break:break-all;color:var(--ink)">${C.esc(data.totp.secret)}</p></details>
    <form id="fMfa" style="display:grid;gap:12px">${campoCodigo}<p class="erro"></p>
    <button class="btn pri" type="submit">Confirmar e entrar</button></form>`);
  const form = C.$('#fMfa');
  form.onsubmit = (e) => { e.preventDefault(); verificar(form, data.id, depois, 'Este código não é o deste QR ou já venceu. No aplicativo, apague o PagNow com este e-mail, leia de novo o QR acima e digite o código novo.'); };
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

// "Esqueci minha senha": o link do e-mail abre uma sessão sem o código, e o servidor só troca a senha de quem tem a verificação
// ligada depois do código (erro insufficient_aal). true = pode mostrar a tela da nova senha; false = mostrou a tela do código.
export async function portaoNovaSenha(ctx, depois) {
  C = ctx;
  const { data: nivel } = await C.sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (nivel?.currentLevel === 'aal2') return true;
  const { data: lista } = await C.sb.auth.mfa.listFactors();
  const fator = (lista?.totp || []).find((f) => f.status === 'verified');
  if (!fator) return true;
  await pedirCodigo(fator, depois, true);
  return false;
}

// Configurações › Segurança: estado e botões
export async function estado(ctx) {
  C = ctx;
  const [{ data: lista }, { data: nivel }] = await Promise.all([C.sb.auth.mfa.listFactors(), C.sb.auth.mfa.getAuthenticatorAssuranceLevel()]);
  const ativos = (lista?.totp || []).filter((f) => f.status === 'verified');
  return { ligada: ativos.length > 0, nesteAparelho: nivel?.currentLevel === 'aal2', fatores: ativos };
}
