import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { env } from '$env/dynamic/private';
import * as schema from './schema';

let database: ReturnType<typeof drizzle> | undefined;

export function getDb() {
	if (database) return database;
	if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required to use the hosted database.');

	database = drizzle({ client: neon(env.DATABASE_URL), schema });
	return database;
}
