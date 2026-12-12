// Desativada: carga única de logos já feita em 26/11/2026.
Deno.serve(() => new Response(JSON.stringify({ erro: "desativada" }), { status: 410, headers: { "Content-Type": "application/json" } }));
