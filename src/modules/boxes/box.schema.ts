import { z } from "zod";

export const createBoxSchema = z.object({
  name: z.string().min(2),
});

export type CreateBoxInput = z.infer<typeof createBoxSchema>;
