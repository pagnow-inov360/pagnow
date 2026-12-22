-- Histórico da bateria do tablet do caixa (pedido de Tom 22/12, depois de a Villa Solis apagar com o carregador "carregando"
-- sem vencer o consumo). Hoje dispositivos.bateria guarda só a última leitura; agora cada caixa também grava uma linha
-- a cada 15 min e a cada vez que entra ou sai da tomada (no máximo uma por minuto). O Painel › Caixas mostra as últimas 24 h.
-- Guarda 30 dias por tablet.
--
-- Como desfazer:
--   rodar de novo o create function de supabase/migrations/20261219140000_caixa_bateria.sql
--   drop table if exists public.bateria_historico;

create table if not exists public.bateria_historico (
  id bigserial primary key,
  dispositivo_id uuid not null references public.dispositivos(id) on delete cascade,
  empresa_id uuid not null,
  pct smallint not null check (pct between 0 and 100),
  carregando boolean not null,
  em timestamptz not null default now()
);
create index if not exists bateria_historico_disp_em on public.bateria_historico (dispositivo_id, em desc);

alter table public.bateria_historico enable row level security;
drop policy if exists bat_hist_ler on public.bateria_historico;
create policy bat_hist_ler on public.bateria_historico for select
  using (public.app_eh_membro(empresa_id, '{dono,gerente}'::papel_membro[]));
revoke all on public.bateria_historico from anon;
grant select on public.bateria_historico to authenticated;

create or replace function public.caixa_bateria(p_token text, p_pct integer, p_carregando boolean)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid; v_emp uuid; v_ant jsonb; v_vale boolean; v_avisou boolean; v_baixa boolean; v_ult_em timestamptz; v_ult_carr boolean;
begin
  if p_token is null or length(p_token) < 40 or length(p_token) > 200 or p_pct is null or p_pct < 0 or p_pct > 100 then
    return jsonb_build_object('ok', false);
  end if;
  select d.id, d.empresa_id, d.bateria, (d.ativo and l.ativo and l.tipo = 'loja' and not coalesce(l.teste, false) and not d.vendedor)
    into v_id, v_emp, v_ant, v_vale
    from dispositivos d join locais l on l.id = d.local_id
   where d.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and d.ativo;
  if v_id is null then return jsonb_build_object('ok', false); end if;
  v_baixa := p_pct <= 20 and not coalesce(p_carregando, false);
  v_avisou := coalesce((v_ant->>'avisou')::boolean, false);
  if coalesce(p_carregando, false) or p_pct > 30 then v_avisou := false; end if;
  update dispositivos
     set bateria = jsonb_build_object('pct', p_pct, 'carregando', coalesce(p_carregando, false), 'em', now(),
                                      'avisou', v_avisou or (v_baixa and coalesce(v_vale, false)))
   where id = v_id;
  if v_baixa and not v_avisou and coalesce(v_vale, false) then
    perform public.avisos_caixa2(v_id, 'bateria', now(), 'baixa:' || p_pct, false);
  end if;
  -- histórico: a cada 15 min, ou quando entra/sai da tomada (no máximo 1 por minuto)
  select h.em, h.carregando into v_ult_em, v_ult_carr from bateria_historico h where h.dispositivo_id = v_id order by h.em desc limit 1;
  if v_ult_em is null or v_ult_em < now() - interval '15 minutes'
     or (v_ult_carr is distinct from coalesce(p_carregando, false) and v_ult_em < now() - interval '1 minute') then
    insert into bateria_historico (dispositivo_id, empresa_id, pct, carregando) values (v_id, v_emp, p_pct, coalesce(p_carregando, false));
    delete from bateria_historico where dispositivo_id = v_id and em < now() - interval '30 days';
  end if;
  return jsonb_build_object('ok', true);
end $function$;

revoke all on function public.caixa_bateria(text, integer, boolean) from public;
grant execute on function public.caixa_bateria(text, integer, boolean) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
