-- Salvar as chaves do Mercado Pago falhava: o servidor recusa UPDATE sem WHERE (proteção do Supabase nas chamadas pela API).
create or replace function public.assinatura_guardar(p_token text, p_segredo text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.assinatura_config;
begin
  select * into c from public.assinatura_config where id for update;
  if p_token is not null then
    if c.token_cofre is null then update public.assinatura_config set token_cofre = vault.create_secret(p_token, 'assinatura_mp_token', 'Mercado Pago da INOV 360') where id;
    else perform vault.update_secret(c.token_cofre, p_token); end if;
  end if;
  if p_segredo is not null then
    if c.webhook_cofre is null then update public.assinatura_config set webhook_cofre = vault.create_secret(p_segredo, 'assinatura_mp_webhook', 'Assinatura do aviso do Mercado Pago da INOV 360') where id;
    else perform vault.update_secret(c.webhook_cofre, p_segredo); end if;
  end if;
end $$;
