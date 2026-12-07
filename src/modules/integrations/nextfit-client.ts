const BASE_URL = "https://integracao.nextfit.com.br";
const VERSION = "v1";

// A API rejeita Take > 30 com 400 ("Total de registros solicitados maior
// que o máximo permitido de 30") — confirmado testando contra a API real.
const PAGE_SIZE = 30;
// Trava de segurança contra paginação infinita (ex: resposta inconsistente).
const MAX_PAGES = 200;

export type NextfitAgendaParticipante = {
  id: number;
  codigoAgenda: number;
  codigoCliente: number | null;
  tipo: "Cliente" | "ContratoCliente" | "Oportunidade" | "ClienteServico";
  status: "Reservado" | "Presente" | "Falta" | "FaltaJustificada" | "Bloqueado" | "Suspenso" | "Cancelado" | "Desistente";
  origem: string;
  cliente: { nome: string } | null;
};

export type NextfitAgendaItem = {
  id: number;
  dataInicial: string;
  dataFinal: string;
  descricao: string | null;
  participantes: NextfitAgendaParticipante[] | null;
};

export type NextfitPessoa = {
  id: number;
  nome: string | null;
  email: string | null;
  cpf: string | null;
};

class NextfitApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "NextfitApiError";
  }
}

async function get<T>(apiKey: string, path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const response = await fetch(url, { headers: { "X-Api-Key": apiKey } });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new NextfitApiError(`NextFit respondeu ${response.status} em ${path}: ${body}`, response.status);
  }

  return response.json() as Promise<T>;
}

/** Busca todas as agendas no intervalo, paginando até `temProximaPagina` ser falso. */
export async function fetchAgenda(
  apiKey: string,
  range: { dataInicial: string; dataFinal: string },
): Promise<NextfitAgendaItem[]> {
  const items: NextfitAgendaItem[] = [];
  let skip = 0;

  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await get<{ items: NextfitAgendaItem[] | null; temProximaPagina: boolean }>(
      apiKey,
      `/api/${VERSION}/Agenda`,
      {
        DataInicial: range.dataInicial,
        DataFinal: range.dataFinal,
        Skip: String(skip),
        Take: String(PAGE_SIZE),
      },
    );

    items.push(...(result.items ?? []));
    if (!result.temProximaPagina) {
      break;
    }
    skip += PAGE_SIZE;
  }

  return items;
}

/**
 * Não existe busca por id de cliente na API pública do NextFit — só por
 * nome/e-mail/CPF. Buscamos por nome exato e, entre os resultados, achamos
 * o que tem o mesmo `id` do `codigoCliente` visto na agenda.
 */
export async function findClienteById(apiKey: string, nome: string, codigoCliente: number): Promise<NextfitPessoa | null> {
  const result = await get<{ items: NextfitPessoa[] | null; temProximaPagina: boolean }>(
    apiKey,
    `/api/${VERSION}/Pessoa/GetClientes`,
    { Nome: nome, Skip: "0", Take: String(PAGE_SIZE) },
  );

  return (result.items ?? []).find((pessoa) => pessoa.id === codigoCliente) ?? null;
}
