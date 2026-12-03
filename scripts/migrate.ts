import { migrate } from "drizzle-orm/postgres-js/migrator";
import { connect } from "./db";

async function main() {
  const { client, db } = connect();
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("Migrations applied.");
  await client.end();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
