import { z } from "zod";

export const setNextfitApiKeySchema = z.object({
  apiKey: z.string().min(10),
});

export type SetNextfitApiKeyInput = z.infer<typeof setNextfitApiKeySchema>;
