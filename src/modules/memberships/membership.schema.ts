import { z } from "zod";

export const addMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(["COACH", "STUDENT"]),
});

export type AddMemberInput = z.infer<typeof addMemberSchema>;
