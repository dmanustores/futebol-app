-- Etapa 27: Permite registrar relatos manuais de erro (feedback_usuario) no Radar de Erros

alter table erros_sistema
  drop constraint if exists erros_sistema_origem_check;

alter table erros_sistema
  add constraint erros_sistema_origem_check check (
    origem in ('api_500', 'react_render', 'client_js', 'client_fetch', 'feedback_usuario')
  );
