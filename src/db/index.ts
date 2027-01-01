import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  miqyasPool?: Pool;
  miqyasDb?: ReturnType<typeof drizzle<typeof schema>>;
};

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

function getDb() {
  if (!globalForDb.miqyasDb) {
    globalForDb.miqyasDb = drizzle(getPool(), { schema });
  }
  return globalForDb.miqyasDb;
}

export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_target, prop, receiver) {
    const value = Reflect.get(getDb(), prop, receiver);
    return typeof value === "function" ? value.bind(getDb()) : value;
  },
});
export { schema };
