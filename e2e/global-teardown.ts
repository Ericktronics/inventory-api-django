import { rmSync } from "node:fs";
import { requireEnv } from "./support.ts";

export default function globalTeardown() {
  rmSync(requireEnv("E2E_DB_DIR"), { recursive: true, force: true });
}
