-- Bloqueio facial: versão do formato dos rostos guardados (15/12/2026).
-- 1 = cadastro antigo (1 a 4 rostos tirados no formato do Painel, antes do PR 217); 2 = formato do caixa (até 30 rostos do vídeo).
-- O Painel refaz sozinho os cadastros 1 a partir do vídeo guardado e grava 2.
-- Desfazer: alter table public.rosto_bloqueados drop column rostos_v;
alter table public.rosto_bloqueados add column if not exists rostos_v smallint not null default 1;
