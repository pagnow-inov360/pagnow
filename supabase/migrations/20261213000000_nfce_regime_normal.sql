-- NFC-e para empresas do regime normal (Lucro Presumido ou Real, CRT 3) e de outros estados.
-- Só acrescenta colunas opcionais: as empresas do Simples (CRT 1) continuam exatamente como estão.
-- Desfazer: alter table public.grupos_fiscais drop column cst_icms, drop column p_icms, drop column p_red_bc, drop column p_fcp;
--           alter table public.fiscal_nfce drop constraint fiscal_nfce_regime_chk, drop column p_pis, drop column p_cofins;

-- ICMS do regime normal por grupo fiscal: CST (00, 20, 40, 41, 60), alíquota, redução da base (CST 20) e FCP
alter table public.grupos_fiscais
  add column if not exists cst_icms text,
  add column if not exists p_icms numeric(7,4),
  add column if not exists p_red_bc numeric(7,4),
  add column if not exists p_fcp numeric(7,4);
do $$ begin
  alter table public.grupos_fiscais add constraint grupos_fiscais_icms_normal_chk check (
    (cst_icms is null or cst_icms in ('00', '20', '40', '41', '60'))
    and (p_icms is null or (p_icms >= 0 and p_icms < 100))
    and (p_red_bc is null or (p_red_bc >= 0 and p_red_bc < 100))
    and (p_fcp is null or (p_fcp >= 0 and p_fcp < 100))
  );
exception when duplicate_object then null; end $$;

-- PIS/COFINS do regime normal (cumulativo 0,65/3 ou não cumulativo 1,65/7,6) e regime da empresa (1 Simples, 3 normal)
alter table public.fiscal_nfce
  add column if not exists p_pis numeric(6,4),
  add column if not exists p_cofins numeric(6,4);
do $$ begin
  alter table public.fiscal_nfce add constraint fiscal_nfce_regime_chk check (
    crt in (1, 3)
    and (p_pis is null or (p_pis >= 0 and p_pis < 100))
    and (p_cofins is null or (p_cofins >= 0 and p_cofins < 100))
    and not (crt = 3 and ibscbs_modo = 'simples')
  );
exception when duplicate_object then null; end $$;
