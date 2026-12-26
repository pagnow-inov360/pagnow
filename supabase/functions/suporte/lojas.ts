// Acha a loja pelo jeito que o cliente escreve no WhatsApp: sem acento, com "a loja da ...", junto ou separado
// e com erro de digitação ("triadi", "bem vinda"). Quem chama recebe a lista: vazia = não achou; mais de uma = pergunte qual.
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const SOLTAS = new Set(["a", "o", "as", "os", "da", "do", "de", "das", "dos", "na", "no", "em", "la", "loja", "lojinha", "mercadinho", "mercado", "unidade", "caixa", "beep"]);
const juntar = (s: string) => s.split(" ").filter((t) => t && !SOLTAS.has(t)).join("");

function distancia(a: string, b: string) {
  let l = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    l = n;
  }
  return l[b.length];
}

export function acharLojas<T extends { nome: string }>(lojas: T[], valor: unknown): T[] {
  const q = norm(valor);
  if (!q) return [];
  const exato = lojas.filter((l) => norm(l.nome) === q);
  if (exato.length) return exato;
  const palavras = q.split(" ").filter((t) => !SOLTAS.has(t));
  if (!palavras.length) return [];
  const contem = lojas.filter((l) => palavras.every((t) => norm(l.nome).includes(t)));
  if (contem.length) return contem;
  // erro de digitação: 1 letra em nomes curtos, 2 nos longos; compara com o nome todo e com cada palavra dele
  const alvo = palavras.join("");
  if (alvo.length < 4) return [];
  const notas = lojas.map((l) => ({ l, d: Math.min(...[juntar(norm(l.nome)), ...norm(l.nome).split(" ").filter((t) => t.length >= 4)].map((n) => distancia(alvo, n))) }));
  const menor = Math.min(...notas.map((n) => n.d));
  return menor <= (alvo.length >= 8 ? 2 : 1) ? notas.filter((n) => n.d === menor).map((n) => n.l) : [];
}
