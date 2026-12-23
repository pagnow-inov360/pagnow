-- Imagens e lista do bloqueio facial: só o dono e o gerente da empresa (pedido de Tom, 23/12/2026).
-- Antes, a equipe do PagNow (kit_admins) lia e apagava fotos e vídeos e liberava cadastros de qualquer empresa.
-- Desfazer: supabase/migrations/rollback/20261224000000_desfazer.sql

drop policy if exists rosto_fotos_ler_suporte on storage.objects;

drop policy if exists rosto_fotos_apagar on storage.objects;
create policy rosto_fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'seguranca' and split_part(name, '/', 2) = 'rosto' and public.app_eh_membro(public.app_empresa_do_caminho(name), '{dono,gerente}'));

drop policy if exists rosto_bl_ler on public.rosto_bloqueados;
create policy rosto_bl_ler on public.rosto_bloqueados for select using (public.app_eh_membro(empresa_id, '{dono,gerente}'));

drop policy if exists rosto_lib_ler on public.rosto_liberacoes;
create policy rosto_lib_ler on public.rosto_liberacoes for select using (public.app_eh_membro(empresa_id, '{dono,gerente}'));

create or replace function public.rosto_liberar(p_id uuid, p_motivo text, p_obs text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r rosto_bloqueados;
begin
  select * into r from rosto_bloqueados where id = p_id;
  if r.id is null or not app_eh_membro(r.empresa_id, '{dono,gerente}') then
    raise exception 'Só o dono ou o gerente da loja liberam';
  end if;
  if p_motivo not in ('regularizado','erro_cadastro') then raise exception 'Motivo inválido'; end if;
  insert into rosto_liberacoes (empresa_id, nome, motivo, valor_devido, obs, liberado_por)
    values (r.empresa_id, r.nome, p_motivo, r.valor_devido, nullif(left(trim(coalesce(p_obs, '')), 300), ''), auth.uid());
  delete from rosto_bloqueados where id = p_id;
  return jsonb_build_object('ok', true, 'arquivos', to_jsonb(array_append(r.fotos, r.video_path)));
end $$;
