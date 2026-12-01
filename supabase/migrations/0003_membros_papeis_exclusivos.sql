-- Garante que um membro ADM não acumule o papel de Fiscal

update membros
set papel_fiscal = false
where papel_adm = true and papel_fiscal = true;

alter table membros
  drop constraint if exists membros_adm_nao_fiscal_check;

alter table membros
  add constraint membros_adm_nao_fiscal_check
  check (not (papel_adm and papel_fiscal));
