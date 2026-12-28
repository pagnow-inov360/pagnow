-- NFC-e de São Paulo: envio à SEFAZ-SP pelo banco.
-- A SEFAZ-SP pede o certificado da empresa no meio da conexão (renegociação do TLS 1.2, HTTP/1.1). O Deno das funções não
-- faz renegociação e a conexão cai; o cliente HTTP do banco (extensão http, libcurl) faz. Só SP usa este caminho.
-- Travas: só a chave de servidor chama; só aceita os endereços da NFC-e da SEFAZ-SP; o certificado vale só para a chamada e
-- é apagado da memória no fim, com ou sem erro. O certificado do servidor da SEFAZ continua sendo conferido.
-- Desfazer: rollback/20261228235900_nfce_envio_sp_desfazer.sql
create schema if not exists http_interno;
revoke all on schema http_interno from public, anon, authenticated;
create extension if not exists http with schema http_interno;

create or replace function public.nfce_enviar_sp(p_url text, p_tipo text, p_corpo text, p_cert text, p_chave text)
returns table (status integer, conteudo text)
language plpgsql security definer set search_path to 'http_interno', 'pg_temp' set statement_timeout to '25s' as $$
declare r http_interno.http_response; v_erro text;
begin
  if p_url !~ '^https://(homologacao\.)?nfce\.fazenda\.sp\.gov\.br/ws/[A-Za-z0-9]+\.asmx$' then
    raise exception 'endereço não permitido';
  end if;
  begin
    perform http_interno.http_reset_curlopt();
    perform http_interno.http_set_curlopt('CURLOPT_SSLCERT_BLOB', p_cert);
    perform http_interno.http_set_curlopt('CURLOPT_SSLKEY_BLOB', p_chave);
    perform http_interno.http_set_curlopt('CURLOPT_CONNECTTIMEOUT', '8');
    perform http_interno.http_set_curlopt('CURLOPT_TIMEOUT', '20');
    -- não deixa a conexão (já com o certificado de uma empresa) aberta para a próxima chamada
    perform http_interno.http_set_curlopt('CURLOPT_FORBID_REUSE', '1');
    r := http_interno.http(('POST', p_url, null, p_tipo, p_corpo)::http_interno.http_request);
  exception when others then
    v_erro := sqlerrm;
  end;
  perform http_interno.http_reset_curlopt();
  if v_erro is not null then raise exception 'SEFAZ-SP: %', left(v_erro, 200); end if;
  return query select r.status, r.content::text;
end $$;
revoke all on function public.nfce_enviar_sp(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.nfce_enviar_sp(text, text, text, text, text) to service_role;
