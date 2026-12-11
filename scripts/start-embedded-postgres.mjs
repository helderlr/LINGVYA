import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";

const root = path.dirname(fileURLToPath(import.meta.url));
const databaseDir = path.join(root, "..", ".data", "postgres");
mkdirSync(databaseDir, { recursive: true });

const pg = new EmbeddedPostgres({
  databaseDir,
  user: "lingvya",
  password: "lingvya",
  port: 5432,
  persistent: true,
  autoRehydrateSymlinks: true,
});

await pg.initialise();
await pg.start();

try {
  await pg.createDatabase("lingvya");
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (!/already exists/i.test(message)) {
    throw error;
  }
}

console.log("PostgreSQL embutido pronto em postgresql://lingvya:lingvya@localhost:5432/lingvya");
console.log("Deixe este processo aberto enquanto desenvolver. Ctrl+C encerra o banco.");

const stop = async () => {
  await pg.stop();
  process.exit(0);
};

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

await new Promise(() => undefined);
