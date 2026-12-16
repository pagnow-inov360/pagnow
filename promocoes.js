// Promoções do PagNow: a mesma conta no caixa, no app do cliente e no servidor.
// O servidor (funções pdv e cartao) é quem vale na hora de cobrar; o caixa e o app usam esta conta só para mostrar.
// Este arquivo existe em dois lugares com o MESMO conteúdo: promocoes.js (raiz, caixa e app) e
// supabase/functions/_shared/promocoes-motor.js (servidor). O teste scripts/promocoes.test.mjs confere que são iguais.
//
// Tipos (regra em centavos):
//   preco_fixo  De/Por ............... { preco }            cada unidade sai pelo preço "Por"
//   percentual  % de desconto ........ { pct }              pct de 1 a 90
//   progressivo A partir de N ........ { min, preco }       levando min ou mais, cada unidade sai por preco
//   leve_pague  Leve N, pague M ...... { leve, pague }      a cada N unidades (podem ser produtos diferentes da promoção), as mais baratas saem de graça
//   combo       Kit / combo .......... { itens:[{produto_id,qtd}], preco }  o kit completo sai pelo preço do kit
//   vencer      Perto de vencer ...... { pct, dias }        pct nos produtos com lote vencendo em até "dias" na loja (o servidor monta a lista)
// Cada produto do carrinho entra em uma promoção só: vale a que dá mais desconto ao cliente.
(function (g) {
  'use strict';
  var TIPOS = ['preco_fixo', 'percentual', 'progressivo', 'leve_pague', 'combo', 'vencer'];
  var NOME_TIPO = { preco_fixo: 'De/Por', percentual: '% de desconto', progressivo: 'A partir de', leve_pague: 'Leve e pague', combo: 'Kit/Combo', vencer: 'Perto de vencer' };
  var int = function (v) { v = Math.round(Number(v)); return isFinite(v) ? v : 0; };

  // promoção valendo agora? agora = { ms, dow (0 = domingo), min (minutos do dia) } no fuso da loja
  function vigente(p, agora) {
    if (!p || p.ativa === false || TIPOS.indexOf(p.tipo) < 0) return false;
    if (p.inicio && Date.parse(p.inicio) > agora.ms) return false;
    if (p.fim && Date.parse(p.fim) < agora.ms) return false;
    if (p.dias && p.dias.length && p.dias.indexOf(agora.dow) < 0) return false;
    if (p.hora_inicio && p.hora_fim) {
      var hm = function (t) { var x = String(t).split(':'); return int(x[0]) * 60 + int(x[1]); };
      var a = hm(p.hora_inicio), b = hm(p.hora_fim);
      if (a <= b ? (agora.min < a || agora.min > b) : (agora.min < a && agora.min > b)) return false;
    }
    return regraOk(p);
  }
  function regraOk(p) {
    var r = p.regra || {};
    switch (p.tipo) {
      case 'preco_fixo': return int(r.preco) > 0;
      case 'percentual': case 'vencer': return int(r.pct) >= 1 && int(r.pct) <= 90;
      case 'progressivo': return int(r.min) >= 2 && int(r.preco) > 0;
      case 'leve_pague': return int(r.leve) >= 2 && int(r.pague) >= 1 && int(r.pague) < int(r.leve);
      case 'combo': return int(r.preco) > 0 && Array.isArray(r.itens) && r.itens.length > 0 && r.itens.every(function (i) { return i && i.produto_id && int(i.qtd) >= 1; }) && (r.itens.length > 1 || int(r.itens[0].qtd) > 1);
    }
    return false;
  }
  // produto entra na promoção? (o servidor já transformou categorias e "perto de vencer" em lista de produtos)
  function vale(p, id) {
    if (p.tipo === 'combo') return (p.regra.itens || []).some(function (i) { return i.produto_id === id; });
    return !!p.todos || (p.ids || []).indexOf(id) >= 0;
  }

  // desconto que a promoção p daria nas linhas livres (índices em L). Devolve { total, por: {índice: centavos} }
  function simular(p, L, livres, lim) {
    var r = p.regra, por = {}, total = 0, i, k, l;
    var elegiveis = livres.filter(function (k) { return vale(p, L[k].produto_id); });
    if (!elegiveis.length) return { total: 0, por: por };
    var limite = int(p.limite_por_venda) > 0 ? int(p.limite_por_venda) : Infinity;
    if (lim) limite = Math.min(limite, lim);
    if (p.tipo === 'preco_fixo' || p.tipo === 'percentual' || p.tipo === 'vencer' || p.tipo === 'progressivo') {
      // progressivo: conta por produto (somando linhas repetidas do mesmo produto)
      var qtdProd = {};
      elegiveis.forEach(function (k) { qtdProd[L[k].produto_id] = (qtdProd[L[k].produto_id] || 0) + L[k].quantidade; });
      var resta = limite;
      for (i = 0; i < elegiveis.length && resta > 0; i++) {
        k = elegiveis[i]; l = L[k];
        if (p.tipo === 'progressivo' && qtdProd[l.produto_id] < int(r.min)) continue;
        var q = Math.min(l.quantidade, resta), d = 0;
        if (p.tipo === 'percentual' || p.tipo === 'vencer') d = Math.round(q * l.preco_unit * int(r.pct) / 100);
        else d = q * Math.max(0, l.preco_unit - int(r.preco));
        if (d > 0) { por[k] = d; total += d; resta -= q; }
      }
    } else if (p.tipo === 'leve_pague') {
      var un = [];
      elegiveis.forEach(function (k) { for (var j = 0; j < L[k].quantidade; j++) un.push({ k: k, v: L[k].preco_unit }); });
      var grupos = Math.floor(un.length / int(r.leve));
      if (limite !== Infinity) grupos = Math.min(grupos, Math.floor(limite / int(r.leve)) || 0);
      var gratis = grupos * (int(r.leve) - int(r.pague));
      un.sort(function (a, b) { return a.v - b.v || a.k - b.k; });
      for (i = 0; i < gratis; i++) { por[un[i].k] = (por[un[i].k] || 0) + un[i].v; total += un[i].v; }
    } else if (p.tipo === 'combo') {
      var itens = r.itens, kits = Infinity, base = 0, tem = {};
      elegiveis.forEach(function (k) { tem[L[k].produto_id] = (tem[L[k].produto_id] || 0) + L[k].quantidade; });
      var preco = {};
      elegiveis.forEach(function (k) { if (preco[L[k].produto_id] == null) preco[L[k].produto_id] = L[k].preco_unit; });
      itens.forEach(function (it) { kits = Math.min(kits, Math.floor((tem[it.produto_id] || 0) / int(it.qtd))); base += int(it.qtd) * (preco[it.produto_id] || 0); });
      if (limite !== Infinity) kits = Math.min(kits, limite);
      if (!kits || kits === Infinity || base <= int(r.preco)) return { total: 0, por: por };
      total = kits * (base - int(r.preco));
      // reparte pelo valor das unidades que formam os kits, linha a linha
      var partes = [], soma = 0;
      itens.forEach(function (it) {
        var precisa = kits * int(it.qtd);
        elegiveis.forEach(function (k) {
          if (L[k].produto_id !== it.produto_id || precisa <= 0) return;
          var q = Math.min(precisa, L[k].quantidade - (partes.filter(function (x) { return x.k === k; }).reduce(function (s, x) { return s + x.q; }, 0)));
          if (q > 0) { partes.push({ k: k, q: q, v: q * L[k].preco_unit }); soma += q * L[k].preco_unit; precisa -= q; }
        });
      });
      var acum = 0, ant = 0;
      partes.forEach(function (x) { acum += x.v; var cur = Math.round(total * acum / soma); por[x.k] = (por[x.k] || 0) + cur - ant; ant = cur; });
    }
    return { total: total, por: por };
  }

  // linhas: [{ produto_id, quantidade, preco_unit, ... }]; promos: lista do servidor; agora: ver vigente()
  // devolve { linhas (com desconto e promocao_id), desconto, aplicadas: [{ id, nome, tipo, desconto }] }
  function calcular(linhas, promos, agora) {
    var L = (linhas || []).map(function (l) {
      var o = {}; for (var c in l) if (Object.prototype.hasOwnProperty.call(l, c)) o[c] = l[c];
      o.quantidade = int(l.quantidade); o.preco_unit = int(l.preco_unit); o.desconto = 0; o.promocao_id = null; return o;
    });
    var P = (promos || []).filter(function (p) { return vigente(p, agora); });
    var livres = L.map(function (_, k) { return k; }).filter(function (k) { return L[k].quantidade > 0 && L[k].preco_unit > 0; });
    var usadas = {}, aplicadas = [], desconto = 0;
    for (var volta = 0; volta < 50 && livres.length; volta++) {
      var melhor = null;
      P.forEach(function (p) {
        if (usadas[p.id]) return;
        var s = simular(p, L, livres);
        if (s.total > 0 && (!melhor || s.total > melhor.s.total || (s.total === melhor.s.total && String(p.id) < String(melhor.p.id)))) melhor = { p: p, s: s };
      });
      if (!melhor) break;
      usadas[melhor.p.id] = true;
      var ks = Object.keys(melhor.s.por).map(Number);
      ks.forEach(function (k) { L[k].desconto = Math.min(L[k].quantidade * L[k].preco_unit, melhor.s.por[k]); L[k].promocao_id = melhor.p.id; });
      var dv = ks.reduce(function (s, k) { return s + L[k].desconto; }, 0);
      desconto += dv;
      aplicadas.push({ id: melhor.p.id, nome: nomeVisivel(melhor.p), tipo: melhor.p.tipo, desconto: dv });
      livres = livres.filter(function (k) { return ks.indexOf(k) < 0; });
    }
    return { linhas: L, desconto: desconto, aplicadas: aplicadas };
  }

  // "perto de vencer" nunca aparece para o cliente: no caixa e no app é só uma promoção comum (pedido de Tom 16/12)
  function nomeVisivel(p) { return p.tipo === 'vencer' ? 'Promoção' : p.nome; }

  // selo para o card do produto no caixa e no app: a melhor promoção do produto, vista com 1 unidade
  // devolve null ou { id, tipo, selo, por (preço unitário com a promoção ou null), cada (texto curto) }
  function selo(produto, promos, agora) {
    var brl = function (c) { return 'R$ ' + (c / 100).toFixed(2).replace('.', ','); };
    var melhor = null;
    (promos || []).forEach(function (p) {
      if (!vigente(p, agora) || !vale(p, produto.id)) return;
      var r = p.regra, s = null, preco = int(produto.preco);
      if (p.tipo === 'preco_fixo' && int(r.preco) < preco) s = { selo: 'De/Por', por: int(r.preco), peso: preco - int(r.preco) };
      else if (p.tipo === 'percentual') s = { selo: '-' + int(r.pct) + '%', por: Math.round(preco * (100 - int(r.pct)) / 100), peso: preco * int(r.pct) / 100 };
      else if (p.tipo === 'vencer') s = { selo: '-' + int(r.pct) + '%', por: Math.round(preco * (100 - int(r.pct)) / 100), peso: preco * int(r.pct) / 100 };
      else if (p.tipo === 'progressivo' && int(r.preco) < preco) s = { selo: 'A partir de ' + int(r.min), por: null, cada: 'A partir de ' + int(r.min) + ': ' + brl(int(r.preco)) + ' cada', peso: (preco - int(r.preco)) / 2 };
      else if (p.tipo === 'leve_pague') s = { selo: 'Leve ' + int(r.leve) + ', pague ' + int(r.pague), por: null, cada: 'Leve ' + int(r.leve) + ', pague ' + int(r.pague), peso: preco * (int(r.leve) - int(r.pague)) / int(r.leve) / 2 };
      else if (p.tipo === 'combo') s = { selo: 'Kit', por: null, cada: (/^kit\b/i.test(p.nome) ? p.nome : 'Kit ' + p.nome) + ': ' + brl(int(r.preco)), peso: 0.01 };
      if (s && (!melhor || s.peso > melhor.peso)) { s.id = p.id; s.tipo = p.tipo; s.nome = nomeVisivel(p); melhor = s; }
    });
    if (melhor) delete melhor.peso;
    return melhor;
  }

  // "agora" a partir de um Date e de um fuso (ex.: America/Sao_Paulo). Sem fuso, usa o relógio do aparelho.
  function agoraEm(d, fuso) {
    d = d || new Date();
    if (fuso && typeof Intl !== 'undefined') {
      try {
        var f = new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
        var v = {}; f.forEach(function (x) { v[x.type] = x.value; });
        return { ms: d.getTime(), dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(v.weekday), min: (int(v.hour) % 24) * 60 + int(v.minute) };
      } catch (e) { /* fuso inválido: relógio do aparelho */ }
    }
    return { ms: d.getTime(), dow: d.getDay(), min: d.getHours() * 60 + d.getMinutes() };
  }

  g.PagNowPromo = { TIPOS: TIPOS, NOME_TIPO: NOME_TIPO, vigente: vigente, regraOk: regraOk, vale: vale, calcular: calcular, selo: selo, agoraEm: agoraEm };
})(typeof window !== 'undefined' ? window : globalThis);
