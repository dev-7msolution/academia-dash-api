import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import { env } from "../../env.js";
import { createClassBlock, createWod } from "../classes/class.service.js";
import type { ClassBlockKindParam } from "../classes/class.schema.js";
import { wodDraftSchema, type WodDraft } from "./wod-import.schema.js";

const SYSTEM_PROMPT = `Você transforma a anotação solta de um treino de CrossFit (em português, estilo "quadro de aula" de box) em dados estruturados.

Contexto dos blocos:
- "Warm Up" / aquecimento -> campo "warmup".
- "Skill" / técnica -> campo "skill".
- Um bloco alternativo pra quem já domina o Skill (geralmente introduzido como "Quem já faz [a skill]") -> campo "advanced".
- Um título ou tema que aparece antes do "Warm Up" (ex: "Mobilidade Torácica") é o "title" do bloco "warmup", não um WOD separado.
- Informação de rounds de um bloco (ex: "2x" antes da lista) vai em "notes" daquele bloco, não em cada movimento.
- "WOD" é o treino principal -> campo "wodParts" (pode ter mais de uma parte, ex: várias partes separadas por título/traço).

Convenções de notação comuns:
- "AMRAP 16'" = AMRAP com 16 minutos (timeCapSeconds = 960). Apóstrofo ou "min" = minutos.
- "EMOM x16" = EMOM, 16 rounds totais.
- Abreviações comuns: KB = Kettlebell, BMU/B.M.U. = Bar Muscle Up, C2B = Chest to Bar, RX = padrão/sem escala, DU = Double Under.
- Números antes do nome do movimento são repetições (reps), não ordem.
- Durações de tempo (ex: "30 segundos", "30\"", "30”") NÃO são reps — coloque em "note" do movimento (ex: note: "30 segundos").
- Cargas, alturas ou variações entre parênteses ou após ";" (ex: "24/16", "95/65 lb", "Legless") são "note", não reps.
- Marcadores de ordem/sequência no texto (ex: "1°", "2°", "a)", "-") NÃO vão em "note" — a ordem dos movimentos no array já é a ordem. Só coloque em "note" informação que não seja repetição nem ordem.
- O título de um bloco (ex: "warmup.title") não deve ser repetido em "wodTitle" — "wodTitle" é só quando o WOD principal tem um nome próprio e distinto (ex: "Fran", "Murph"). Se não houver, deixe "wodTitle" vazio.

Variações por categoria (Rx/Scaled/Iniciante, ou similar) normalmente aparecem no fim, descrevendo ajustes por nível. Não existe campo estruturado pra isso — preserve o conteúdo de forma legível em "wodNotes", sem inventar informação que não esteja no texto original.

Responda só com os dados estruturados pedidos. Não invente movimentos, números ou blocos que não estejam no texto.`;

export async function parseWodText(text: string): Promise<WodDraft> {
  if (!env.ANTHROPIC_API_KEY) {
    throw new AppError("Integração com IA não configurada (ANTHROPIC_API_KEY ausente)", 500);
  }

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

  const response = await client.messages.parse({
    model: "claude-opus-5",
    max_tokens: 4096,
    // Extração estruturada com schema fixo, não raciocínio aberto — efeito
    // baixo mantém a qualidade e evita o "thinking" ligado por padrão no
    // Opus 5, que infla bastante o custo de saída pra essa tarefa.
    output_config: { effort: "low", format: zodOutputFormat(wodDraftSchema) },
    // System prompt é estático entre chamadas — cacheia pra sair barato
    // quando o coach importa vários WODs seguidos (planejamento semanal).
    system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: text }],
  });

  if (!response.parsed_output) {
    throw new AppError("Não consegui interpretar esse texto como um WOD", 422);
  }

  console.log("[wod-import] usage:", JSON.stringify(response.usage));

  return response.parsed_output;
}

