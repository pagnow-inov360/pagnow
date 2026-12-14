-- Prevenção › Bloqueio facial (14/12/2026)
-- Lista de pessoas impedidas de comprar no caixa, reconhecidas pelo rosto NO PRÓPRIO TABLET.
-- LGPD (art. 11, dado biométrico):
--   - só entra na lista quem tem ocorrência registrada: relato do delito, data, hora, loja e o vídeo que comprova
--     (não precisa de BO). O vídeo é guardado junto do cadastro enquanto o bloqueio valer;
--   - quem regulariza o débito sai da lista na hora (Painel › "Débito regularizado" apaga o cadastro, fotos e vídeo);
--   - cada bloqueio vence em 12 meses e sai da lista sozinho (os dados são apagados ao vencer);
--   - o tablet só recebe os "descritores" (128 números por foto) e compara ali mesmo; o rosto de quem
--     não está na lista não é guardado nem enviado;
--   - opção por loja (locais.rosto_bloqueio), desligada por padrão; o caixa avisa na tela;
--   - só dono e gerente veem a lista e as ocorrências; fotos no bucket privado "seguranca".
--
-- Como desfazer (não mexe em vendas):
--   drop table public.rosto_ocorrencias, public.rosto_bloqueados, public.rosto_liberacoes cascade; drop function public.rosto_liberar(uuid, text, text);
--   alter table public.locais drop column rosto_bloqueio;
--   drop policy rosto_fotos_enviar on storage.objects; drop policy rosto_fotos_apagar on storage.objects; drop policy rosto_fotos_ler_suporte on storage.objects;

alter table public.locais add column if not exists rosto_bloqueio boolean not null default false;

create table if not exists public.rosto_bloqueados (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 80),          -- nome ou apelido para reconhecer no Painel
  motivo text not null check (length(trim(motivo)) between 10 and 1000),  -- relato do que aconteceu
  ocorrido_em timestamptz not null,                                          -- data e hora do delito
  local_id uuid not null references public.locais(id),                      -- loja da ocorrência
  video_path text not null,                                                  -- vídeo que comprova (cópia guardada no bucket "seguranca")
  valor_devido numeric(10,2) check (valor_devido is null or valor_devido >= 0),  -- quanto deve (para regularizar)
  video_origem uuid,                                                         -- vídeo de segurança do caixa de onde veio a cópia, se veio de lá
  lojas uuid[],                                                              -- onde vale (null = todas as lojas da empresa)
  descritores jsonb not null check (jsonb_typeof(descritores) = 'array' and jsonb_array_length(descritores) between 1 and 5),
  fotos text[] not null default '{}',                                        -- caminhos no bucket "seguranca"
  valido_ate date not null default (current_date + 365) check (valido_ate <= current_date + 366),
  ativo boolean not null default true,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists rosto_bloqueados_emp on public.rosto_bloqueados (empresa_id) where ativo;

-- cada vez que o caixa reconheceu alguém da lista e bloqueou a compra
create table if not exists public.rosto_ocorrencias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  local_id uuid not null references public.locais(id) on delete cascade,
  dispositivo_id uuid references public.dispositivos(id) on delete set null,
  bloqueado_id uuid references public.rosto_bloqueados(id) on delete set null,
  nome text,                         -- cópia do nome na hora (o bloqueio pode ser removido depois)
  distancia numeric,                 -- quanto menor, mais parecido (o caixa bloqueia abaixo de 0,42)
  foto_path text,                    -- foto do momento, bucket "seguranca", guardada 90 dias
  ocorrido_em timestamptz not null default now(),
  revisao text not null default 'pendente' check (revisao in ('pendente','confirmado','engano')),
  revisado_por uuid,
  revisado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists rosto_ocorrencias_emp on public.rosto_ocorrencias (empresa_id, ocorrido_em desc);

alter table public.rosto_bloqueados enable row level security;
alter table public.rosto_ocorrencias enable row level security;

drop policy if exists rosto_bl_ler on public.rosto_bloqueados;
create policy rosto_bl_ler on public.rosto_bloqueados for select using (public.app_eh_membro(empresa_id, '{dono,gerente}'));
drop policy if exists rosto_bl_criar on public.rosto_bloqueados;
create policy rosto_bl_criar on public.rosto_bloqueados for insert with check (public.app_acessa_local(empresa_id, local_id, '{dono,gerente}'));
drop policy if exists rosto_bl_alterar on public.rosto_bloqueados;
create policy rosto_bl_alterar on public.rosto_bloqueados for update using (public.app_eh_membro(empresa_id, '{dono,gerente}')) with check (public.app_eh_membro(empresa_id, '{dono,gerente}'));
drop policy if exists rosto_bl_apagar on public.rosto_bloqueados;
create policy rosto_bl_apagar on public.rosto_bloqueados for delete using (public.app_eh_membro(empresa_id, '{dono,gerente}'));

