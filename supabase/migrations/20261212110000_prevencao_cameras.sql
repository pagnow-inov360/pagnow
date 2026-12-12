-- Prevenção › Alertas de desvio (12/12/2026)
-- As câmeras da loja (RTSP) são lidas pelo Frigate num computador da própria loja. Um programa pequeno
-- ("ponte", pasta /cameras do site) manda ao PagNow só o EVENTO "pessoa na câmera" (hora, câmera, zonas).
-- O PagNow junta as passagens em VISITAS, cruza com as vendas e gera alerta quando a pessoa sai sem compra.
-- LGPD: nada de reconhecimento facial nem identificação da pessoa; só o evento. Vídeo e foto só dos alertas,
-- guardados 7 dias no bucket privado "seguranca" (só dono/gerente veem).
--
-- Como desfazer (não apaga vendas nem nada do caixa):
--   select cron.unschedule('cameras_avaliar'); select cron.unschedule('cameras_resumo');
--   drop table public.cameras_eventos, public.cameras_visitas, public.cameras_pontes cascade;
--   drop function public.cameras_registrar_evento(uuid, jsonb), public.cameras_avaliar(), public.prevencao_ponte_codigo(uuid, text),
--     public.prevencao_revisar(uuid, text, text), public.prevencao_ponte_ativa(uuid, boolean), public.prevencao_regras(uuid, jsonb), public.cameras_chamar(text);
--   alter table public.locais drop column prevencao;

alter table public.locais add column if not exists prevencao jsonb not null default '{"alertas": true, "tempo_min_s": 45, "zonas_produto": ["geladeira", "prateleira", "freezer"]}'::jsonb;

-- computador da loja que roda o Frigate (um por loja, pode haver mais)
create table if not exists public.cameras_pontes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  local_id uuid not null references public.locais(id) on delete cascade,
  nome text not null default 'Computador da loja',
  codigo_hash text unique,          -- código de ativação (8 letras, 72 h), digitado na instalação
  codigo_expira timestamptz,
  token_hash text unique,           -- a ponte guarda só o token; o banco guarda o hash
  ativo boolean not null default true,
  ultimo_sinal timestamptz,
  versao text,
  cameras jsonb not null default '[]'::jsonb,   -- [{nome, ok, fps}] informado pela ponte
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

-- uma passagem de pessoa numa câmera (um evento do Frigate)
create table if not exists public.cameras_eventos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  local_id uuid not null references public.locais(id) on delete cascade,
  ponte_id uuid not null references public.cameras_pontes(id) on delete cascade,
  frigate_id text not null,
  camera text not null,
  inicio timestamptz not null,
  fim timestamptz not null,
  zonas text[] not null default '{}',
  score numeric,
  tem_clipe boolean not null default false,
  visita_id uuid,
  criado_em timestamptz not null default now(),
  unique (ponte_id, frigate_id)
);

-- visita = passagens que se encostam (entrou e saiu), em qualquer câmera da loja
create table if not exists public.cameras_visitas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  local_id uuid not null references public.locais(id) on delete cascade,
  inicio timestamptz not null,
  fim timestamptz not null,
  cameras text[] not null default '{}',
  zonas text[] not null default '{}',
  passagens integer not null default 1,
  situacao text not null default 'aberta' check (situacao in ('aberta','com_compra','sem_alerta','abastecedor','alerta')),
  alerta text check (alerta in ('recusado','cancelado','abandonado','zona_sem_pagar','tempo_sem_compra')),
  gravidade text check (gravidade in ('alta','media')),
  venda_ids uuid[] not null default '{}',
  eventos_seg uuid[] not null default '{}',
  revisao text not null default 'pendente' check (revisao in ('pendente','furto','so_olhou','falso_alarme')),
  revisado_por uuid,
  revisado_em timestamptz,
  obs text,
  clipes jsonb not null default '[]'::jsonb,   -- [{frigate_id, camera, video, foto}] caminhos no bucket "seguranca"
  clipe_pedido boolean not null default false,
  midia_expira timestamptz,
  avaliado_em timestamptz,
  criado_em timestamptz not null default now()
);
alter table public.cameras_eventos drop constraint if exists cameras_eventos_visita_fk;
alter table public.cameras_eventos add constraint cameras_eventos_visita_fk foreign key (visita_id) references public.cameras_visitas(id) on delete set null;
create index if not exists cameras_visitas_local_inicio on public.cameras_visitas (local_id, inicio desc);
create index if not exists cameras_visitas_abertas on public.cameras_visitas (fim) where situacao = 'aberta';
create index if not exists cameras_visitas_pedido on public.cameras_visitas (local_id) where clipe_pedido;
create index if not exists cameras_eventos_visita on public.cameras_eventos (visita_id);