async function resolveMovementIds(
  boxId: string,
  movementNames: string[],
  cache: Map<string, string>,
): Promise<void> {
  for (const rawName of movementNames) {
    const name = rawName.trim();
    const key = name.toLowerCase();
    if (cache.has(key)) continue;

    const existing = await prisma.movement.findFirst({
      where: { OR: [{ boxId: null }, { boxId }], name: { equals: name, mode: "insensitive" } },
    });
    if (existing) {
      cache.set(key, existing.id);
      continue;
    }

    try {
      const created = await prisma.movement.create({ data: { name, category: "OTHER", boxId } });
      cache.set(key, created.id);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const recovered = await prisma.movement.findFirst({ where: { boxId, name } });
        if (recovered) {
          cache.set(key, recovered.id);
          continue;
        }
      }
      throw error;
    }
  }
}

// A saída estruturada da LLM às vezes devolve "" em vez de omitir um
// campo opcional — normaliza pra undefined antes de gravar no banco.
function orUndefined(value: string | undefined): string | undefined {
  return value && value.trim() ? value.trim() : undefined;
}

function toMovementInputs(movements: WodDraft["wodParts"][number]["movements"], cache: Map<string, string>) {
  return movements.map((movement, index) => ({
    movementId: cache.get(movement.name.trim().toLowerCase())!,
    order: index + 1,
    reps: movement.reps,
    note: orUndefined(movement.note),
  }));
}

function collectMovementNames(draft: WodDraft): string[] {
  return [
    ...(draft.warmup?.movements ?? []),
    ...(draft.skill?.movements ?? []),
    ...(draft.advanced?.movements ?? []),
    ...draft.wodParts.flatMap((part) => part.movements),
  ].map((movement) => movement.name);
}

async function createBlocksAndWodForClass(
  classOccurrenceId: string,
  draft: WodDraft,
  movementCache: Map<string, string>,
) {
  const blocks: Partial<Record<ClassBlockKindParam, Awaited<ReturnType<typeof createClassBlock>>>> = {};

  for (const kind of ["warmup", "skill", "advanced"] as const) {
    const block = draft[kind];
    if (!block) continue;
    blocks[kind] = await createClassBlock(classOccurrenceId, kind, {
      title: orUndefined(block.title),
      notes: orUndefined(block.notes),
      movements: toMovementInputs(block.movements, movementCache),
    });
  }

  const wod = await createWod(classOccurrenceId, {
    title: orUndefined(draft.wodTitle),
    notes: orUndefined(draft.wodNotes),
    parts: draft.wodParts.map((part, index) => ({
      order: index + 1,
      scoreType: part.scoreType,
      scheme: part.scheme,
      timeCapSeconds: part.timeCapSeconds,
      movements: toMovementInputs(part.movements, movementCache),
    })),
  });

  return { ...blocks, wod };
}

export type ApplyWodDraftResult =
  | ({ classOccurrenceId: string; status: "created" } & Awaited<ReturnType<typeof createBlocksAndWodForClass>>)
  | { classOccurrenceId: string; status: "not_found" }
  | { classOccurrenceId: string; status: "skipped"; reason: string };

/**
 * Aplica o mesmo draft a várias aulas de uma vez (ex: todas as turmas de
 * um dia que seguem o mesmo programa). Resolve o catálogo de movimentos
 * uma única vez e reaproveita entre todas — não aborta o lote inteiro se
 * uma aula específica já tiver WOD/bloco (fica "skipped" com o motivo) ou
 * não pertencer ao box (fica "not_found").
 */
export async function applyWodDraftToClasses(
  boxId: string,
  classOccurrenceIds: string[],
  draft: WodDraft,
): Promise<ApplyWodDraftResult[]> {
  const classes = await prisma.classOccurrence.findMany({
    where: { id: { in: classOccurrenceIds }, boxId },
    select: { id: true },
  });
  const foundIds = new Set(classes.map((c) => c.id));

  const movementCache = new Map<string, string>();
  await resolveMovementIds(boxId, collectMovementNames(draft), movementCache);

  const results: ApplyWodDraftResult[] = [];
  for (const classOccurrenceId of classOccurrenceIds) {
    if (!foundIds.has(classOccurrenceId)) {
      results.push({ classOccurrenceId, status: "not_found" });
      continue;
    }

    try {
      const created = await createBlocksAndWodForClass(classOccurrenceId, draft, movementCache);
      results.push({ classOccurrenceId, status: "created", ...created });
    } catch (error) {
      if (error instanceof AppError) {
        results.push({ classOccurrenceId, status: "skipped", reason: error.message });
        continue;
      }
      throw error;
    }
  }

  return results;
}
