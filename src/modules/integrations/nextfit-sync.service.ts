import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { fetchAgenda, findClienteById, type NextfitAgendaItem, type NextfitAgendaParticipante } from "./nextfit-client.js";
import { getDecryptedApiKey } from "./nextfit.service.js";
import { applyPendingPlansToClass } from "../wod-plans/wod-plan.service.js";

export type SyncResult = {
  skipped: boolean;
  reason?: string;
  agendaItemsSeen?: number;
  classesCreated?: number;
  studentsCreated?: number;
  checkinsCreated?: number;
  checkinsAlreadyExisted?: number;
  participantsUnresolved?: number;
};

// O NextFit opera no horário de Brasília e espera datas locais sem
// timezone (ex: "2026-12-05T00:00:00"). Calcular "hoje" em UTC erraria o
// dia inteiro por até 3h todo fim de noite (23h BRT já é o dia seguinte
// em UTC) — por isso usamos America/Sao_Paulo explicitamente.
function todayRangeBrazil() {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  return { dataInicial: `${today}T00:00:00`, dataFinal: `${today}T23:59:59` };
}

const FUTURE_SYNC_DAYS_AHEAD = 7;

// Mesma lógica de "hoje em Brasília" de `todayRangeBrazil`, mas cobrindo os
// próximos `FUTURE_SYNC_DAYS_AHEAD` dias — usado só pra pré-criar o
// calendário (sem check-ins, que não existem pra aulas futuras).
function futureRangeBrazil() {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const future = new Date();
  future.setDate(future.getDate() + FUTURE_SYNC_DAYS_AHEAD);
  const futureDay = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(future);

  return { dataInicial: `${today}T00:00:00`, dataFinal: `${futureDay}T23:59:59` };
}

// Brasil aboliu o horário de verão em 2019 — America/Sao_Paulo é sempre
// UTC-03:00, sem exceção. Por isso dá pra fixar o offset aqui em vez de
// calcular via Intl.
const BRAZIL_UTC_OFFSET = "-03:00";

/** Converte uma data/hora naive do NextFit (horário de Brasília, sem
 * timezone) para o instante UTC correto. Sem isso, `new Date(...)` assume
 * o timezone do host rodando o processo — em um host UTC isso faz toda
 * aula entrar 3h adiantada. */
function parseNextfitDateTime(naiveDateTime: string): Date {
  return new Date(`${naiveDateTime}${BRAZIL_UTC_OFFSET}`);
}

/** Caminho inverso: formata um instante (Date/epoch) como a string naive
 * em horário de Brasília que o NextFit espera em seus parâmetros de
 * consulta (`dataInicial`/`dataFinal`). */
function formatAsNextfitDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`;
}

async function findOrCreateClassOccurrence(boxId: string, agenda: NextfitAgendaItem) {
  const existing = await prisma.classOccurrence.findUnique({
    where: { boxId_nextfitAgendaId: { boxId, nextfitAgendaId: agenda.id } },
  });
  if (existing) {
    // Backfill oportunista de title, e reconciliação de scheduledAt — essa
    // aula pode ter sido pré-criada pelo sync de calendário futuro e
    // remarcada no NextFit antes do dia chegar.
    const expectedScheduledAt = parseNextfitDateTime(agenda.dataInicial);
    const data: Prisma.ClassOccurrenceUpdateInput = {};
    if (existing.title == null && agenda.descricao) {
      data.title = agenda.descricao;
    }
    if (existing.scheduledAt.getTime() !== expectedScheduledAt.getTime()) {
      data.scheduledAt = expectedScheduledAt;
    }
    if (Object.keys(data).length > 0) {
      await prisma.classOccurrence.update({ where: { id: existing.id }, data });
    }
    return { id: existing.id, created: false };
  }

  const created = await prisma.classOccurrence.create({
    data: {
      boxId,
      scheduledAt: parseNextfitDateTime(agenda.dataInicial),
      nextfitAgendaId: agenda.id,
      title: agenda.descricao,
      coachId: null,
    },
  });

  // Aula nova — se o coach já tinha planejado um WOD pra essa data
  // (planejamento semanal adiantado), aplica agora automaticamente.
  await applyPendingPlansToClass(created);

  return { id: created.id, created: true };
}

/**
 * Resolve o BoxMembership STUDENT correspondente a um participante do
 * NextFit. Cria User + BoxMembership automaticamente se não existirem.
 * Retorna null quando não dá pra resolver (sem e-mail no NextFit, ou a
 * pessoa já é coach/aluno em outro box).
 */
async function resolveStudentMembership(
  boxId: string,
  apiKey: string,
  participant: NextfitAgendaParticipante,
): Promise<{ id: string; created: boolean } | null> {
  const codigoCliente = participant.codigoCliente;
  const nome = participant.cliente?.nome;
  if (codigoCliente == null || !nome) {
    return null;
  }

  const cached = await prisma.boxMembership.findUnique({
    where: { boxId_nextfitClienteId: { boxId, nextfitClienteId: codigoCliente } },
  });
  if (cached) {
    return { id: cached.id, created: false };
  }

  const pessoa = await findClienteById(apiKey, nome, codigoCliente);
  if (!pessoa?.email) {
    return null;
  }

  let userId: string;
  const existingUser = await prisma.user.findUnique({ where: { email: pessoa.email } });
  if (existingUser) {
    userId = existingUser.id;
  } else {
    // Senha aleatória e inutilizável — a pessoa não pode logar até existir
    // um fluxo de "definir senha" (ainda não construído). O registro serve
    // só pra ela aparecer em check-ins/ranking.
    const unusablePassword = await bcrypt.hash(crypto.randomUUID(), 10);
    const createdUser = await prisma.user.create({
      data: { name: pessoa.nome ?? nome, email: pessoa.email, password: unusablePassword },
    });
    userId = createdUser.id;
  }

  // Aluno pode treinar em vários boxes (comum com TotalPass/Gympass) — só
  // coach é restrito a um único box, então aqui não há checagem cross-box.
  const existingMembership = await prisma.boxMembership.findFirst({
    where: { userId, boxId, role: "STUDENT" },
  });
  if (existingMembership) {
    const updated = await prisma.boxMembership.update({
      where: { id: existingMembership.id },
      data: { nextfitClienteId: codigoCliente },
    });
    return { id: updated.id, created: false };
  }

  const createdMembership = await prisma.boxMembership.create({
    data: { userId, boxId, role: "STUDENT", nextfitClienteId: codigoCliente },
  });
  return { id: createdMembership.id, created: true };
}

async function createCheckinIfNotExists(
  classOccurrenceId: string,
  studentId: string,
  participant: NextfitAgendaParticipante,
): Promise<"created" | "already_existed"> {
  try {
    await prisma.checkin.create({
      data: {
        classOccurrenceId,
        studentId,
        nextfitOrigem: participant.origem,
        nextfitTipo: participant.tipo,
      },
    });
    return "created";
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return "already_existed";
    }
    throw error;
  }
}

export async function syncBoxCheckins(boxId: string): Promise<SyncResult> {
  const apiKey = await getDecryptedApiKey(boxId);
  if (!apiKey) {
    return { skipped: true, reason: "box não tem integração NextFit conectada" };
  }

  const agendaItems = await fetchAgenda(apiKey, todayRangeBrazil());

  let classesCreated = 0;
  let studentsCreated = 0;
  let checkinsCreated = 0;
  let checkinsAlreadyExisted = 0;
  let participantsUnresolved = 0;

  for (const agenda of agendaItems) {
    const classOccurrence = await findOrCreateClassOccurrence(boxId, agenda);
    if (classOccurrence.created) {
      classesCreated++;
    }

    const presentes = (agenda.participantes ?? []).filter((p) => p.status === "Presente");

    for (const participant of presentes) {
      const membership = await resolveStudentMembership(boxId, apiKey, participant);
      if (!membership) {
        participantsUnresolved++;
        continue;
      }
      if (membership.created) {
        studentsCreated++;
      }

      const result = await createCheckinIfNotExists(classOccurrence.id, membership.id, participant);
      if (result === "created") {
        checkinsCreated++;
      } else {
        checkinsAlreadyExisted++;
      }
    }
  }

  return {
    skipped: false,
    agendaItemsSeen: agendaItems.length,
    classesCreated,
    studentsCreated,
    checkinsCreated,
    checkinsAlreadyExisted,
    participantsUnresolved,
  };
}

/**
 * Preenche nextfitOrigem/nextfitTipo de check-ins sincronizados ANTES de
 * esses campos existirem (ficaram null). Busca de novo a agenda no NextFit
 * no período coberto pelos check-ins pendentes e casa por
 * (nextfitAgendaId, nextfitClienteId).
 */
export async function backfillCheckinChannels(boxId: string): Promise<{ updated: number; notFoundInNextfit: number }> {
  const apiKey = await getDecryptedApiKey(boxId);
  if (!apiKey) {
    return { updated: 0, notFoundInNextfit: 0 };
  }

  const pending = await prisma.checkin.findMany({
    where: {
      nextfitOrigem: null,
      classOccurrence: { boxId, nextfitAgendaId: { not: null } },
      student: { nextfitClienteId: { not: null } },
    },
    select: {
      id: true,
      classOccurrence: { select: { nextfitAgendaId: true, scheduledAt: true } },
      student: { select: { nextfitClienteId: true } },
    },
  });

  if (pending.length === 0) {
    return { updated: 0, notFoundInNextfit: 0 };
  }

  const timestamps = pending.map((c) => c.classOccurrence.scheduledAt.getTime());
  const oneDayMs = 24 * 60 * 60 * 1000;
  const toNextfitFormat = (ms: number) => formatAsNextfitDateTime(new Date(ms));

  const agendaItems = await fetchAgenda(apiKey, {
    dataInicial: toNextfitFormat(Math.min(...timestamps) - oneDayMs),
    dataFinal: toNextfitFormat(Math.max(...timestamps) + oneDayMs),
  });

  const channelByKey = new Map<string, { origem: string; tipo: string }>();
  for (const agenda of agendaItems) {
    for (const participant of agenda.participantes ?? []) {
      if (participant.codigoCliente != null) {
        channelByKey.set(`${agenda.id}:${participant.codigoCliente}`, {
          origem: participant.origem,
          tipo: participant.tipo,
        });
      }
    }
  }

  let updated = 0;
  let notFoundInNextfit = 0;

  for (const checkin of pending) {
    const key = `${checkin.classOccurrence.nextfitAgendaId}:${checkin.student.nextfitClienteId}`;
    const channel = channelByKey.get(key);
    if (!channel) {
      notFoundInNextfit++;
      continue;
    }

    await prisma.checkin.update({
      where: { id: checkin.id },
      data: { nextfitOrigem: channel.origem, nextfitTipo: channel.tipo },
    });
    updated++;
  }

  return { updated, notFoundInNextfit };
}

export async function syncAllConnectedBoxes(): Promise<void> {
  const boxes = await prisma.box.findMany({
    where: { nextfitApiKey: { not: null } },
    select: { id: true, name: true },
  });

  for (const box of boxes) {
    try {
      const result = await syncBoxCheckins(box.id);
      console.log(`[nextfit-sync] box="${box.name}"`, result);
    } catch (error) {
      console.error(`[nextfit-sync] falhou para o box "${box.name}":`, error);
    }
  }
}

export type FutureSyncResult = {
  skipped: boolean;
  reason?: string;
  agendaItemsSeen?: number;
  classesCreated?: number;
};

/**
 * Pré-cria (sem mexer em check-ins) as `ClassOccurrence` dos próximos
 * `FUTURE_SYNC_DAYS_AHEAD` dias, pra que o coach consiga montar o WOD e
 * escalar o coach de uma aula de amanhã antes dela "existir" pelo sync
 * diário de check-ins (que só olha hoje). Roda num job separado e bem menos
 * frequente — ver `src/jobs/nextfit-future-sync-job.ts`.
 */
export async function syncFutureClasses(boxId: string): Promise<FutureSyncResult> {
  const apiKey = await getDecryptedApiKey(boxId);
  if (!apiKey) {
    return { skipped: true, reason: "box não tem integração NextFit conectada" };
  }

  const agendaItems = await fetchAgenda(apiKey, futureRangeBrazil());

  let classesCreated = 0;
  for (const agenda of agendaItems) {
    const classOccurrence = await findOrCreateClassOccurrence(boxId, agenda);
    if (classOccurrence.created) {
      classesCreated++;
    }
  }

  return { skipped: false, agendaItemsSeen: agendaItems.length, classesCreated };
}

export async function syncAllConnectedBoxesFutureClasses(): Promise<void> {
  const boxes = await prisma.box.findMany({
    where: { nextfitApiKey: { not: null } },
    select: { id: true, name: true },
  });

  for (const box of boxes) {
    try {
      const result = await syncFutureClasses(box.id);
      console.log(`[nextfit-future-sync] box="${box.name}"`, result);
    } catch (error) {
      console.error(`[nextfit-future-sync] falhou para o box "${box.name}":`, error);
    }
  }
}

/**
 * Preenche o title de ClassOccurrence sincronizadas antes desse campo
 * existir. Útil pra dias passados, que o sync normal (só "hoje") não
 * revisita mais.
 */
export async function backfillClassTitles(boxId: string): Promise<{ updated: number; notFoundInNextfit: number }> {
  const apiKey = await getDecryptedApiKey(boxId);
  if (!apiKey) {
    return { updated: 0, notFoundInNextfit: 0 };
  }

  const pending = await prisma.classOccurrence.findMany({
    where: { boxId, title: null, nextfitAgendaId: { not: null } },
    select: { id: true, nextfitAgendaId: true, scheduledAt: true },
  });

  if (pending.length === 0) {
    return { updated: 0, notFoundInNextfit: 0 };
  }

  const timestamps = pending.map((c) => c.scheduledAt.getTime());
  const oneDayMs = 24 * 60 * 60 * 1000;
  const toNextfitFormat = (ms: number) => formatAsNextfitDateTime(new Date(ms));

  const agendaItems = await fetchAgenda(apiKey, {
    dataInicial: toNextfitFormat(Math.min(...timestamps) - oneDayMs),
    dataFinal: toNextfitFormat(Math.max(...timestamps) + oneDayMs),
  });

  const descricaoById = new Map(agendaItems.map((item) => [item.id, item.descricao]));

  let updated = 0;
  let notFoundInNextfit = 0;

  for (const occurrence of pending) {
    const descricao = occurrence.nextfitAgendaId != null ? descricaoById.get(occurrence.nextfitAgendaId) : undefined;
    if (!descricao) {
      notFoundInNextfit++;
      continue;
    }
    await prisma.classOccurrence.update({ where: { id: occurrence.id }, data: { title: descricao } });
    updated++;
  }

  return { updated, notFoundInNextfit };
}
