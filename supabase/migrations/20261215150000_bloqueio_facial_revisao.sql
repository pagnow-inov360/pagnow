-- Bloqueio facial: revisão geral (15/12/2026)
--  - cadastro guarda até 30 rostos (o Painel tira vários do vídeo: ângulos e luz diferentes);
--  - "aprendidos": até 10 leituras da câmera da própria loja, guardadas quando o caixa bloqueia a pessoa
--    (cada uma ligada à ocorrência; "Foi engano" no Painel tira a leitura daquela ocorrência);
--  - o caixa recebe o cadastro na hora: aviso pelo Realtime (canal pn-loja-<loja>, evento "rosto", sem dados)
--    e, de reserva, a versão da lista no caixa_sinal (30 s).
--
-- Como desfazer:
--   drop trigger rosto_bloqueados_avisa on public.rosto_bloqueados; drop function public.rosto_avisa_caixas();
--   drop table public.rosto_versao;
--   alter table public.rosto_bloqueados drop column aprendidos;
--   alter table public.rosto_bloqueados drop constraint rosto_bloqueados_descritores_check,
--     add constraint rosto_bloqueados_descritores_check check (jsonb_typeof(descritores) = 'array' and jsonb_array_length(descritores) between 1 and 5);
--   (e recriar caixa_sinal sem 'rosto_em', como em 20261206* )

alter table public.rosto_bloqueados drop constraint if exists rosto_bloqueados_descritores_check;
alter table public.rosto_bloqueados add constraint rosto_bloqueados_descritores_check
  check (jsonb_typeof(descritores) = 'array' and jsonb_array_length(descritores) between 1 and 30);

alter table public.rosto_bloqueados add column if not exists aprendidos jsonb not null default '[]'::jsonb;
alter table public.rosto_bloqueados drop constraint if exists rosto_bloqueados_aprendidos_check;
alter table public.rosto_bloqueados add constraint rosto_bloqueados_aprendidos_check
  check (jsonb_typeof(aprendidos) = 'array' and jsonb_array_length(aprendidos) <= 10);

-- versão da lista por empresa (muda a cada cadastro, alteração ou liberação)
create table if not exists public.rosto_versao (
  empresa_id uuid primary key references public.empresas(id) on delete cascade,
  em timestamptz not null default now()
);
alter table public.rosto_versao enable row level security;  -- só funções (security definer) leem

create or replace function public.rosto_avisa_caixas()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_emp uuid := coalesce(new.empresa_id, old.empresa_id); r record;
begin
  insert into rosto_versao(empresa_id, em) values (v_emp, clock_timestamp())
    on conflict (empresa_id) do update set em = excluded.em;
  for r in select id from locais where empresa_id = v_emp and rosto_bloqueio loop
    begin
      perform realtime.send(jsonb_build_object('m', 2), 'rosto', 'pn-loja-' || r.id::text, false);
    exception when others then null;  -- o aviso nunca pode travar o cadastro
    end;
  end loop;
  return null;
end $$;

drop trigger if exists rosto_bloqueados_avisa on public.rosto_bloqueados;
create trigger rosto_bloqueados_avisa after insert or update or delete on public.rosto_bloqueados
  for each row execute function public.rosto_avisa_caixas();

-- ligar/desligar a loja também avisa o caixa na hora
create or replace function public.rosto_loja_avisa()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.rosto_bloqueio is distinct from old.rosto_bloqueio then
    insert into rosto_versao(empresa_id, em) values (new.empresa_id, clock_timestamp())
      on conflict (empresa_id) do update set em = excluded.em;
    begin
      perform realtime.send(jsonb_build_object('m', 2), 'rosto', 'pn-loja-' || new.id::text, false);
    exception when others then null;
    end;
  end if;
  return null;
end $$;
drop trigger if exists locais_rosto_avisa on public.locais;
create trigger locais_rosto_avisa after update of rosto_bloqueio on public.locais
  for each row execute function public.rosto_loja_avisa();

create or replace function public.caixa_sinal(p_token text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid; v_local uuid; v_emp uuid; v_auto boolean; v_est timestamptz; v_rosto timestamptz;
begin
  if p_token is null or length(p_token) < 40 or length(p_token) > 200 then return jsonb_build_object('ok', false); end if;
  update dispositivos set ultimo_sinal = now()
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and ativo
   returning id, local_id, empresa_id into v_id, v_local, v_emp;
  if v_id is null then return jsonb_build_object('ok', false); end if;
  update contingencias set fim = now() where dispositivo_id = v_id and fim is null;
  perform loja_contingencia(v_local);
  select contingencia_auto into v_auto from locais where id = v_local;
  select em into v_est from loja_estoque_versao where local_id = v_local;
  select em into v_rosto from rosto_versao where empresa_id = v_emp;
  return jsonb_build_object('ok', true, 'contingencia', coalesce(v_auto, false), 'caixa', v_id, 'estoque_em', v_est, 'loja', v_local, 'rosto_em', v_rosto);
end $function$;
