-- IA externa (ChatGPT ou Claude) dentro da Inteligência.
-- Guarda o uso de cada chamada (para o limite de gasto do mês) e as mudanças de cadastro feitas pelo
-- Assistente, com o valor anterior para desfazer. A chave continua no cofre (ia_conexao_salvar/ia_conexao_chave).
-- Para voltar atrás:
--   drop function if exists public.ia_aplicar_cadastro(uuid, text, jsonb);
--   drop function if exists public.ia_aplicar_fotos(uuid, jsonb);
--   drop function if exists public.ia_desfazer(uuid);
--   drop function if exists public.ia_gasto_mes(uuid);
--   drop table if exists public.ia_acoes; drop table if exists public.ia_uso;

create table if not exists public.ia_uso (
  id bigserial primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  user_id uuid,
  acao text not null,
  provedor text not null,
  modelo text,
  tokens_in integer not null default 0,
  tokens_out integer not null default 0,
  custo_centavos integer not null default 0,
  criado_em timestamptz not null default now()
);
create index if not exists ia_uso_emp_em on public.ia_uso (empresa_id, criado_em desc);
alter table public.ia_uso enable row level security;
create policy ia_uso_ler on public.ia_uso for select to authenticated using (app_eh_membro(empresa_id, '{dono,gerente}'));
-- só o servidor grava

create table if not exists public.ia_acoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  user_id uuid default auth.uid(),
  tipo text not null,
  itens jsonb not null,            -- [{produto_id, antes:{...}, depois:{...}}]
  criado_em timestamptz not null default now(),
  desfeito_em timestamptz
);
create index if not exists ia_acoes_emp on public.ia_acoes (empresa_id, criado_em desc);
alter table public.ia_acoes enable row level security;
create policy ia_acoes_ler on public.ia_acoes for select to authenticated using (app_eh_membro(empresa_id, '{dono,gerente}'));

-- gasto estimado do mês (fuso de Fortaleza)
create or replace function public.ia_gasto_mes(p_empresa uuid)
returns integer language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(custo_centavos), 0)::int from ia_uso
  where empresa_id = p_empresa
    and criado_em >= (date_trunc('month', now() at time zone 'America/Fortaleza') at time zone 'America/Fortaleza')
$$;
revoke all on function public.ia_gasto_mes(uuid) from public, anon;
grant execute on function public.ia_gasto_mes(uuid) to authenticated, service_role;

