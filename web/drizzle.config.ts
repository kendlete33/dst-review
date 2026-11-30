import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_URL;

export default defineConfig({
	schema: ['./src/lib/server/db/schema.ts', './src/lib/server/auth-schema.ts'],
	out: './drizzle',
	dialect: 'postgresql',
	...(databaseUrl ? { dbCredentials: { url: databaseUrl } } : {})
});
