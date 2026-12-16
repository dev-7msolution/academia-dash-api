import { z } from "zod";

export const parseWodTextSchema = z.object({
  text: z.string().min(10),
});

export type ParseWodTextInput = z.infer<typeof parseWodTextSchema>;

const movementRefSchema = z.object({
  name: z.string().min(1).describe("Nome do movimento, como escrito no texto (ex: \"Rope Climb\", \"KB Swing\")"),
  reps: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("Quantidade de repetições, somente quando for uma contagem (ex: 15 KB Swing -> 15). NÃO usar para durações de tempo (ex: \"30 segundos\" vai em note, não aqui)."),
  note: z
    .string()
    .optional()
    .describe("Info complementar que não é repetição: carga/altura (ex: \"24/16\"), duração (ex: \"30 segundos\"), variação (ex: \"Legless\")"),
});

const classBlockDraftSchema = z.object({
  title: z.string().optional().describe("Título curto do bloco, se houver um (ex: \"Mobilidade Torácica\", \"EMOM x16\")"),
  notes: z.string().optional().describe("Info complementar do bloco inteiro, como número de rounds (ex: \"2x\")"),
  movements: z.array(movementRefSchema).min(1),
});

const wodPartDraftSchema = z.object({
  scoreType: z
    .enum(["FOR_TIME", "AMRAP", "MAX_LOAD", "EMOM", "ROUNDS_REPS"])
    .describe("Tipo de pontuação da parte do WOD"),
  scheme: z.string().min(1).describe("Esquema da parte, como escrito (ex: \"21-15-9\", \"AMRAP 16min\", \"EMOM x16\")"),
  timeCapSeconds: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("Tempo total da parte em segundos, quando houver duração clara (ex: AMRAP 16' -> 960)"),
  movements: z.array(movementRefSchema).min(1),
});

export const wodDraftSchema = z.object({
  wodTitle: z.string().optional().describe("Título do WOD, se houver um nome próprio"),
  wodNotes: z
    .string()
    .optional()
    .describe(
      "Texto livre com informações que não cabem em outro campo estruturado — principalmente as variações de escala por categoria (Rx/Scaled/Iniciante), preservando o que o texto original diz, sem inventar dado que não esteja lá.",
    ),
  warmup: classBlockDraftSchema.optional().describe("Bloco de aquecimento (Warm Up), se houver"),
  skill: classBlockDraftSchema.optional().describe("Bloco de técnica/habilidade (Skill), se houver"),
  advanced: classBlockDraftSchema
    .optional()
    .describe("Bloco alternativo pra quem já domina o Skill (ex: \"Quem já faz [a skill]\"), se houver"),
  wodParts: z.array(wodPartDraftSchema).min(1).describe("Partes do treino principal (WOD), na ordem em que aparecem"),
});

export type WodDraft = z.infer<typeof wodDraftSchema>;

// Aplica o mesmo draft (revisado ou não) a uma ou mais aulas — útil pro
// coach planejar o WOD uma vez pra um dia com várias turmas no mesmo
// horário/programa, sem repetir o parse+revisão por aula.
export const applyWodDraftSchema = z.object({
  classOccurrenceIds: z.array(z.string().uuid()).min(1),
  draft: wodDraftSchema,
});

export type ApplyWodDraftInput = z.infer<typeof applyWodDraftSchema>;
