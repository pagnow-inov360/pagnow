-- App do cliente: conferir a localização do cliente antes de mandar a cobrança para a maquininha (opção por loja, desligada por padrão).
-- latitude/longitude: ponto da loja, marcado no Painel. app_raio_m: distância aceita em metros (o GPS erra dentro de prédio).
-- A posição do cliente é usada só na conferência e não é gravada em lugar nenhum.
-- Para voltar atrás: supabase/migrations/rollback/20261223060000_app_maquininha_local_desfazer.sql
alter table public.locais
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists app_raio_m integer not null default 150,
  add column if not exists app_exige_local boolean not null default false;
alter table public.locais
  add constraint locais_ponto_ok check ((latitude is null) = (longitude is null) and (latitude is null or (latitude between -90 and 90 and longitude between -180 and 180))),
  add constraint locais_raio_ok check (app_raio_m between 50 and 1000),
  add constraint locais_exige_ponto check (not app_exige_local or latitude is not null);