-- grava NCM/CEST ou categoria/subcategoria sugeridos e confirmados pelo dono ou gerente
create or replace function public.ia_aplicar_cadastro(p_empresa uuid, p_tipo text, p_itens jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare it jsonb; p record; v_log jsonb := '[]'::jsonb; v_id uuid; n int := 0;
  v_ncm text; v_cest text; v_cat uuid; v_sub uuid;
begin
  if not app_eh_membro(p_empresa, '{dono,gerente}') then raise exception 'sem acesso'; end if;
  if p_tipo not in ('ncm', 'categoria') then raise exception 'tipo inválido'; end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 500 then raise exception 'itens inválidos'; end if;
  for it in select * from jsonb_array_elements(p_itens) loop
    select id, ncm, cest, categoria_id, subcategoria_id into p from produtos
      where id = (it->>'produto_id')::uuid and empresa_id = p_empresa;
    if not found then continue; end if;
    if p_tipo = 'ncm' then
      v_ncm := regexp_replace(coalesce(it->>'ncm', ''), '\D', '', 'g');
      v_cest := nullif(regexp_replace(coalesce(it->>'cest', ''), '\D', '', 'g'), '');
      if length(v_ncm) <> 8 then continue; end if;
      if v_cest is not null and length(v_cest) <> 7 then v_cest := null; end if;
      update produtos set ncm = v_ncm, cest = coalesce(v_cest, cest), ncm_fonte = 'ia', atualizado_em = now() where id = p.id;
      v_log := v_log || jsonb_build_object('produto_id', p.id, 'antes', jsonb_build_object('ncm', p.ncm, 'cest', p.cest),
                                           'depois', jsonb_build_object('ncm', v_ncm, 'cest', coalesce(v_cest, p.cest)));
    else
      v_cat := (it->>'categoria_id')::uuid; v_sub := nullif(it->>'subcategoria_id', '')::uuid;
      if not exists (select 1 from categorias where id = v_cat and empresa_id = p_empresa) then continue; end if;
      if v_sub is not null and not exists (select 1 from categorias where id = v_sub and empresa_id = p_empresa and pai_id = v_cat) then v_sub := null; end if;
      update produtos set categoria_id = v_cat, subcategoria_id = v_sub, atualizado_em = now() where id = p.id;
      v_log := v_log || jsonb_build_object('produto_id', p.id, 'antes', jsonb_build_object('categoria_id', p.categoria_id, 'subcategoria_id', p.subcategoria_id),
                                           'depois', jsonb_build_object('categoria_id', v_cat, 'subcategoria_id', v_sub));
    end if;
    n := n + 1;
  end loop;
  if n = 0 then return jsonb_build_object('gravados', 0); end if;
  insert into ia_acoes (empresa_id, tipo, itens) values (p_empresa, p_tipo, v_log) returning id into v_id;
  return jsonb_build_object('gravados', n, 'acao', v_id);
end $$;
revoke all on function public.ia_aplicar_cadastro(uuid, text, jsonb) from public, anon;
grant execute on function public.ia_aplicar_cadastro(uuid, text, jsonb) to authenticated;

-- liga fotos já enviadas ao storage (pasta da empresa) como foto principal; a anterior vira secundária
create or replace function public.ia_aplicar_fotos(p_empresa uuid, p_itens jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare it jsonb; v_pid uuid; v_path text; v_ant text; v_log jsonb := '[]'::jsonb; v_id uuid; n int := 0;
begin
  if not app_eh_membro(p_empresa, '{dono,gerente}') then raise exception 'sem acesso'; end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 50 then raise exception 'itens inválidos'; end if;
  for it in select * from jsonb_array_elements(p_itens) loop
    v_pid := (it->>'produto_id')::uuid; v_path := it->>'path';
    if not exists (select 1 from produtos where id = v_pid and empresa_id = p_empresa) then continue; end if;
    if v_path is null or split_part(v_path, '/', 1) <> p_empresa::text then continue; end if;
    select path into v_ant from produto_fotos where produto_id = v_pid and empresa_id = p_empresa and principal limit 1;
    update produto_fotos set principal = false where produto_id = v_pid and empresa_id = p_empresa and principal;
    insert into produto_fotos (empresa_id, produto_id, path, principal, ordem) values (p_empresa, v_pid, v_path, true, 0);
    v_log := v_log || jsonb_build_object('produto_id', v_pid, 'antes', jsonb_build_object('path', v_ant), 'depois', jsonb_build_object('path', v_path));
    n := n + 1;
  end loop;
  if n = 0 then return jsonb_build_object('gravados', 0); end if;
  insert into ia_acoes (empresa_id, tipo, itens) values (p_empresa, 'fotos', v_log) returning id into v_id;
  return jsonb_build_object('gravados', n, 'acao', v_id);
end $$;
revoke all on function public.ia_aplicar_fotos(uuid, jsonb) from public, anon;
grant execute on function public.ia_aplicar_fotos(uuid, jsonb) to authenticated;

-- desfaz uma ação do Assistente (volta os valores anteriores)
create or replace function public.ia_desfazer(p_acao uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; it jsonb; n int := 0; v_pid uuid;
begin
  select * into a from ia_acoes where id = p_acao;
  if not found or not app_eh_membro(a.empresa_id, '{dono,gerente}') then raise exception 'sem acesso'; end if;
  if a.desfeito_em is not null then raise exception 'esta mudança já foi desfeita'; end if;
  for it in select * from jsonb_array_elements(a.itens) loop
    v_pid := (it->>'produto_id')::uuid;
    if a.tipo = 'ncm' then
      update produtos set ncm = it->'antes'->>'ncm', cest = it->'antes'->>'cest', atualizado_em = now() where id = v_pid and empresa_id = a.empresa_id;
    elsif a.tipo = 'categoria' then
      update produtos set categoria_id = (it->'antes'->>'categoria_id')::uuid, subcategoria_id = (it->'antes'->>'subcategoria_id')::uuid, atualizado_em = now()
        where id = v_pid and empresa_id = a.empresa_id;
    elsif a.tipo = 'fotos' then
      delete from produto_fotos where produto_id = v_pid and empresa_id = a.empresa_id and path = it->'depois'->>'path';
      if it->'antes'->>'path' is not null then
        update produto_fotos set principal = true where produto_id = v_pid and empresa_id = a.empresa_id and path = it->'antes'->>'path';
      end if;
    end if;
    n := n + 1;
  end loop;
  update ia_acoes set desfeito_em = now() where id = p_acao;
  return jsonb_build_object('desfeitos', n);
end $$;
revoke all on function public.ia_desfazer(uuid) from public, anon;
grant execute on function public.ia_desfazer(uuid) to authenticated;