alter table public.cameras_pontes enable row level security;
alter table public.cameras_eventos enable row level security;
alter table public.cameras_visitas enable row level security;
drop policy if exists cam_pontes_ler on public.cameras_pontes;
create policy cam_pontes_ler on public.cameras_pontes for select using (public.app_acessa_local(empresa_id, local_id, '{dono,gerente}'));
drop policy if exists cam_eventos_ler on public.cameras_eventos;
create policy cam_eventos_ler on public.cameras_eventos for select using (public.app_acessa_local(empresa_id, local_id, '{dono,gerente}'));
drop policy if exists cam_visitas_ler on public.cameras_visitas;
create policy cam_visitas_ler on public.cameras_visitas for select using (public.app_acessa_local(empresa_id, local_id, '{dono,gerente}'));
-- escrita só pelas funções abaixo (security definer) e pela função "cameras" do servidor
revoke insert, update, delete on public.cameras_pontes, public.cameras_eventos, public.cameras_visitas from anon, authenticated;
-- hash do código e do token nunca saem para o Painel
revoke select on public.cameras_pontes from anon, authenticated;
grant select (id, empresa_id, local_id, nome, codigo_expira, ativo, ultimo_sinal, versao, cameras, criado_em) on public.cameras_pontes to authenticated;

-- grava uma passagem e junta à visita aberta que encosta nela (30 s de folga); chamada só pelo servidor
create or replace function public.cameras_registrar_evento(p_ponte uuid, ev jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  p record; v_ini timestamptz; v_fim timestamptz; v_id uuid; v_vis uuid; v_zonas text[];
begin
  select * into p from cameras_pontes where id = p_ponte and ativo;
  if not found then raise exception 'ponte inativa'; end if;
  v_ini := to_timestamp((ev->>'start_time')::double precision);
  v_fim := to_timestamp(coalesce((ev->>'end_time')::double precision, (ev->>'start_time')::double precision));
  if v_fim < v_ini then v_fim := v_ini; end if;
  if v_fim - v_ini > interval '2 hours' then v_fim := v_ini + interval '2 hours'; end if;
  select coalesce(array_agg(distinct lower(z)), '{}') into v_zonas from jsonb_array_elements_text(coalesce(ev->'zones', '[]'::jsonb)) z;

  insert into cameras_eventos (empresa_id, local_id, ponte_id, frigate_id, camera, inicio, fim, zonas, score, tem_clipe)
  values (p.empresa_id, p.local_id, p.id, left(ev->>'id', 80), left(coalesce(ev->>'camera', 'camera'), 60), v_ini, v_fim, v_zonas,
          nullif(ev->>'score', '')::numeric, coalesce((ev->>'has_clip')::boolean, false))
  on conflict (ponte_id, frigate_id) do nothing
  returning id into v_id;
  if v_id is null then return null; end if;  -- já recebido (a ponte reenvia sem medo)

  select id into v_vis from cameras_visitas
   where local_id = p.local_id and situacao = 'aberta'
     and v_ini <= fim + interval '30 seconds' and v_fim >= inicio - interval '30 seconds'
   order by inicio limit 1 for update;
  if v_vis is null then
    insert into cameras_visitas (empresa_id, local_id, inicio, fim, cameras, zonas)
    values (p.empresa_id, p.local_id, v_ini, v_fim, array[left(coalesce(ev->>'camera', 'camera'), 60)], v_zonas)
    returning id into v_vis;
  else
    update cameras_visitas set
      inicio = least(inicio, v_ini), fim = greatest(fim, v_fim), passagens = passagens + 1,
      cameras = (select array_agg(distinct c) from unnest(cameras || left(coalesce(ev->>'camera', 'camera'), 60)) c),
      zonas = (select coalesce(array_agg(distinct z), '{}') from unnest(zonas || v_zonas) z)
    where id = v_vis;
  end if;
  update cameras_eventos set visita_id = v_vis where id = v_id;
  return v_vis;
end $$;
revoke all on function public.cameras_registrar_evento(uuid, jsonb) from public, anon, authenticated;

-- decide cada visita 2 min depois que ela termina: compra, abastecedor, sem alerta ou alerta
create or replace function public.cameras_avaliar()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v record; cfg jsonb; n int := 0; v_vendas uuid[]; v_ev uuid[]; v_tipos text[]; v_alerta text; v_grav text; v_sit text; v_zp text[];
begin
  for v in select cv.*, l.prevencao from cameras_visitas cv join locais l on l.id = cv.local_id
           where cv.situacao = 'aberta' and cv.fim < now() - interval '2 minutes'
           order by cv.fim limit 500 for update of cv skip locked loop
    cfg := coalesce(v.prevencao, '{}'::jsonb);
    v_alerta := null; v_grav := null;
    -- compra paga na loja durante a visita (caixa, app do cliente, contingência ou atendente)
    select coalesce(array_agg(id), '{}') into v_vendas from vendas
     where local_id = v.local_id and status = 'paga'
       and coalesce(finalizada_em, iniciada_em) between v.inicio - interval '1 minute' and v.fim + interval '3 minutes';
    -- tentativas que não viraram venda (recusado, cancelado, abandonado) no caixa da loja
    select coalesce(array_agg(id), '{}'), coalesce(array_agg(distinct tipo::text), '{}') into v_ev, v_tipos from eventos_seguranca
     where local_id = v.local_id and tipo in ('pagamento_negado','venda_cancelada','carrinho_abandonado')
       and ocorrido_em between v.inicio - interval '1 minute' and v.fim + interval '1 minute';
    select coalesce(array_agg(lower(x)), '{}') into v_zp from jsonb_array_elements_text(coalesce(cfg->'zonas_produto', '["geladeira","prateleira","freezer"]'::jsonb)) x;

    if cardinality(v_vendas) > 0 then
      v_sit := 'com_compra';
    elsif exists (select 1 from movimentacoes m where m.destino_id = v.local_id and m.desfeita_em is null
                  and m.feito_em between v.inicio - interval '45 minutes' and v.fim + interval '45 minutes') then
      v_sit := 'abastecedor';   -- abastecimento/contagem na loja nesse horário: não é cliente
    elsif coalesce((cfg->>'alertas')::boolean, true) is false then
      v_sit := 'sem_alerta';
    else
      if 'pagamento_negado' = any (v_tipos) then v_alerta := 'recusado'; v_grav := 'alta';
      elsif 'venda_cancelada' = any (v_tipos) then v_alerta := 'cancelado'; v_grav := 'alta';
      elsif 'carrinho_abandonado' = any (v_tipos) then v_alerta := 'abandonado'; v_grav := 'alta';
      elsif v.zonas && v_zp then v_alerta := 'zona_sem_pagar'; v_grav := 'alta';
      elsif v.fim - v.inicio >= make_interval(secs => coalesce((cfg->>'tempo_min_s')::int, 45)) then v_alerta := 'tempo_sem_compra'; v_grav := 'media';
      end if;
      v_sit := case when v_alerta is null then 'sem_alerta' else 'alerta' end;
    end if;

    update cameras_visitas set situacao = v_sit, alerta = v_alerta, gravidade = v_grav, venda_ids = v_vendas, eventos_seg = v_ev,
      clipe_pedido = (v_sit = 'alerta'), midia_expira = case when v_sit = 'alerta' then now() + interval '7 days' end, avaliado_em = now()
     where id = v.id;
    n := n + 1;
  end loop;
  -- limpeza do que não tem imagem: passagens e visitas comuns ficam 30 dias; alertas ficam 180 dias (sem vídeo após 7)
  delete from cameras_visitas where situacao <> 'alerta' and situacao <> 'aberta' and fim < now() - interval '30 days';
  delete from cameras_visitas where situacao = 'alerta' and fim < now() - interval '180 days';
  delete from cameras_eventos where fim < now() - interval '30 days';
  return n;
end $$;
revoke all on function public.cameras_avaliar() from public, anon, authenticated;

-- Painel: código de ativação para o computador da loja (dono ou gerente da loja)
create or replace function public.prevencao_ponte_codigo(p_local uuid, p_nome text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l record; cod text := ''; alf text := 'ACDEFHJKMNPRTUVWXY34679'; i int; v_id uuid;
begin
  select * into l from locais where id = p_local;
  if not found or not app_acessa_local(l.empresa_id, l.id, '{dono,gerente}') then raise exception 'sem permissão'; end if;
  for i in 1..8 loop cod := cod || substr(alf, 1 + floor(random() * length(alf))::int, 1); end loop;
  insert into cameras_pontes (empresa_id, local_id, nome, codigo_hash, codigo_expira)
  values (l.empresa_id, l.id, coalesce(nullif(trim(p_nome), ''), 'Computador da loja'), encode(extensions.digest(cod, 'sha256'), 'hex'), now() + interval '72 hours')
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'codigo', substr(cod, 1, 4) || '-' || substr(cod, 5, 4), 'expira', now() + interval '72 hours');
end $$;
revoke all on function public.prevencao_ponte_codigo(uuid, text) from public, anon;
grant execute on function public.prevencao_ponte_codigo(uuid, text) to authenticated;

-- Painel: revisão do alerta (provável furto, só olhou, falso alarme) ou desligar um computador
create or replace function public.prevencao_revisar(p_visita uuid, p_revisao text, p_obs text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v record;
begin
  select * into v from cameras_visitas where id = p_visita;
  if not found or not app_acessa_local(v.empresa_id, v.local_id, '{dono,gerente}') then raise exception 'sem permissão'; end if;
  if p_revisao not in ('pendente','furto','so_olhou','falso_alarme') then raise exception 'revisão inválida'; end if;
  update cameras_visitas set revisao = p_revisao, obs = coalesce(left(p_obs, 500), obs),
    revisado_por = case when p_revisao = 'pendente' then null else auth.uid() end,
    revisado_em = case when p_revisao = 'pendente' then null else now() end
   where id = p_visita;
end $$;
revoke all on function public.prevencao_revisar(uuid, text, text) from public, anon;
grant execute on function public.prevencao_revisar(uuid, text, text) to authenticated;

create or replace function public.prevencao_ponte_ativa(p_ponte uuid, p_ativo boolean)
returns void language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select * into p from cameras_pontes where id = p_ponte;
  if not found or not app_acessa_local(p.empresa_id, p.local_id, '{dono,gerente}') then raise exception 'sem permissão'; end if;
  update cameras_pontes set ativo = p_ativo, codigo_hash = case when p_ativo then codigo_hash end where id = p_ponte;
end $$;
revoke all on function public.prevencao_ponte_ativa(uuid, boolean) from public, anon;
grant execute on function public.prevencao_ponte_ativa(uuid, boolean) to authenticated;

-- dono muda as regras da loja (alertas ligados, tempo mínimo, nomes das zonas de produto)
create or replace function public.prevencao_regras(p_local uuid, p_regras jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l record; r jsonb;
begin
  select * into l from locais where id = p_local;
  if not found or not app_acessa_local(l.empresa_id, l.id, '{dono,gerente}') then raise exception 'sem permissão'; end if;
  r := jsonb_build_object(
    'alertas', coalesce((p_regras->>'alertas')::boolean, true),
    'tempo_min_s', greatest(10, least(1800, coalesce((p_regras->>'tempo_min_s')::int, 45))),
    'zonas_produto', coalesce((select jsonb_agg(distinct lower(trim(z))) from jsonb_array_elements_text(coalesce(p_regras->'zonas_produto', '[]'::jsonb)) z where trim(z) <> ''), '[]'::jsonb));
  update locais set prevencao = r where id = p_local;
  return r;
end $$;
revoke all on function public.prevencao_regras(uuid, jsonb) from public, anon;
grant execute on function public.prevencao_regras(uuid, jsonb) to authenticated;

-- avalia a cada minuto (também roda a cada sinal da ponte)
select cron.unschedule('cameras_avaliar') where exists (select 1 from cron.job where jobname = 'cameras_avaliar');
select cron.schedule('cameras_avaliar', '* * * * *', $$select public.cameras_avaliar()$$);

-- resumo do dia dos alertas (push para dono/gerente) às 22h de Fortaleza = 01h UTC
create or replace function public.cameras_chamar(p_acao text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform net.http_post(
    url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/cameras',
    body := jsonb_build_object('acao', p_acao),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
    timeout_milliseconds := 60000);
end $$;
revoke all on function public.cameras_chamar(text) from public, anon, authenticated;
select cron.unschedule('cameras_resumo') where exists (select 1 from cron.job where jobname = 'cameras_resumo');
select cron.schedule('cameras_resumo', '0 1 * * *', $$select public.cameras_chamar('resumo')$$);
