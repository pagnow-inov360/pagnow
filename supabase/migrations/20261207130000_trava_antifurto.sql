-- Trava antifurto do tablet do caixa (pedido de Tom, 07/12/2026).
-- ADITIVO: uma coluna nova (dispositivos.trava), o motivo 'alarme' nos vídeos de segurança e a função caixa_trava.
--   dispositivos.trava = {"ligada": bool, "por": uid, "em": hora, "avisos": {"alarme": hora, ...}}
--   (sem a coluna ou sem "ligada", a trava fica LIGADA no tablet)
-- Os vídeos do alarme (vídeo + áudio, só durante o alarme, até 3 min) ficam 30 dias e só dono/gerente veem
-- (mesmas regras de acesso dos outros vídeos de segurança).
--
-- Para voltar atrás:
--   drop function if exists public.caixa_trava(uuid, boolean);
--   alter table public.dispositivos drop column if exists trava;
--   delete from public.videos_seguranca where motivo = 'alarme';  -- (apaga só os vídeos do alarme; antes, confirme com Tom)
--   alter table public.videos_seguranca drop constraint videos_seguranca_motivo_check;
--   alter table public.videos_seguranca add constraint videos_seguranca_motivo_check check (motivo = any (array['paga','cancelada','abandonada','recusada']));

alter table public.dispositivos add column if not exists trava jsonb;

alter table public.videos_seguranca drop constraint if exists videos_seguranca_motivo_check;
alter table public.videos_seguranca add constraint videos_seguranca_motivo_check
  check (motivo = any (array['paga','cancelada','abandonada','recusada','alarme']));

-- Painel › Caixas › Quiosque: liga/desliga a trava antifurto de um caixa (dono ou gerente da empresa).
create or replace function public.caixa_trava(p_dispositivo uuid, p_ligada boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d record;
begin
  select id, empresa_id, trava into d from dispositivos where id = p_dispositivo and ativo;
  if not found or not app_eh_membro(d.empresa_id, '{dono,gerente}') then raise exception 'Caixa não encontrado'; end if;
  update dispositivos set trava = coalesce(trava, '{}'::jsonb) || jsonb_build_object('ligada', coalesce(p_ligada, true), 'por', auth.uid(), 'em', now())
   where id = d.id;
  return jsonb_build_object('ligada', coalesce(p_ligada, true));
end $$;
revoke all on function public.caixa_trava(uuid, boolean) from public, anon;
grant execute on function public.caixa_trava(uuid, boolean) to authenticated;
