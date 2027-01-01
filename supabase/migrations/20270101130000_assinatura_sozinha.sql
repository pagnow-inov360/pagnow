-- Assinatura que se cuida sozinha: avisos por e-mail, cancelamento registrado pela equipe e encerramento sem cobrança indevida.
-- Nenhuma assinatura existia quando isto foi escrito (01/01/2027). Publicar a função "assinar" junto.
-- Para voltar: rollback/20270101130000_assinatura_sozinha_desfazer.sql

-- mensalidade que deixou de existir porque o contrato acabou antes do vencimento dela
alter table public.assinatura_faturas drop constraint if exists assinatura_faturas_status_check;
alter table public.assinatura_faturas add constraint assinatura_faturas_status_check check (status in ('aberta', 'paga', 'estornada', 'cancelada'));

-- cada carta sai uma vez só
create table if not exists public.assinatura_avisos (
  assinatura_id uuid not null references public.assinaturas(id) on delete cascade,
  chave text not null,
  em timestamptz not null default now(),
  primary key (assinatura_id, chave)
);
alter table public.assinatura_avisos enable row level security;
revoke all on public.assinatura_avisos from public, anon, authenticated;
grant all on public.assinatura_avisos to service_role;

-- cancelamento que chegou por WhatsApp ou e-mail: vale a data em que o aviso foi enviado (cláusula 4.4)
create or replace function public.assinatura_cancelar_em(p_assinatura uuid, p_aviso date) returns date
language plpgsql security definer set search_path = public as $$
declare a assinaturas; v_hoje date := assinatura_hoje(); v date;
begin
  select * into a from assinaturas where id = p_assinatura for update;
  if a.id is null or a.status not in ('ativa', 'suspensa') then raise exception 'assinatura não está ativa'; end if;
  if a.cancelado_em is not null then return a.ultima_competencia; end if;
  if p_aviso is null or p_aviso > v_hoje or p_aviso < (a.ativada_em at time zone 'America/Sao_Paulo')::date then raise exception 'data do aviso inválida'; end if;
  v := (date_trunc('month', p_aviso) + interval '1 month')::date;
  update assinaturas set cancelado_em = (p_aviso + time '12:00') at time zone 'America/Sao_Paulo', ultima_competencia = v where id = a.id;
  update assinatura_faturas set status = 'cancelada', pix_qr = null, pix_img = null where assinatura_id = a.id and status = 'aberta' and competencia > v;
  if exists (select 1 from assinatura_faturas where assinatura_id = a.id and status = 'paga' and competencia > v) then
    update assinaturas set erro = 'Cancelou antes e pagou mensalidade a mais: devolver no Mercado Pago' where id = a.id;
  end if;
  perform assinatura_gerar(a.id);
  return v;
end $$;

-- rotina diária: a mesma de antes, mais duas regras
-- 1) pedido não pago que virou o mês vence (o valor proporcional do contrato era do mês passado)
-- 2) ao encerrar, a mensalidade que ainda nem venceu deixa de existir (cláusula 3.7: só as vencidas continuam devidas)
create or replace function public.assinaturas_rotina() returns jsonb
language plpgsql security definer set search_path = public as $$
declare a assinaturas; v_velha date; v_hoje date := assinatura_hoje(); n_sus int := 0; n_enc int := 0;
begin
  update assinaturas x set status = 'abandonada' where x.status = 'aguardando' and (x.criado_em < now() - interval '7 days'
    or exists (select 1 from assinatura_faturas f where f.assinatura_id = x.id and f.status = 'aberta' and f.competencia < date_trunc('month', v_hoje)::date));
  for a in select * from assinaturas where status in ('ativa', 'suspensa') loop
    perform assinatura_gerar(a.id);
    select min(vencimento) into v_velha from assinatura_faturas where assinatura_id = a.id and status = 'aberta';
    if v_velha <= v_hoje - 30 or v_hoje >= (a.ultima_competencia + interval '1 month')::date then
      update assinaturas set status = 'encerrada', encerrada_em = now() where id = a.id;
      update assinatura_faturas set status = 'cancelada', pix_qr = null, pix_img = null where assinatura_id = a.id and status = 'aberta' and vencimento >= v_hoje;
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

revoke all on function public.assinatura_cancelar_em(uuid, date), public.assinaturas_rotina() from public, anon, authenticated;
grant execute on function public.assinatura_cancelar_em(uuid, date), public.assinaturas_rotina() to service_role;
