// Prepares a temporary database and serves the Django API for the e2e suite.
// Never touches the developer's db.sqlite3 (see prepareEnv in support.js).
import { spawn } from "node:child_process";
import { BACKEND_DIR, BACKEND_PORT, manage, prepareEnv } from "./support.ts";

prepareEnv();
manage(["migrate", "--noinput"]);
manage(["seed_demo"]);

// Passwords come from E2E_PASSWORD in the environment, never from the command line.
manage([
  "shell",
  "-c",
  `import os
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
User = get_user_model()
pw = os.environ["E2E_PASSWORD"]
User.objects.create_superuser("e2e-admin", "", pw)
User.objects.create_user("e2e-clerk", password=pw).groups.add(Group.objects.get(name="Stock clerk"))
User.objects.create_user("e2e-viewer", password=pw)
`,
]);

// Same process group as this script, so Playwright's kill reaches runserver too.
const server = spawn(
  "uv",
  ["run", "python", "manage.py", "runserver", `127.0.0.1:${BACKEND_PORT}`, "--noreload"],
  { cwd: BACKEND_DIR, env: process.env, stdio: "inherit" },
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.kill(signal));
}
server.on("exit", (code) => process.exit(code ?? 0));
