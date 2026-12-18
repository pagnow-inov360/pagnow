-- PDV do vendedor (/vendedor/): o aparelho do vendedor anda entre as lojas da empresa.
-- 1) Marca os aparelhos de vendedor (dispositivos.vendedor). Ativação pelo /vendedor/ já nasce marcada;
--    os que já existem se marcam sozinhos no primeiro "catálogo" do app do vendedor.
-- 2) O sinal do celular do vendedor NÃO conta como "caixa da loja funcionando":
--    não esconde a contingência do caixa (loja_contingencia), não abre contingência quando o vendedor
--    fecha o app (caixa_contingencia) e não dispara aviso de "caixa fora do ar" (caixas_alerta).
-- Desfazer: migrations/rollback/20261218010000_vendedor_troca_loja_desfazer.sql

alter table public.dispositivos add column if not exists vendedor boolean not null default false;

create or replace function public.loja_contingencia(p_local uuid)
 returns boolean language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_emp uuid; v_auto boolean; v_ult timestamptz; v_on boolean; v_aberta uuid;
  v_lim constant interval := interval '90 seconds';
begin
  select empresa_id, (contingencia_auto and ativo) into v_emp, v_auto from locais where id = p_local and tipo = 'loja';
  if not found then return false; end if;
  select max(ultimo_sinal) into v_ult from dispositivos
   where local_id = p_local and ativo and not vendedor and ultimo_sinal > now() - interval '24 hours';
  v_on := coalesce(v_auto, false) and v_ult is not null and v_ult < now() - v_lim;
  select id into v_aberta from contingencias where local_id = p_local and fim is null and dispositivo_id is null;
  if v_on and v_aberta is null then
    insert into contingencias (empresa_id, local_id, inicio, sem_sinal_desde) values (v_emp, p_local, v_ult + v_lim, v_ult)
    on conflict do nothing;
  elsif not v_on and v_aberta is not null then
    update contingencias set fim = now() where id = v_aberta and fim is null;
  end if;
  return v_on;
end $function$;

create or replace function public.caixa_contingencia(p_disp uuid, p_local uuid)
 returns boolean language plpgsql security definer set search_path to 'public'
as $function$
declare
  d dispositivos; v_auto boolean; v_on boolean; v_aberta uuid;
  v_lim constant interval := interval '90 seconds';
begin
  if p_disp is null then return false; end if;
  select * into d from dispositivos where id = p_disp and local_id = p_local and ativo;
  if not found then return false; end if;
  select (contingencia_auto and ativo) into v_auto from locais where id = p_local and tipo = 'loja';
  -- sem sinal há mais de 90 s e há menos de 24 h (caixa desligado há dias não libera nada);
  -- aparelho de vendedor nunca abre contingência
  v_on := coalesce(v_auto, false) and not d.vendedor and d.ultimo_sinal is not null
          and d.ultimo_sinal < now() - v_lim and d.ultimo_sinal > now() - interval '24 hours';
  select id into v_aberta from contingencias where dispositivo_id = p_disp and fim is null;
  if v_on and v_aberta is null then
    insert into contingencias (empresa_id, local_id, dispositivo_id, inicio, sem_sinal_desde)
    values (d.empresa_id, p_local, p_disp, d.ultimo_sinal + v_lim, d.ultimo_sinal) on conflict do nothing;
  elsif not v_on and v_aberta is not null then
    update contingencias set fim = now() where id = v_aberta and fim is null;
  end if;
  return v_on;
end $function$;

create or replace function public.caixas_alerta()
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare r record; n integer := 0; v_tela_em timestamptz; v_sistema boolean; v_internet boolean; v_reaberto boolean;
begin
  for r in
    select d.id, d.ativo, d.ultimo_sinal, d.alerta_fora_desde, d.alerta_tipo, d.tela,
           (l.ativo and l.tipo = 'loja' and not coalesce(l.teste, false) and not d.vendedor) as vale
      from dispositivos d join locais l on l.id = d.local_id
     where d.alerta_tipo is not null or d.alerta_fora_desde is not null
        or (d.ativo and d.ultimo_sinal > now() - interval '24 hours')
  loop
    v_tela_em := nullif(r.tela->>'em', '')::timestamptz;
    v_sistema := coalesce(r.ativo and r.vale and r.tela->>'estado' = 'fora' and v_tela_em < now() - interval '60 seconds'
                 and r.ultimo_sinal > now() - interval '24 hours', false);
    v_internet := coalesce(r.ativo and r.vale and not v_sistema
                  and r.ultimo_sinal < now() - interval '3 minutes' and r.ultimo_sinal > now() - interval '24 hours', false);
    if v_sistema and r.alerta_tipo is distinct from 'sistema' then
      update dispositivos set alerta_tipo = 'sistema', alerta_fora_desde = v_tela_em where id = r.id;
      perform public.avisos_caixa2(r.id, 'sistema', v_tela_em, 'sistema', false); n := n + 1;
    elsif v_internet and r.alerta_tipo is null then
      update dispositivos set alerta_tipo = 'internet', alerta_fora_desde = r.ultimo_sinal where id = r.id;
      perform public.avisos_caixa2(r.id, 'internet', r.ultimo_sinal, 'internet', false); n := n + 1;
    elsif (r.alerta_tipo is not null or r.alerta_fora_desde is not null) and not v_sistema
          and (not r.ativo or not coalesce(r.vale, false) or r.ultimo_sinal > now() - interval '90 seconds') then
      update dispositivos set alerta_tipo = null, alerta_fora_desde = null where id = r.id;
      if r.ativo and coalesce(r.vale, false) and r.alerta_fora_desde is not null then
        v_reaberto := coalesce(r.tela->>'estado' = 'abriu' and v_tela_em > r.alerta_fora_desde, false);
        perform public.avisos_caixa2(r.id, 'voltou', r.alerta_fora_desde, coalesce(r.alerta_tipo, 'internet'), v_reaberto); n := n + 1;
      end if;
    end if;
  end loop;
  return n;
end $function$;
