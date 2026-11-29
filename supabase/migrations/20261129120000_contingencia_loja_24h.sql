-- Contingência da LOJA: só vale se o último sinal do caixa foi há menos de 24 h
-- (antes eram 7 dias). Igual à regra que já vale para um caixa específico.
--
-- Por quê: em 29/11 a Lira Holanda estava em contingência havia 3 dias só porque
-- os celulares de teste foram desligados. Com 7 dias, qualquer loja cujo tablet
-- fique desligado num fim de semana libera compra pelo app sem ninguém saber.
--
-- Para voltar atrás: rodar de novo a função de 20261126130000_contingencia_por_caixa.sql
-- (troca '24 hours' por '7 days'). Nada é apagado.
create or replace function public.loja_contingencia(p_local uuid) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare
  v_emp uuid; v_auto boolean; v_ult timestamptz; v_on boolean; v_aberta uuid;
  v_lim constant interval := interval '90 seconds';
begin
  select empresa_id, (contingencia_auto and ativo) into v_emp, v_auto from locais where id = p_local and tipo = 'loja';
  if not found then return false; end if;
  select max(ultimo_sinal) into v_ult from dispositivos
   where local_id = p_local and ativo and ultimo_sinal > now() - interval '24 hours';
  v_on := coalesce(v_auto, false) and v_ult is not null and v_ult < now() - v_lim;
  select id into v_aberta from contingencias where local_id = p_local and fim is null and dispositivo_id is null;
  if v_on and v_aberta is null then
    insert into contingencias (empresa_id, local_id, inicio, sem_sinal_desde) values (v_emp, p_local, v_ult + v_lim, v_ult)
    on conflict do nothing;
  elsif not v_on and v_aberta is not null then
    update contingencias set fim = now() where id = v_aberta and fim is null;
  end if;
  return v_on;
end $$;
