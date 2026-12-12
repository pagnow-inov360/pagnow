// Desativada: a importação pontual de fotos já foi feita.
Deno.serve(() => new Response(JSON.stringify({ erro: "desativada" }), { status: 410, headers: { "Content-Type": "application/json" } }));
