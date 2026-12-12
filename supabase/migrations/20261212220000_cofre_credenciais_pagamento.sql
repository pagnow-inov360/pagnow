-- Credenciais de pagamento (Access Token e assinatura do webhook do Mercado Pago, chave da Stone)
-- saem do texto puro e vão para o cofre criptografado do Supabase (Vault).
--
-- Como fica:
--  - A tabela de verdade passa a se chamar integracoes_pagamento_dados e guarda só o id da gaveta do cofre
--    (token_cofre / webhook_cofre). As colunas access_token / webhook_secret dela ficam sempre vazias:
--    qualquer gravação nelas (Painel ou SQL) é movida na hora para o cofre pelo gatilho integracao_para_cofre.
--  - "integracoes_pagamento" vira uma visão, só para o servidor (service_role), que abre o cofre.
--    Assim as funções antigas (cartao, financeiro) continuam lendo do mesmo jeito, sem parar pagamentos.
--  - Código novo lê pela rpc integracao_segredos (só service_role); quando todas as funções usarem a rpc,
--    a visão pode ser apagada.
--  - O backup por empresa (backup_exportar_tabela) já não exporta access_token/webhook_secret; ids do cofre não abrem nada.
-- Desfazer: supabase/migrations/rollback/20261212220000_cofre_credenciais_pagamento_desfazer.sql

alter table public.integracoes_pagamento rename to integracoes_pagamento_dados;
alter table public.integracoes_pagamento_dados
  add column if not exists token_cofre uuid,
  add column if not exists webhook_cofre uuid;
revoke all on public.integracoes_pagamento_dados from anon, authenticated;

-- lê a credencial aberta (só o servidor)
create or replace function public.integracao_segredos(p_empresa uuid, p_provedor text)
returns table(access_token text, webhook_secret text)
language sql stable security definer set search_path to '' as $$
  select coalesce(i.access_token, (select d.decrypted_secret from vault.decrypted_secrets d where d.id = i.token_cofre)),
         coalesce(i.webhook_secret, (select d.decrypted_secret from vault.decrypted_secrets d where d.id = i.webhook_cofre))
  from public.integracoes_pagamento_dados i
  where i.empresa_id = p_empresa and i.provedor = p_provedor;
$$;
revoke all on function public.integracao_segredos(uuid, text) from public, anon, authenticated;
grant execute on function public.integracao_segredos(uuid, text) to service_role;

-- depois de gravar: move o texto para o cofre e limpa a coluna
create or replace function public.integracao_para_cofre()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_tok uuid := new.token_cofre; v_wh uuid := new.webhook_cofre;
begin
  if new.access_token is null and new.webhook_secret is null then return null; end if;
  if new.access_token is not null then
    if v_tok is not null and exists (select 1 from vault.secrets where id = v_tok) then
      perform vault.update_secret(v_tok, new.access_token);
    else
      v_tok := vault.create_secret(new.access_token, 'pagto_' || new.provedor || '_token_' || new.empresa_id || '_' || gen_random_uuid(), 'Credencial de pagamento');
    end if;
  end if;
  if new.webhook_secret is not null then
    if v_wh is not null and exists (select 1 from vault.secrets where id = v_wh) then
      perform vault.update_secret(v_wh, new.webhook_secret);
    else
      v_wh := vault.create_secret(new.webhook_secret, 'pagto_' || new.provedor || '_webhook_' || new.empresa_id || '_' || gen_random_uuid(), 'Assinatura do webhook de pagamento');
    end if;
  end if;
  update public.integracoes_pagamento_dados
     set access_token = null, webhook_secret = null, token_cofre = v_tok, webhook_cofre = v_wh
   where empresa_id = new.empresa_id and provedor = new.provedor;
  return null;
end $$;
revoke all on function public.integracao_para_cofre() from public, anon, authenticated;

