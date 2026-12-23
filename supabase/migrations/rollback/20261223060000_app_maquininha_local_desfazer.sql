-- Desfaz 20261223060000_app_maquininha_local.sql. Para só desligar, basta: update locais set app_exige_local = false;
-- Antes de rodar, voltar o Painel e a função cartao para a versão anterior (eles leem estas colunas).
alter table public.locais
  drop constraint if exists locais_exige_ponto, drop constraint if exists locais_raio_ok, drop constraint if exists locais_ponto_ok;
alter table public.locais
  drop column if exists app_exige_local, drop column if exists app_raio_m, drop column if exists longitude, drop column if exists latitude;
