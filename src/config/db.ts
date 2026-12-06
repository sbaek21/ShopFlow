import "dotenv/config";

import pkg from "pg";

const { Pool } = pkg;

// One shared connection pool. Prisma (order/auth writes) and the raw-SQL modules
// (catalog, search, events, analytics) both use it.
export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
