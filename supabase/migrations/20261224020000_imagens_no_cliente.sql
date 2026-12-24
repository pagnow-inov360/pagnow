-- Fotos e vídeos dos clientes PagNow não ficam no nosso servidor (decisão de Tom, 23/12/2026).
-- - empresas.imagens_servidor: só a Beep (loja própria) guarda no bucket "seguranca". Só a equipe PagNow muda.
-- - empresas.imagens_destino: onde o cliente guarda ('pasta', 'hd' ou 'drive'). Vazio = o vídeo fica só no tablet e vence.
-- - Pasta e HD: o Painel aberto no computador do cliente recebe o vídeo direto do tablet (WebRTC). O banco só passa o
--   recado da conexão (tabela imagens_ponte, apagada em minutos); a imagem nunca passa por aqui.
-- - videos_seguranca guarda só o registro (dia, loja, motivo e o nome do arquivo) para o Painel achar o vídeo.
-- Nada é apagado. Voltar atrás: rollback/20261224020000_imagens_no_cliente_desfazer.sql

alter table public.empresas add column if not exists imagens_servidor boolean not null default false;
alter table public.empresas add column if not exists imagens_destino text;
alter table public.empresas drop constraint if exists empresas_imagens_destino_check;
alter table public.empresas add constraint empresas_imagens_destino_check check (imagens_destino in ('pasta', 'hd', 'drive'));
update public.empresas set imagens_servidor = true where id = '2b4265fe-98e0-4725-9cbb-d612537f3e9d' and not imagens_servidor;

create or replace function public.empresas_protege_licenca()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.licenca is distinct from old.licenca or new.teste_ate is distinct from old.teste_ate or new.teste_modo is distinct from old.teste_modo) then
    raise exception 'A licença só é alterada pela equipe PagNow';
  end if;
  if current_user in ('authenticated', 'anon') and new.imagens_servidor is distinct from old.imagens_servidor then
    raise exception 'Só a equipe PagNow muda onde as imagens são guardadas no servidor';
  end if;
  return new;
end $$;

create or replace function public.imagens_no_servidor(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select e.imagens_servidor from empresas e where e.id = p_empresa), false)
$$;
revoke all on function public.imagens_no_servidor(uuid) from public, anon;
grant execute on function public.imagens_no_servidor(uuid) to authenticated, service_role;

-- o Painel também só envia imagem ao nosso servidor quando a empresa é a Beep
drop policy if exists seg_envia on storage.objects;
create policy seg_envia on storage.objects for insert to authenticated with check (
  bucket_id = 'seguranca' and app_eh_membro(app_empresa_do_caminho(name), '{dispositivo}'::papel_membro[])
  and imagens_no_servidor(app_empresa_do_caminho(name)));
drop policy if exists cam_videos_enviar on storage.objects;
create policy cam_videos_enviar on storage.objects for insert to authenticated with check (
  bucket_id = 'seguranca' and split_part(name, '/', 3) = 'cameras'
  and app_acessa_local(app_empresa_do_caminho(name), nullif(split_part(name, '/', 2), '')::uuid, '{dono,gerente}'::papel_membro[])
  and imagens_no_servidor(app_empresa_do_caminho(name)));
drop policy if exists rosto_fotos_enviar on storage.objects;
create policy rosto_fotos_enviar on storage.objects for insert to authenticated with check (
  bucket_id = 'seguranca' and split_part(name, '/', 2) = 'rosto'
  and app_eh_membro(app_empresa_do_caminho(name), '{dono,gerente}'::papel_membro[])
  and imagens_no_servidor(app_empresa_do_caminho(name)));

alter table public.videos_seguranca add column if not exists destino text not null default 'servidor';
alter table public.videos_seguranca drop constraint if exists videos_seguranca_destino_check;
alter table public.videos_seguranca add constraint videos_seguranca_destino_check check (destino in ('servidor', 'pasta', 'hd', 'drive'));
alter table public.videos_seguranca add column if not exists drive_id text;

-- vídeos que o tablet ainda tem para entregar
alter table public.dispositivos add column if not exists imagens_pend integer not null default 0;
grant select (imagens_pend) on public.dispositivos to authenticated;

alter table public.drive_backup add column if not exists imagens_pasta_id text;

-- recado da conexão direta tablet > computador do cliente (sem imagem)
create table if not exists public.imagens_ponte (
  id uuid primary key default gen_random_uuid(),
  dispositivo_id uuid not null references public.dispositivos(id) on delete cascade,
  oferta text not null check (length(oferta) < 20000),
  resposta text check (length(resposta) < 20000),
  criado_por uuid not null,
  criado_em timestamptz not null default now()
);
create index if not exists imagens_ponte_disp on public.imagens_ponte (dispositivo_id, criado_em desc);
alter table public.imagens_ponte enable row level security;  -- sem regra: só as funções abaixo e a função pdv
revoke all on public.imagens_ponte from public, anon, authenticated;

create or replace function public.imagens_ligar(p_disp uuid, p_oferta text)
returns uuid language plpgsql security definer set search_path = public as $$
declare d record; v_id uuid;
begin
  select x.id, x.empresa_id, x.local_id into d from dispositivos x join empresas e on e.id = x.empresa_id
   where x.id = p_disp and x.ativo and not e.imagens_servidor and e.imagens_destino in ('pasta', 'hd');
  if d.id is null or not app_eh_membro(d.empresa_id, '{dono,gerente}'::papel_membro[]) then raise exception 'caixa não encontrado'; end if;
  delete from imagens_ponte where dispositivo_id = p_disp or criado_em < now() - interval '10 minutes';
  insert into imagens_ponte (dispositivo_id, oferta, criado_por) values (p_disp, p_oferta, auth.uid()) returning id into v_id;
  begin
    perform realtime.send(jsonb_build_object('m', 3), 'imagens', 'pn-loja-' || d.local_id::text, false);
  exception when others then null;  -- sem o aviso, o tablet confere sozinho a cada minuto
  end;
  return v_id;
end $$;
revoke all on function public.imagens_ligar(uuid, text) from public, anon;
grant execute on function public.imagens_ligar(uuid, text) to authenticated;

create or replace function public.imagens_resposta(p_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select p.resposta from imagens_ponte p where p.id = p_id and p.criado_por = auth.uid()
$$;
revoke all on function public.imagens_resposta(uuid) from public, anon;
grant execute on function public.imagens_resposta(uuid) to authenticated;
