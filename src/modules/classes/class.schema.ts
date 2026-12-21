import { z } from "zod";

export const createClassSchema = z.object({
  scheduledAt: z.coerce.date(),
  coachMembershipId: z.string().uuid(),
  title: z.string().optional(),
});

export type CreateClassInput = z.infer<typeof createClassSchema>;

const wodPartMovementSchema = z.object({
  movementId: z.string().uuid(),
  order: z.number().int().positive(),
  reps: z.number().int().positive().optional(),
  note: z.string().optional(),
});

const wodPartSchema = z.object({
  order: z.number().int().positive(),
  scoreType: z.enum(["FOR_TIME", "AMRAP", "MAX_LOAD", "EMOM", "ROUNDS_REPS"]),
  scheme: z.string().min(1),
  timeCapSeconds: z.number().int().positive().optional(),
  movements: z.array(wodPartMovementSchema).min(1),
});

export const createWodSchema = z.object({
  title: z.string().optional(),
  notes: z.string().optional(),
  parts: z.array(wodPartSchema).min(1),
});

export type CreateWodInput = z.infer<typeof createWodSchema>;

// Substituição completa do WOD (title/notes/parts/movements) — mesma forma
// do create, já que editar significa reenviar o WOD inteiro.
export const updateWodSchema = createWodSchema;

export type UpdateWodInput = z.infer<typeof updateWodSchema>;

export const classBlockKindParamSchema = z.enum(["warmup", "skill", "advanced"]);

export type ClassBlockKindParam = z.infer<typeof classBlockKindParamSchema>;

const classBlockMovementSchema = z.object({
  movementId: z.string().uuid(),
  order: z.number().int().positive(),
  reps: z.number().int().positive().optional(),
  note: z.string().optional(),
});

export const createClassBlockSchema = z.object({
  title: z.string().optional(),
  notes: z.string().optional(),
  movements: z.array(classBlockMovementSchema).min(1),
});

export type CreateClassBlockInput = z.infer<typeof createClassBlockSchema>;

// Substituição completa do bloco — mesma forma do create.
export const updateClassBlockSchema = createClassBlockSchema;

export type UpdateClassBlockInput = z.infer<typeof updateClassBlockSchema>;
