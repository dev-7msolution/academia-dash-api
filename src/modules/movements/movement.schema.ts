import { z } from "zod";

export const createMovementSchema = z.object({
  name: z.string().min(2),
  category: z.enum(["GYMNASTICS", "WEIGHTLIFTING", "MONOSTRUCTURAL", "OTHER"]).default("OTHER"),
});

export type CreateMovementInput = z.infer<typeof createMovementSchema>;
