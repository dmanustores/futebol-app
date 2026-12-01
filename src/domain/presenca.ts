import {
  criarDataNoFuso,
  obterPartesNoFuso,
  somarDiasCivis,
} from "./tempo.ts";

/**
 * PRD 8 e 20:
 * ADM ou fiscal marca presença/falta até quarta-feira às 23:59 (no fuso do grupo)
 * após o jogo.
 */
export function calcularPrazoPresenca(
  dataHoraJogo: Date,
  fuso = "America/Sao_Paulo",
): Date {
  const p = obterPartesNoFuso(dataHoraJogo, fuso);
  // Próxima quarta-feira (diaSemana === 3) >= dia do jogo (se o jogo for na própria quarta, usa quarta às 23:59)
  const diasAteQuarta = (3 - p.diaSemana + 7) % 7;
  const civilQuarta = somarDiasCivis(p.ano, p.mes, p.dia, diasAteQuarta);
  // 23:59:59.999 no fuso do grupo
  const base = criarDataNoFuso(
    civilQuarta.ano,
    civilQuarta.mes,
    civilQuarta.dia,
    23,
    59,
    fuso,
  );
  return new Date(base.getTime() + 59_999);
}

export function dentroPrazoPresenca(
  dataHoraJogo: Date,
  agora: Date,
  fuso = "America/Sao_Paulo",
): boolean {
  const prazo = calcularPrazoPresenca(dataHoraJogo, fuso);
  return agora.getTime() <= prazo.getTime();
}

/**
 * PRD 8:
 * - Falta de quem marcou pagamento no local (dinheiro ou cartão) gera advertência automática.
 * - Falta de quem pagou por Pix NÃO gera advertência automática.
 */
export function faltaGeraAdvertenciaAutomatica(
  statusPagamento: string,
): boolean {
  return statusPagamento === "local";
}
