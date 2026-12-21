import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { AppError } from "../../errors/AppError.js";
import { env } from "../../env.js";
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
- Durações de tempo (ex: "30 segundos", "30\"", "30”") ou distâncias (ex: "Run 200m") também vão em "reps", como escrito (ex: "30 segundos", "200m") — não em "note".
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
    model: "claude-sonnet-5",
    max_tokens: 4096,
    // Extração estruturada com schema fixo, não raciocínio aberto — efeito
    // baixo evita o "thinking" ligado por padrão, sem perder qualidade.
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

export { materializeDraftForClasses as applyWodDraftToClasses, type MaterializeDraftResult as ApplyWodDraftResult } from "./wod-materializer.js";
