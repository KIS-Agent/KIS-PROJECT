import { Pool } from 'pg';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';
import { runPostgresMigrations } from './migrations.js';

export interface ServerDbInstance {
  db: NodePgDatabase<typeof schema>;
  pool: Pool;
  close: () => Promise<void>;
}

export async function createServerDatabase(connectionString?: string): Promise<ServerDbInstance> {
  const pool = new Pool({
    connectionString: connectionString || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/inventory_central',
  });

  await runPostgresMigrations(pool);

  const db = drizzle(pool, { schema });

  return {
    db,
    pool,
    close: async () => {
      await pool.end();
    },
  };
}
