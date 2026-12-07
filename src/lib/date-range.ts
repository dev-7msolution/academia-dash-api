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
