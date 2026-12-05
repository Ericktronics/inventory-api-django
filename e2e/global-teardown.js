import { rmSync } from "node:fs";

export default function globalTeardown() {
  rmSync(process.env.E2E_DB_DIR, { recursive: true, force: true });
}
