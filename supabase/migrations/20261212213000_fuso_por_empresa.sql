-- Fuso horário por empresa (e, se precisar, por loja), para vender fora do Ceará.
-- Antes: tudo fixo em America/Fortaleza. Agora cada empresa tem o seu (padrão Fortaleza, então nada muda
-- para quem já usa) e uma loja pode ter um fuso próprio (ex.: rede com loja em Manaus).
-- Também: ia_gasto_mes passa a conferir se quem pergunta é da empresa (antes qualquer login via o gasto de outra).
--
-- Como desfazer:
--   alter table locais drop column fuso; alter table empresas drop column fuso; drop function fuso_de(uuid, uuid);
--   e recriar ia_gasto_mes, mais_vendidos_loja e inteligencia_base_abastecedor com 'America/Fortaleza'
--   (versões anteriores em 20261201190000_ia_externa.sql e nas migrações de origem de cada função).

-- fusos oficiais do Brasil (IANA)
alter table empresas add column if not exists fuso text not null default 'America/Fortaleza';
alter table locais add column if not exists fuso text;
do $$ begin
  alter table empresas add constraint empresas_fuso_br check (fuso in ('America/Noronha','America/Belem','America/Fortaleza','America/Recife','America/Araguaina','America/Maceio','America/Bahia','America/Sao_Paulo','America/Campo_Grande','America/Cuiaba','America/Santarem','America/Porto_Velho','America/Boa_Vista','America/Manaus','America/Eirunepe','America/Rio_Branco'));
  alter table locais add constraint locais_fuso_br check (fuso is null or fuso in ('America/Noronha','America/Belem','America/Fortaleza','America/Recife','America/Araguaina','America/Maceio','America/Bahia','America/Sao_Paulo','America/Campo_Grande','America/Cuiaba','America/Santarem','America/Porto_Velho','America/Boa_Vista','America/Manaus','America/Eirunepe','America/Rio_Branco'));
exception when duplicate_object then null; end $$;
comment on column empresas.fuso is 'Fuso horário da empresa (IANA). Define o "dia" de vendas, relatórios e limites mensais.';
comment on column locais.fuso is 'Fuso próprio da loja, quando diferente do da empresa. Vazio = usa o da empresa.';

-- fuso de uma loja (ou da empresa, quando não há loja ou a loja não tem fuso próprio)
create or replace function public.fuso_de(p_empresa uuid, p_local uuid default null)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select l.fuso from locais l where l.id = p_local and l.empresa_id = p_empresa),
    (select e.fuso from empresas e where e.id = p_empresa),
    'America/Fortaleza')
$$;
revoke all on function public.fuso_de(uuid, uuid) from public, anon;
grant execute on function public.fuso_de(uuid, uuid) to authenticated, service_role;

-- gasto de IA no mês: no fuso da empresa e só para quem é da empresa (ou para as funções do servidor)
create or replace function public.ia_gasto_mes(p_empresa uuid)
returns integer language plpgsql stable security definer set search_path = public as $$
declare tz text := fuso_de(p_empresa);
begin
  -- login do Painel/app (anon ou authenticated) precisa ser da empresa; funções do servidor (service_role) e o banco passam
  if coalesce(auth.jwt() ->> 'role', '') in ('anon', 'authenticated') and not app_eh_membro(p_empresa) then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  return (select coalesce(sum(custo_centavos), 0)::int from ia_uso
          where empresa_id = p_empresa
            and criado_em >= (date_trunc('month', now() at time zone tz) at time zone tz));
end $$;
revoke all on function public.ia_gasto_mes(uuid) from public, anon;
grant execute on function public.ia_gasto_mes(uuid) to authenticated, service_role;

-- mais vendidos e lista do abastecedor: troca o fuso fixo pelo da loja/empresa (resto da função igual)
do $$
declare d text;
begin
  d := pg_get_functiondef('public.mais_vendidos_loja(uuid,uuid,integer,integer)'::regprocedure);
  if position('America/Fortaleza' in d) > 0 then
    execute replace(d, '''America/Fortaleza''', 'fuso_de(p_empresa, p_local)');
  end if;
  d := pg_get_functiondef('public.inteligencia_base_abastecedor(uuid)'::regprocedure);
  if position('America/Fortaleza' in d) > 0 then
    d := replace(d, 'p_tz text := ''America/Fortaleza''; hoje date := (now() at time zone ''America/Fortaleza'')::date;',
                    'p_tz text := fuso_de(p_empresa); hoje date := (now() at time zone fuso_de(p_empresa))::date;');
    if position('America/Fortaleza' in d) > 0 then raise exception 'inteligencia_base_abastecedor: trecho não encontrado'; end if;
    execute d;
  end if;
end $$;
