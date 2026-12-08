import { createHash } from "node:crypto";

// IP не храним — только его SHA-256 (для лимитов попыток).
export function ipHash(ip: string): string {
  return createHash("sha256").update(ip).digest("hex");
}
