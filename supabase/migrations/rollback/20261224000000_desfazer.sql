-- Volta o acesso da equipe do PagNow (kit_admins) à lista e às imagens do bloqueio facial.
drop policy if exists rosto_fotos_ler_suporte on storage.objects;
create policy rosto_fotos_ler_suporte on storage.objects for select to authenticated
  using (bucket_id = 'seguranca' and split_part(name, '/', 2) = 'rosto' and exists (select 1 from public.kit_admins a where a.user_id = auth.uid()));
drop policy if exists rosto_fotos_apagar on storage.objects;
create policy rosto_fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'seguranca' and split_part(name, '/', 2) = 'rosto' and (public.app_eh_membro(public.app_empresa_do_caminho(name), '{dono,gerente}') or exists (select 1 from public.kit_admins a where a.user_id = auth.uid())));
drop policy if exists rosto_bl_ler on public.rosto_bloqueados;
create policy rosto_bl_ler on public.rosto_bloqueados for select using (public.app_eh_membro(empresa_id, '{dono,gerente}') or exists (select 1 from kit_admins a where a.user_id = auth.uid()));
drop policy if exists rosto_lib_ler on public.rosto_liberacoes;
create policy rosto_lib_ler on public.rosto_liberacoes for select using (public.app_eh_membro(empresa_id, '{dono,gerente}') or exists (select 1 from kit_admins a where a.user_id = auth.uid()));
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
  return jsonb_build_object('ok', true, 'arquivos', to_jsonb(array_append(r.fotos, r.video_path)));
end $$;
