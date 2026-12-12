// Desativada: teste pontual da Point (07/12/2026).
Deno.serve(() => new Response(JSON.stringify({ erro: "desativada" }), { status: 410, headers: { "Content-Type": "application/json" } }));