-- ao remover a credencial, apaga também as gavetas do cofre
create or replace function public.integracao_apagar_cofre()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  delete from vault.secrets where id in (old.token_cofre, old.webhook_cofre);
  return null;
end $$;
revoke all on function public.integracao_apagar_cofre() from public, anon, authenticated;

drop trigger if exists integracao_para_cofre on public.integracoes_pagamento_dados;
create trigger integracao_para_cofre after insert or update on public.integracoes_pagamento_dados
  for each row when (new.access_token is not null or new.webhook_secret is not null)
  execute function public.integracao_para_cofre();
drop trigger if exists integracao_apagar_cofre on public.integracoes_pagamento_dados;
create trigger integracao_apagar_cofre after delete on public.integracoes_pagamento_dados
  for each row execute function public.integracao_apagar_cofre();

-- visão de compatibilidade (só service_role)
create view public.integracoes_pagamento with (security_barrier) as
  select i.empresa_id, i.provedor,
         coalesce(i.access_token, (select d.decrypted_secret from vault.decrypted_secrets d where d.id = i.token_cofre)) as access_token,
         coalesce(i.webhook_secret, (select d.decrypted_secret from vault.decrypted_secrets d where d.id = i.webhook_cofre)) as webhook_secret,
         i.conta_nome, i.conta_id, i.atualizado_em, i.atualizado_por
    from public.integracoes_pagamento_dados i;
revoke all on public.integracoes_pagamento from public, anon, authenticated;
grant select, insert, update, delete on public.integracoes_pagamento to service_role;

-- gravar pela visão continua funcionando (insert/update/delete simples; upsert vai direto na tabela _dados)
create or replace function public.integracao_visao_gravar()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.integracoes_pagamento_dados where empresa_id = old.empresa_id and provedor = old.provedor;
    return old;
  elsif tg_op = 'INSERT' then
    insert into public.integracoes_pagamento_dados (empresa_id, provedor, access_token, webhook_secret, conta_nome, conta_id, atualizado_em, atualizado_por)
    values (new.empresa_id, new.provedor, new.access_token, new.webhook_secret, new.conta_nome, new.conta_id, coalesce(new.atualizado_em, now()), new.atualizado_por);
    return new;
  else
    update public.integracoes_pagamento_dados set
      access_token = case when new.access_token is distinct from old.access_token then new.access_token end,
      webhook_secret = case when new.webhook_secret is distinct from old.webhook_secret then new.webhook_secret end,
      token_cofre = case when new.access_token is null then null else token_cofre end,
      webhook_cofre = case when new.webhook_secret is null then null else webhook_cofre end,
      conta_nome = new.conta_nome, conta_id = new.conta_id, atualizado_em = new.atualizado_em, atualizado_por = new.atualizado_por
    where empresa_id = old.empresa_id and provedor = old.provedor;
    return new;
  end if;
end $$;
revoke all on function public.integracao_visao_gravar() from public, anon, authenticated;
create trigger integracao_visao_gravar instead of insert or update or delete on public.integracoes_pagamento
  for each row execute function public.integracao_visao_gravar();

-- a sincronização dos recebíveis passa a olhar o cofre
create or replace function public.recebiveis_chamar()
returns void language plpgsql security definer set search_path to 'public' as $$
declare e uuid;
begin
  for e in select empresa_id from integracoes_pagamento_dados where provedor = 'mercadopago' and (access_token is not null or token_cofre is not null) loop
    perform net.http_post(
      url := 'https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/financeiro',
      body := jsonb_build_object('acao', 'sincronizar_empresa', 'empresa', e),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-beep-interno', public.fiscal_chave_interna()),
      timeout_milliseconds := 150000);
  end loop;
end $$;
revoke all on function public.recebiveis_chamar() from public, anon, authenticated;
grant execute on function public.recebiveis_chamar() to service_role;

-- move o que já existe para o cofre (o gatilho faz o trabalho)
update public.integracoes_pagamento_dados set access_token = access_token where access_token is not null or webhook_secret is not null;
