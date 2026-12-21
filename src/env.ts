import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(8),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-f]{64}$/i, "ENCRYPTION_KEY deve ser uma chave hex de 32 bytes (64 caracteres)"),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  // Usado só pelo import de WOD por texto livre (src/modules/wod-import).
  // Opcional pra não quebrar o boot do resto da API quando ausente.
  ANTHROPIC_API_KEY: z.string().optional(),
  // Envio de e-mail (src/lib/mailer.ts). Opcional pra não quebrar o boot
  // antes da key estar configurada no Coolify.
  SENDGRID_API_KEY: z.string().optional(),
  EMAIL_FROM_ADDRESS: z.string().email().default("no-reply@7msolution.com.br"),
  EMAIL_FROM_NAME: z.string().default("meubox7m"),
  // Usado para montar o link de reset de senha enviado por e-mail.
  FRONTEND_URL: z.string().url().default("https://meubox.7msolution.com.br"),
});

export const env = envSchema.parse(process.env);
