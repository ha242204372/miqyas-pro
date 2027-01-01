export const DB_SKIP = process.env.DATABASE_URL?.trim()
  ? false
  : "Skipping database tests: DATABASE_URL is not set.";
