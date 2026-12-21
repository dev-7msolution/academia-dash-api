import { z } from "zod";

export const setLiveSelectionSchema = z.object({
  classOccurrenceId: z.string().uuid(),
  blockKind: z.enum(["warmup", "skill", "wod", "checkins"]),
  wodPartId: z.string().uuid().nullable(),
});

export type SetLiveSelectionInput = z.infer<typeof setLiveSelectionSchema>;

export const liveTimerActionSchema = z.object({
  action: z.enum(["start", "pause", "reset"]),
});

export type LiveTimerActionInput = z.infer<typeof liveTimerActionSchema>;
