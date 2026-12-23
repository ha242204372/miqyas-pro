import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { miqyasPool?: Pool };

function getPool() {
  if (!globalForDb.miqyasPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }
    globalForDb.miqyasPool = new Pool({ connectionString, max: 10 });
  }
  return globalForDb.miqyasPool;
}

export const pool = new Proxy({} as Pool, {
  get(_target, prop, receiver) {
    return Reflect.get(getPool(), prop, receiver);
  },
});

export const db = drizzle(getPool(), { schema });
export { schema };
