-- Suporte 24h (Caio e Téo) para quem está no teste grátis: o WhatsApp do cadastro já entra como contato do dono.
-- Sem isto o atendente não reconhece a pessoa até ela mesma cadastrar o número no Painel › Configurações › Suporte.
-- Voltar atrás: rollback/20261226223000_suporte_do_teste_desfazer.sql

create or replace function public.teste_contato_suporte() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_chave text := public.suporte_tel_chave(new.telefone);
begin
  if new.empresa_id is null or v_chave is null then return new; end if;
  insert into public.suporte_contatos (empresa_id, nome, telefone, tel_chave, papel)
  values (new.empresa_id, left(coalesce(nullif(trim(new.nome), ''), 'Dono'), 60), regexp_replace(new.telefone, '\D', '', 'g'), v_chave, 'dono')
  on conflict do nothing;
  return new;
exception when others then
  raise warning 'contato do suporte não criado: %', sqlerrm; -- o cadastro do teste nunca falha por causa do suporte
  return new;
end $$;
revoke all on function public.teste_contato_suporte() from public, anon, authenticated;

create or replace trigger teste_contato_suporte after insert on public.teste_cadastros
  for each row execute function public.teste_contato_suporte();

-- quem já está em teste
insert into public.suporte_contatos (empresa_id, nome, telefone, tel_chave, papel)
select t.empresa_id, left(coalesce(nullif(trim(t.nome), ''), 'Dono'), 60), regexp_replace(t.telefone, '\D', '', 'g'), public.suporte_tel_chave(t.telefone), 'dono'
from public.teste_cadastros t join public.empresas e on e.id = t.empresa_id
where e.licenca = 'teste' and public.suporte_tel_chave(t.telefone) is not null
on conflict do nothing;
