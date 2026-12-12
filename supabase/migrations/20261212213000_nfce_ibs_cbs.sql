-- NFC-e: IBS e CBS da reforma tributária (LC 214/2025) para empresa do Simples Nacional sem regime regular (NT 2026.005).
-- Só acrescenta colunas; nada muda nas notas enquanto ibscbs_modo = 'desligado' (o padrão).
-- Para voltar atrás: update public.fiscal_nfce set ibscbs_modo = 'desligado';  (as colunas podem ficar)

alter table public.fiscal_nfce
  add column if not exists ibscbs_modo text not null default 'desligado',
  add column if not exists ibscbs_inicio date,                 -- a partir de quando a nota leva os grupos (data de Brasília)
  add column if not exists ibscbs_p_ibs numeric(7,4),          -- alíquota efetiva do IBS no Simples, em % (pIBSSN)
  add column if not exists ibscbs_p_cbs numeric(7,4),          -- alíquota efetiva da CBS no Simples, em % (pCBSSN)
  add column if not exists ibscbs_mes text,                    -- mês (AAAA-MM) a que as alíquotas se referem, informado pelo contador
  add column if not exists ibscbs_cativ text not null default '01'; -- código de atividade do Simples (01 = revenda de mercadorias, Anexo I)

do $$ begin
  alter table public.fiscal_nfce add constraint fiscal_nfce_ibscbs_modo_chk check (ibscbs_modo in ('desligado', 'simples'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.fiscal_nfce add constraint fiscal_nfce_ibscbs_cativ_chk check (ibscbs_cativ in ('01', '02', '03', '04', '90'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.fiscal_nfce add constraint fiscal_nfce_ibscbs_aliq_chk check (
    (ibscbs_p_ibs is null or (ibscbs_p_ibs >= 0 and ibscbs_p_ibs < 100)) and (ibscbs_p_cbs is null or (ibscbs_p_cbs >= 0 and ibscbs_p_cbs < 100)));
exception when duplicate_object then null; end $$;

-- por grupo fiscal: CST e classificação tributária do IBS/CBS (vazio = 000 / 000001, tributação integral)
alter table public.grupos_fiscais
  add column if not exists cst_ibscbs text,
  add column if not exists cclasstrib text;
do $$ begin
  alter table public.grupos_fiscais add constraint grupos_fiscais_ibscbs_chk check (
    (cst_ibscbs is null or cst_ibscbs ~ '^\d{3}$') and (cclasstrib is null or cclasstrib ~ '^\d{6}$'));
exception when duplicate_object then null; end $$;
