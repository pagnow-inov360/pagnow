-- Teste de recusa da maquininha no sinal (ação "acordar" da função cartao):
-- recusou = a própria maquininha cancelou o teste de conexão em poucos segundos (ela recusaria a próxima compra no cartão);
-- avisou  = este sinal mandou o aviso ao dono/gerente (no máximo 1 a cada 3 h por caixa).
-- Voltar atrás: alter table public.point_sinais drop column recusou, drop column avisou;
alter table public.point_sinais add column if not exists recusou boolean;
alter table public.point_sinais add column if not exists avisou boolean;
