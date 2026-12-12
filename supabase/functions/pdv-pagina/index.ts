// Desativada (12/12/2026): entregava um protótipo antigo do caixa para a Netlify. O caixa de verdade é o index.html da raiz.
Deno.serve(() => new Response(JSON.stringify({ erro: "desativada" }), { status: 410, headers: { "Content-Type": "application/json" } }));
