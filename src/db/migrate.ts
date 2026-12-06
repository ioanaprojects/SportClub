import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

// Applies the SQL files in drizzle/ over HTTPS, the same driver the app uses.
// drizzle-kit migrate goes through a websocket and hides the database's error when a statement fails.
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is missing. Copy .env.example to .env.local and fill it in.");
  }

  await migrate(drizzle(neon(url)), { migrationsFolder: "drizzle" });
  console.log("Migrations applied successfully.");
}

main().catch((error: unknown) => {
  const cause = (error as { cause?: { message?: string } }).cause;
  console.error(`Migration failed: ${cause?.message ?? (error as Error).message}`);
  process.exit(1);
});