drop policy if exists rosto_oc_ler on public.rosto_ocorrencias;
create policy rosto_oc_ler on public.rosto_ocorrencias for select using (public.app_acessa_local(empresa_id, local_id, '{dono,gerente}'));
drop policy if exists rosto_oc_revisar on public.rosto_ocorrencias;
create policy rosto_oc_revisar on public.rosto_ocorrencias for update using (public.app_acessa_local(empresa_id, local_id, '{dono,gerente}')) with check (public.app_acessa_local(empresa_id, local_id, '{dono,gerente}'));
-- inclusão de ocorrência: só pela função "pdv" do servidor (service role)

-- fotos e vídeo do cadastro e fotos das ocorrências: <empresa>/rosto/... no bucket "seguranca" (leitura já coberta por seg_le: dono/gerente)
drop policy if exists rosto_fotos_enviar on storage.objects;
create policy rosto_fotos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'seguranca' and split_part(name, '/', 2) = 'rosto' and public.app_eh_membro(public.app_empresa_do_caminho(name), '{dono,gerente}'));
drop policy if exists rosto_fotos_apagar on storage.objects;
create policy rosto_fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'seguranca' and split_part(name, '/', 2) = 'rosto' and public.app_eh_membro(public.app_empresa_do_caminho(name), '{dono,gerente}'));

-- limpeza: bloqueio vencido sai da lista (dados biométricos e fotos apagados) e foto de ocorrência com mais
-- de 90 dias some. Feita pela função "pdv" do servidor (ação rosto_lista), que também tira os arquivos do Storage.

-- ---------- liberação (Tom 14/12: "a regularização dos débitos exclui o cadastro"; libera o time de suporte, gerente ou dono) ----------
-- Quem libera: dono ou gerente da empresa, ou a equipe de suporte do PagNow (kit_admins).
-- A liberação apaga o cadastro (rosto, fotos e vídeo) e deixa só um registro sem biometria: quem saiu, quando, por quê e quem liberou.
create table if not exists public.rosto_liberacoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null,
  motivo text not null check (motivo in ('regularizado','erro_cadastro','vencido')),  -- vencido: 12 meses, tirado pelo sistema
  valor_devido numeric(10,2),
  obs text,
  liberado_por uuid,                 -- null quando o sistema tirou por vencimento
  liberado_em timestamptz not null default now()
);
alter table public.rosto_liberacoes enable row level security;
drop policy if exists rosto_lib_ler on public.rosto_liberacoes;
create policy rosto_lib_ler on public.rosto_liberacoes for select using (public.app_eh_membro(empresa_id, '{dono,gerente}') or exists (select 1 from kit_admins a where a.user_id = auth.uid()));

-- apagar só pela liberação (fica registrado)
drop policy if exists rosto_bl_apagar on public.rosto_bloqueados;
-- suporte do PagNow também enxerga a lista (para atender o pedido de liberação)
drop policy if exists rosto_bl_ler on public.rosto_bloqueados;
create policy rosto_bl_ler on public.rosto_bloqueados for select using (public.app_eh_membro(empresa_id, '{dono,gerente}') or exists (select 1 from kit_admins a where a.user_id = auth.uid()));

create or replace function public.rosto_liberar(p_id uuid, p_motivo text, p_obs text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r rosto_bloqueados;
begin
  select * into r from rosto_bloqueados where id = p_id;
  if r.id is null then raise exception 'Cadastro não encontrado'; end if;
  if not (app_eh_membro(r.empresa_id, '{dono,gerente}') or exists (select 1 from kit_admins a where a.user_id = auth.uid())) then
    raise exception 'Só o dono, o gerente ou o suporte do PagNow liberam';
  end if;
  if p_motivo not in ('regularizado','erro_cadastro') then raise exception 'Motivo inválido'; end if;
  insert into rosto_liberacoes (empresa_id, nome, motivo, valor_devido, obs, liberado_por)
    values (r.empresa_id, r.nome, p_motivo, r.valor_devido, nullif(left(trim(coalesce(p_obs, '')), 300), ''), auth.uid());
  delete from rosto_bloqueados where id = p_id;
  -- arquivos a apagar no Storage (o Painel apaga em seguida)
  return jsonb_build_object('ok', true, 'arquivos', to_jsonb(array_append(r.fotos, r.video_path)));
end $$;
revoke all on function public.rosto_liberar(uuid, text, text) from public, anon;
grant execute on function public.rosto_liberar(uuid, text, text) to authenticated;

drop policy if exists rosto_fotos_apagar on storage.objects;
create policy rosto_fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'seguranca' and split_part(name, '/', 2) = 'rosto' and (public.app_eh_membro(public.app_empresa_do_caminho(name), '{dono,gerente}') or exists (select 1 from public.kit_admins a where a.user_id = auth.uid())));
drop policy if exists rosto_fotos_ler_suporte on storage.objects;
create policy rosto_fotos_ler_suporte on storage.objects for select to authenticated
  using (bucket_id = 'seguranca' and split_part(name, '/', 2) = 'rosto' and exists (select 1 from public.kit_admins a where a.user_id = auth.uid()));
