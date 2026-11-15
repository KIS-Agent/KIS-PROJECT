import { createClient, Client } from '@libsql/client';
import { drizzle, LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema.js';
import { runSQLiteMigrations } from './migrations.js';

export interface LocalDbInstance {
  db: LibSQLDatabase<typeof schema>;
  client: Client;
  close: () => void;
}

export async function createLocalDatabase(dbUrl = 'file::memory:'): Promise<LocalDbInstance> {
  const client = createClient({
    url: dbUrl,
  });

  // Run migrations
  await runSQLiteMigrations(client);

  const db = drizzle(client, { schema });

  return {
    db,
    client,
    close: () => {
      client.close();
    },
  };
}
