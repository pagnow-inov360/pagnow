-- Caixa: ler o código de barras pela câmera frontal do tablet (opção por loja, Painel › Configurações › Caixa).
-- Desligado por padrão: o leitor USB/Bluetooth continua funcionando com ou sem esta opção.
-- Para voltar atrás: update locais set caixa_camera_leitor=false;  (ou: alter table locais drop column caixa_camera_leitor;)
alter table public.locais add column if not exists caixa_camera_leitor boolean not null default false;
