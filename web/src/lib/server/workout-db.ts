import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { env } from '$env/dynamic/private';
import * as schema from './db/schema';

let database: ReturnType<typeof createDatabase> | undefined;
function createDatabase() {
	if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required to use the workout database.');
	return drizzle(new Pool({ connectionString: env.DATABASE_URL }), { schema });
}

/** The same DATABASE_URL as getDb/auth; pg permits the interactive transactions Neon HTTP cannot run. */
export function getWorkoutDb() { return database ??= createDatabase(); }
export type WorkoutDatabase = ReturnType<typeof getWorkoutDb>;
export type WorkoutTransaction = Parameters<Parameters<WorkoutDatabase['transaction']>[0]>[0];
export type WorkoutExecutor = WorkoutDatabase | WorkoutTransaction;

export class WorkoutStoreError extends Error {
	constructor(public code: 'not_found' | 'conflict' | 'invalid', message: string) { super(message); this.name = 'WorkoutStoreError'; }
}
export function requireOwner(ownerId: string) {
	if (!ownerId.trim()) throw new WorkoutStoreError('invalid', 'An authenticated account is required.');
}
