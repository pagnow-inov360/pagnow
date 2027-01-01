-- Desfaz 20270101130000_assinatura_sozinha.sql. Publicar antes a versão anterior da função "assinar".
create or replace function public.assinaturas_rotina() returns jsonb
language plpgsql security definer set search_path = public as $$
declare a assinaturas; v_velha date; v_hoje date := assinatura_hoje(); n_sus int := 0; n_enc int := 0;
begin
  update assinaturas set status = 'abandonada' where status = 'aguardando' and criado_em < now() - interval '7 days';
  for a in select * from assinaturas where status in ('ativa', 'suspensa') loop
    perform assinatura_gerar(a.id);
    select min(vencimento) into v_velha from assinatura_faturas where assinatura_id = a.id and status = 'aberta';
    if v_velha <= v_hoje - 30 or v_hoje >= (a.ultima_competencia + interval '1 month')::date then
      update assinaturas set status = 'encerrada', encerrada_em = now() where id = a.id;
      if a.empresa_id is not null then perform licenca_suspender(a.empresa_id); end if;
      n_enc := n_enc + 1;
    elsif a.status = 'ativa' and v_velha < v_hoje - 5 and a.avisado_em <= now() - interval '2 days' then
      update assinaturas set status = 'suspensa', suspensa_em = now() where id = a.id;
      if a.empresa_id is not null then perform licenca_suspender(a.empresa_id); end if;
      n_sus := n_sus + 1;
    end if;
  end loop;
  return jsonb_build_object('suspensas', n_sus, 'encerradas', n_enc);
end $$;
drop function if exists public.assinatura_cancelar_em(uuid, date);
drop table if exists public.assinatura_avisos;
-- mensalidade cancelada não existe na versão antiga: se houver alguma, o passo abaixo avisa e para, sem apagar nada
alter table public.assinatura_faturas drop constraint if exists assinatura_faturas_status_check;
alter table public.assinatura_faturas add constraint assinatura_faturas_status_check check (status in ('aberta', 'paga', 'estornada'));
revoke all on function public.assinaturas_rotina() from public, anon, authenticated;
grant execute on function public.assinaturas_rotina() to service_role;
