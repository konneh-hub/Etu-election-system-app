import { spawnSync } from "node:child_process";

const connectionString = process.env.DIRECT_URL;
if (!connectionString) {
  console.error("DIRECT_URL is required to run the database integrity smoke test.");
  process.exit(1);
}

const result = spawnSync(
  "psql",
  [connectionString, "-v", "ON_ERROR_STOP=1", "-f", "prisma/tests/integrity-smoke.sql"],
  { stdio: "inherit", shell: false },
);

if (result.error) {
  console.error(`Unable to start psql: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
