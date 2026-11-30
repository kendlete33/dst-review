import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { migrate } from 'drizzle-orm/neon-http/migrator';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
	console.error('DATABASE_URL is required to apply database migrations.');
	process.exit(1);
}

const sql = neon(databaseUrl);
await migrate(drizzle({ client: sql }), { migrationsFolder: './drizzle' });
console.log('Database migrations applied.');
