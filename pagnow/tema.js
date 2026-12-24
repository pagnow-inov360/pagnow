// Aplica o tema guardado antes de a página aparecer (o mesmo do Painel da loja neste aparelho).
try { const t = localStorage.getItem('pn-tema'); if (t === 'claro' || t === 'medio') document.documentElement.dataset.tema = t; } catch { }
