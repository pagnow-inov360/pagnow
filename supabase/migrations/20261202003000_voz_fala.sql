-- Voz do caixa por loja: null = voz do próprio tablet; senão, nome da voz da OpenAI (função fala).
alter table public.locais add column if not exists voz_fala text;
do $$ begin
  alter table public.locais add constraint locais_voz_fala_ck check (voz_fala is null or voz_fala in ('nova','coral','shimmer','marin','sage','alloy','ballad','verse','cedar'));
exception when duplicate_object then null; end $$;
