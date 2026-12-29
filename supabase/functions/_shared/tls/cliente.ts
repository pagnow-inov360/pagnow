// HTTPS com certificado de cliente para servidores que o pedem no meio da conexão (renegociação do TLS 1.2),
// como a SEFAZ-SP. O TLS do Deno não faz isso; aqui quem faz é o mbedTLS (ponte.c) em WebAssembly, dentro da
// própria função: a chave do certificado não sai daqui. O certificado do servidor é sempre conferido.
import { WASM_B64 } from "./mbedtls-wasm.ts";

const QUER_LER = -0x6900, QUER_GRAVAR = -0x6880, FECHOU = -0x7880;
const LIMITE = 5 * 1024 * 1024;
let modulo: Promise<WebAssembly.Module> | null = null;
const carregar = () => modulo ??= WebAssembly.compile(Uint8Array.from(atob(WASM_B64), (c) => c.charCodeAt(0)));

export type Pedido = { url: string; tipo: string; corpo: string; cert: string; chave: string; ca: string[]; prazoMs?: number };

export async function postar(p: Pedido): Promise<{ status: number; texto: string }> {
  const u = new URL(p.url);
  if (u.protocol !== "https:") throw new Error("endereço precisa ser https");
  const mod = await carregar();
  let con: Deno.TcpConn | undefined, venceu = false;
  const relogio = setTimeout(() => { venceu = true; try { con?.close(); } catch { /* já fechada */ } }, p.prazoMs ?? 30_000);
  try {
    con = await Deno.connect({ hostname: u.hostname, port: Number(u.port || 443) });
    if (venceu) { con.close(); throw new Error("tempo esgotado"); }
    return await conversar(mod, con, u, p);
  } catch (e) {
    throw venceu ? new Error(`${u.hostname}: tempo esgotado`) : e;
  } finally {
    clearTimeout(relogio);
    try { con?.close(); } catch { /* já fechada */ }
  }
}

async function conversar(mod: WebAssembly.Module, con: Deno.TcpConn, u: URL, p: Pedido) {
  // uma instância por pedido: a memória (com a chave) nunca é dividida entre empresas
  let entrada = new Uint8Array(0), fim = false;
  const saida: Uint8Array[] = [];
  // deno-lint-ignore no-explicit-any
  let x: any;
  const mem = () => new Uint8Array(x.memory.buffer);
  const vista = () => new DataView(x.memory.buffer);
  const sorteio = (ptr: number, n: number) => { for (let i = 0; i < n; i += 65536) crypto.getRandomValues(mem().subarray(ptr + i, ptr + Math.min(n, i + 65536))); };
  const inst = await WebAssembly.instantiate(mod, {
    env: {
      rede_ler(ptr: number, n: number) {
        if (!entrada.length) return fim ? 0 : -1;
        const k = Math.min(n, entrada.length);
        mem().set(entrada.subarray(0, k), ptr); entrada = entrada.subarray(k);
        return k;
      },
      rede_gravar(ptr: number, n: number) { saida.push(mem().slice(ptr, ptr + n)); return n; },
      sorteio,
    },
    wasi_snapshot_preview1: {
      clock_time_get(_id: number, _pr: bigint, ptr: number) { vista().setBigUint64(ptr, BigInt(Date.now()) * 1000000n, true); return 0; },
      fd_close: () => 8, fd_seek: () => 8, fd_write: () => 8, fd_fdstat_get: () => 8,
      random_get(ptr: number, n: number) { sorteio(ptr, n); return 0; },
      proc_exit(c: number) { throw new Error("TLS encerrou: " + c); },
    },
  });
  x = inst.exports;
  x._initialize?.();

  const descarregar = async () => {
    while (saida.length) { let b = saida.shift()!; while (b.length) b = b.subarray(await con.write(b)); }
  };
  const buf = new Uint8Array(16384);
  // repete a operação até ela terminar, buscando na rede o que faltar
  const girar = async (f: () => number) => {
    for (;;) {
      const r = f();
      await descarregar();
      if (r === QUER_GRAVAR) continue;
      if (r !== QUER_LER) return r;
      const n = await con.read(buf);
      if (n === null) fim = true; else { const j = new Uint8Array(entrada.length + n); j.set(entrada); j.set(buf.subarray(0, n), entrada.length); entrada = j; }
    }
  };
  const falha = (etapa: string, r: number) => {
    const v = x.conferencia();
    if (r === -0x2700) return new Error(`${u.hostname}: certificado do servidor não confere (${v})`);
    return new Error(`${u.hostname}: falha na conexão segura (${etapa}, -0x${(-r).toString(16)})`);
  };
  const guardar = (b: Uint8Array) => { const q = x.reservar(b.length); if (!q) throw new Error("sem memória"); mem().set(b, q); return q; };
  const texto = (s: string) => new TextEncoder().encode(s + "\0");

  const h = texto(u.hostname), ca = texto(p.ca.join("\n")), ce = texto(p.cert), ch = texto(p.chave);
  const [ph, pca, pce, pch] = [h, ca, ce, ch].map(guardar);
  let r = x.iniciar(ph, pca, ca.length, pce, ce.length, pch, ch.length);
  x.soltar(pch, ch.length); x.soltar(pce, ce.length); x.soltar(pca, ca.length);
  if (r !== 0) throw falha("preparo", r);
  if ((r = await girar(() => x.aperto())) !== 0) throw falha("abertura", r);

  const corpo = new TextEncoder().encode(p.corpo);
  const cab = new TextEncoder().encode(`POST ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nContent-Type: ${p.tipo}\r\nContent-Length: ${corpo.length}\r\nAccept: */*\r\nConnection: close\r\n\r\n`);
  const tudo = new Uint8Array(cab.length + corpo.length); tudo.set(cab); tudo.set(corpo, cab.length);
  const pt = guardar(tudo);
  for (let i = 0; i < tudo.length; i += r) if ((r = await girar(() => x.enviar(pt + i, tudo.length - i))) <= 0) throw falha("envio", r);

  const pr = x.reservar(16384);
  let resp = new Uint8Array(0);
  for (;;) {
    r = await girar(() => x.receber(pr, 16384));
    if (r === 0 || r === FECHOU) break;
    if (r < 0) throw falha("resposta", r);
    const j = new Uint8Array(resp.length + r); j.set(resp); j.set(mem().subarray(pr, pr + r), resp.length); resp = j;
    if (resp.length > LIMITE) throw new Error(`${u.hostname}: resposta grande demais`);
    if (lerResposta(resp)) break;
  }
  const pronta = lerResposta(resp, true);
  x.encerrar(); await descarregar().catch(() => {});
  if (!pronta) throw new Error(`${u.hostname}: resposta incompleta`);
  return pronta;
}

