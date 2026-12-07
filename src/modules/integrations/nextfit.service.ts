import { prisma } from "../../lib/prisma.js";
import { encrypt, decrypt } from "../../lib/crypto.js";
import type { SetNextfitApiKeyInput } from "./nextfit.schema.js";

export async function setApiKey(boxId: string, input: SetNextfitApiKeyInput) {
  await prisma.box.update({
    where: { id: boxId },
    data: { nextfitApiKey: encrypt(input.apiKey) },
  });

  return { connected: true as const };
}

export async function getStatus(boxId: string) {
  const box = await prisma.box.findUnique({
    where: { id: boxId },
    select: { nextfitApiKey: true },
  });

  return { connected: box?.nextfitApiKey != null };
}

export async function removeApiKey(boxId: string) {
  await prisma.box.update({
    where: { id: boxId },
    data: { nextfitApiKey: null },
  });
}

/**
 * Uso interno apenas (ex: job de sincronização de check-ins) — nunca
 * expor o retorno desta função numa resposta HTTP.
 */
export async function getDecryptedApiKey(boxId: string): Promise<string | null> {
  const box = await prisma.box.findUnique({
    where: { id: boxId },
    select: { nextfitApiKey: true },
  });

  if (!box?.nextfitApiKey) {
    return null;
  }

  return decrypt(box.nextfitApiKey);
}
