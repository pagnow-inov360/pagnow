-- Desfaz o cofre das credenciais de pagamento: devolve o texto à tabela e volta o nome antigo.
-- Depois de rodar, as funções antigas e as novas continuam funcionando (a rpc integracao_segredos é apagada,
-- e o código novo cai na leitura direta da tabela).
drop view if exists public.integracoes_pagamento;
drop trigger if exists integracao_para_cofre on public.integracoes_pagamento_dados;
drop trigger if exists integracao_apagar_cofre on public.integracoes_pagamento_dados;
update public.integracoes_pagamento_dados i set
  access_token = coalesce(i.access_token, (select d.decrypted_secret from vault.decrypted_secrets d where d.id = i.token_cofre)),
  webhook_secret = coalesce(i.webhook_secret, (select d.decrypted_secret from vault.decrypted_secrets d where d.id = i.webhook_cofre));
alter table public.integracoes_pagamento_dados rename to integracoes_pagamento;
drop function if exists public.integracao_segredos(uuid, text);
-- (recebiveis_chamar: voltar a versão de 20261206110000_recebiveis.sql)
-- (as gavetas do cofre ficam; podem ser apagadas depois com: delete from vault.secrets where name like 'pagto_%')