// devolve null enquanto a resposta não chegou inteira
export function lerResposta(b: Uint8Array, acabou = false): { status: number; texto: string } | null {
  let ini = 0;
  for (;;) {
    const f = achar(b, ini);
    if (f < 0) return null;
    const cab = new TextDecoder("latin1").decode(b.subarray(ini, f));
    const status = Number(cab.match(/^HTTP\/1\.[01] (\d{3})/)?.[1] ?? 0);
    if (!status) throw new Error("resposta inválida do servidor");
    let corpo = b.subarray(f + 4);
    if (status < 200) { ini = f + 4; continue; } // 100 Continue
    const tam = cab.match(/\r\ncontent-length:\s*(\d+)/i);
    if (/\r\ntransfer-encoding:.*chunked/i.test(cab)) {
      const partes: Uint8Array[] = [];
      for (;;) {
        const l = corpo.indexOf(10);
        if (l < 0) return null;
        const n = parseInt(new TextDecoder().decode(corpo.subarray(0, l)), 16);
        if (!(n >= 0)) throw new Error("resposta inválida do servidor");
        if (n === 0) break;
        if (corpo.length < l + 1 + n + 2) return null;
        partes.push(corpo.subarray(l + 1, l + 1 + n)); corpo = corpo.subarray(l + 1 + n + 2);
      }
      const j = new Uint8Array(partes.reduce((s, q) => s + q.length, 0));
      let o = 0; for (const q of partes) { j.set(q, o); o += q.length; }
      return { status, texto: new TextDecoder().decode(j) };
    }
    if (tam) { const n = Number(tam[1]); return corpo.length < n ? null : { status, texto: new TextDecoder().decode(corpo.subarray(0, n)) }; }
    return acabou ? { status, texto: new TextDecoder().decode(corpo) } : null;
  }
}
function achar(b: Uint8Array, i: number) {
  for (; i + 3 < b.length; i++) if (b[i] === 13 && b[i + 1] === 10 && b[i + 2] === 13 && b[i + 3] === 10) return i;
  return -1;
}
