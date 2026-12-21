import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Em dev (tsx) este arquivo roda de src/lib, em prod (node dist/) roda de
// dist/lib — "../emails" resolve pro irmão correto dos dois em cada caso
// (src/emails ou dist/emails, este último copiado no build — ver package.json).
const EMAILS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "emails");

export async function renderEmailTemplate(
  templateName: string,
  variables: Record<string, string>,
): Promise<string> {
  const filePath = path.join(EMAILS_DIR, `${templateName}.html`);
  let html = await fs.readFile(filePath, "utf-8");

  for (const [key, value] of Object.entries(variables)) {
    html = html.replaceAll(`{{${key}}}`, value);
  }

  return html;
}
