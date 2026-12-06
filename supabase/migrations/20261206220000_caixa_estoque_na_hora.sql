-- Caixa atualiza na hora depois de abastecimento, entrada ou contagem (06/12/2026)
-- Como funciona:
--   1) toda movimentação de estoque que não é venda (abastecimento, entrada, contagem, zerar, quebra, consumo...)
--      marca a hora da mudança daquela loja em loja_estoque_versao;
--   2) e manda um aviso pelo Supabase Realtime no canal "pn-loja-<id da loja>" (sem dados, só "mudou");
--   3) o caixa da loja, ao receber o aviso, confere pelo caixa_sinal (com o token do aparelho) se a hora mudou
--      de verdade e só então baixa a lista nova. Se o aviso não chegar, o sinal de 30 s pega a mudança.
-- Desfazer: drop trigger trg_estoque_mov_avisa_caixa on estoque_mov; (o caixa volta a usar só o sinal/10 min)

create table if not exists public.loja_estoque_versao (
  local_id uuid primary key references public.locais(id) on delete cascade,
  em timestamptz not null default now()
);
alter table public.loja_estoque_versao enable row level security;
revoke all on public.loja_estoque_versao from anon, authenticated;

create or replace function public.estoque_mov_avisa_caixa() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select distinct n.local_id from novas n
            where n.local_id is not null and n.tipo not in ('venda', 'cancelamento_venda') loop
    -- uma vez por transação e loja (a mesma movimentação grava várias linhas)
    if exists (select 1 from loja_estoque_versao v where v.local_id = r.local_id and v.em = now()) then continue; end if;
    insert into loja_estoque_versao(local_id, em) values (r.local_id, now())
      on conflict (local_id) do update set em = excluded.em;
    begin
      perform realtime.send(jsonb_build_object('m', 1), 'estoque', 'pn-loja-' || r.local_id::text, false);
    exception when others then null; -- o aviso nunca pode travar a movimentação
    end;
  end loop;
  return null;
end $$;
revoke all on function public.estoque_mov_avisa_caixa() from public, anon, authenticated;

drop trigger if exists trg_estoque_mov_avisa_caixa on public.estoque_mov;
create trigger trg_estoque_mov_avisa_caixa after insert on public.estoque_mov
  referencing new table as novas for each statement execute function public.estoque_mov_avisa_caixa();

create or replace function public.caixa_sinal(p_token text) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid; v_local uuid; v_auto boolean; v_est timestamptz;
begin
  if p_token is null or length(p_token) < 40 or length(p_token) > 200 then return jsonb_build_object('ok', false); end if;
  update dispositivos set ultimo_sinal = now()
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and ativo
   returning id, local_id into v_id, v_local;
  if v_id is null then return jsonb_build_object('ok', false); end if;
  update contingencias set fim = now() where dispositivo_id = v_id and fim is null;
  perform loja_contingencia(v_local);
  select contingencia_auto into v_auto from locais where id = v_local;
  select em into v_est from loja_estoque_versao where local_id = v_local;
  return jsonb_build_object('ok', true, 'contingencia', coalesce(v_auto, false), 'caixa', v_id, 'estoque_em', v_est, 'loja', v_local);
end $function$;
