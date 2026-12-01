-- Atendimento por áudio no caixa, por loja (Painel › Caixas):
--   voz_audio  mostra o botão "Atendimento por áudio" no caixa (ligado por padrão, como hoje)
--   voz_ia     o pedido falado é entendido pela IA externa conectada em Inteligência › IA externa
--              (modelo rápido; se a IA falhar ou demorar, o caixa segue com o entendimento próprio)
-- Para voltar atrás:
--   alter table public.locais drop column if exists voz_ia, drop column if exists voz_audio;
alter table public.locais add column if not exists voz_audio boolean not null default true;
alter table public.locais add column if not exists voz_ia boolean not null default false;
