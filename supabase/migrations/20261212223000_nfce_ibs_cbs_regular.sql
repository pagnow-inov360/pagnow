-- NFC-e: terceiro modo do IBS/CBS, Simples Nacional com opção pelo regime regular (tpRegimeIBSCBS = 1).
-- Só acrescenta colunas e amplia a lista de modos; nada muda nas notas enquanto ibscbs_modo = 'desligado'.
alter table public.fiscal_nfce
  add column if not exists ibscbs_reg_p_ibs_uf numeric(7,4),   -- alíquota do IBS estadual (pIBSUF), em %
  add column if not exists ibscbs_reg_p_ibs_mun numeric(7,4),  -- alíquota do IBS municipal (pIBSMun), em %
  add column if not exists ibscbs_reg_p_cbs numeric(7,4);      -- alíquota da CBS (pCBS), em %

alter table public.fiscal_nfce drop constraint if exists fiscal_nfce_ibscbs_modo_chk;
alter table public.fiscal_nfce add constraint fiscal_nfce_ibscbs_modo_chk check (ibscbs_modo in ('desligado', 'simples', 'regular'));
do $$ begin
  alter table public.fiscal_nfce add constraint fiscal_nfce_ibscbs_reg_chk check (
    (ibscbs_reg_p_ibs_uf is null or (ibscbs_reg_p_ibs_uf >= 0 and ibscbs_reg_p_ibs_uf < 100))
    and (ibscbs_reg_p_ibs_mun is null or (ibscbs_reg_p_ibs_mun >= 0 and ibscbs_reg_p_ibs_mun < 100))
    and (ibscbs_reg_p_cbs is null or (ibscbs_reg_p_cbs >= 0 and ibscbs_reg_p_cbs < 100)));
exception when duplicate_object then null; end $$;
