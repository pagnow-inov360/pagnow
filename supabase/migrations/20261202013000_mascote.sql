-- Mascote do atendimento por voz com IA, por empresa (Painel › Caixas › Atendimento por voz).
-- mascote: chave de um mascote do sistema (nina, teo, lumi; bip só da Beep) ou 'proprio' (imagem enviada pela empresa,
-- guardada no bucket privado "marca" em mascote_path). mascote_nome: nome que a agente usa ("Fale com a ...").
alter table public.empresas add column if not exists mascote text;
alter table public.empresas add column if not exists mascote_nome text;
alter table public.empresas add column if not exists mascote_path text;
do $$ begin
  alter table public.empresas add constraint empresas_mascote_ck check (mascote is null or mascote in ('bip','nina','teo','lumi','proprio'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.empresas add constraint empresas_mascote_nome_ck check (mascote_nome is null or char_length(mascote_nome) <= 30);
exception when duplicate_object then null; end $$;
