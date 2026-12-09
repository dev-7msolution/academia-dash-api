import { AppError } from "../errors/AppError.js";

export function parseMonthRange(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new AppError("Parâmetro month deve estar no formato YYYY-MM", 400);
  }
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end };
}

// Boxes operam no horário de Brasília (fixo em UTC-3, sem horário de
// verão desde 2019) — "hoje" e os limites do dia precisam ser calculados
// nesse fuso, senão o dia viraria até 3h errado perto da meia-noite.
export function parseDayRange(date?: string) {
  const resolvedDate =
    date ??
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

  if (!/^\d{4}-\d{2}-\d{2}$/.test(resolvedDate)) {
    throw new AppError("Parâmetro date deve estar no formato YYYY-MM-DD", 400);
  }

  const start = new Date(`${resolvedDate}T00:00:00-03:00`);
  const end = new Date(`${resolvedDate}T23:59:59.999-03:00`);
  return { start, end, date: resolvedDate };
}
