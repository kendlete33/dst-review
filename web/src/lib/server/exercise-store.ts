import { and, asc, eq, ilike, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { getWorkoutDb, requireOwner, WorkoutStoreError, type WorkoutExecutor } from './workout-db';
import { exerciseImages, exercises, type WorkoutImageSnapshot } from './db/schema';
import { exerciseCreateSchema, type ExerciseCreateInput } from './workout-input';

export type Exercise = typeof exercises.$inferSelect;
export type ExerciseImage = typeof exerciseImages.$inferSelect;
export type ExerciseWithImages = Exercise & { images: ExerciseImage[] };
export type ExerciseSnapshot = { exerciseId: string; exerciseName: string; exerciseInstructions: string | null; exerciseImages: WorkoutImageSnapshot[] };

export async function listExercises(ownerId: string, options: { search?: string; archived?: boolean } = {}): Promise<Exercise[]> {
	requireOwner(ownerId);
	const query = options.search?.trim().slice(0, 200).replace(/[\\%_]/g, '\\$&');
	return getWorkoutDb().select().from(exercises).where(and(
		eq(exercises.ownerId, ownerId), options.archived ? isNotNull(exercises.archivedAt) : isNull(exercises.archivedAt),
		query ? or(ilike(exercises.name, `%${query}%`), ilike(exercises.instructions, `%${query}%`), ilike(sql`array_to_string(${exercises.aliases}, ' ')`, `%${query}%`)) : undefined
	)).orderBy(asc(exercises.name), asc(exercises.id));
}

export async function getExercise(ownerId: string, exerciseId: string): Promise<ExerciseWithImages | null> {
	requireOwner(ownerId);
	const db = getWorkoutDb();
	const [exercise] = await db.select().from(exercises).where(and(eq(exercises.ownerId, ownerId), eq(exercises.id, exerciseId)));
	if (!exercise) return null;
	return { ...exercise, images: await listExerciseImages(ownerId, exerciseId) };
}

export async function listExerciseImages(ownerId: string, exerciseId: string): Promise<ExerciseImage[]> {
	requireOwner(ownerId);
	return getWorkoutDb().select().from(exerciseImages)
		.where(and(eq(exerciseImages.ownerId, ownerId), eq(exerciseImages.exerciseId, exerciseId)))
		.orderBy(asc(exerciseImages.position));
}

export async function createExercise(ownerId: string, input: ExerciseCreateInput): Promise<Exercise> {
	requireOwner(ownerId);
	const { images, ...values } = exerciseCreateSchema.parse(input);
	return getWorkoutDb().transaction(async (tx) => {
		const [exercise] = await tx.insert(exercises).values({ ...values, ownerId }).returning();
		if (images.length) await tx.insert(exerciseImages).values(images.map((image, position) => ({ ...image, ownerId, exerciseId: exercise.id, position })));
		return exercise;
	});
}

/** Images supplied here append; gallery reorder/removal is handled by the authorized media store. */
export async function updateExercise(ownerId: string, exerciseId: string, input: ExerciseCreateInput): Promise<Exercise> {
	requireOwner(ownerId);
	const { images, ...values } = exerciseCreateSchema.parse(input);
	return getWorkoutDb().transaction(async (tx) => {
		const [existing] = await tx.select().from(exercises).where(and(eq(exercises.ownerId, ownerId), eq(exercises.id, exerciseId))).for('update');
		if (!existing) throw new WorkoutStoreError('not_found', 'Exercise not found.');
		const [exercise] = await tx.update(exercises).set({ ...values, updatedAt: new Date() })
			.where(and(eq(exercises.ownerId, ownerId), eq(exercises.id, exerciseId))).returning();
		if (images.length) {
			const current = await tx.select({ position: exerciseImages.position }).from(exerciseImages)
				.where(and(eq(exerciseImages.ownerId, ownerId), eq(exerciseImages.exerciseId, exerciseId))).orderBy(asc(exerciseImages.position));
			const start = current.length ? current[current.length - 1].position + 1 : 0;
			if (current.length + images.length > 20) throw new WorkoutStoreError('invalid', 'Use up to 20 images per exercise.');
			await tx.insert(exerciseImages).values(images.map((image, index) => ({ ...image, ownerId, exerciseId, position: start + index })));
		}
		return exercise;
	});
}

export async function archiveExercise(ownerId: string, exerciseId: string, archived = true): Promise<Exercise> {
	requireOwner(ownerId);
	const [exercise] = await getWorkoutDb().update(exercises).set({ archivedAt: archived ? new Date() : null, updatedAt: new Date() })
		.where(and(eq(exercises.ownerId, ownerId), eq(exercises.id, exerciseId))).returning();
	if (!exercise) throw new WorkoutStoreError('not_found', 'Exercise not found.');
	return exercise;
}

/** Resolve new references on the server; clients never supply historical display snapshots. */
export async function loadExerciseSnapshots(db: WorkoutExecutor, ownerId: string, exerciseIds: string[]): Promise<Map<string, ExerciseSnapshot>> {
	requireOwner(ownerId);
	const ids = [...new Set(exerciseIds)];
	if (!ids.length) return new Map();
	const rows = await db.select().from(exercises).where(and(eq(exercises.ownerId, ownerId), inArray(exercises.id, ids), isNull(exercises.archivedAt))).for('share');
	if (rows.length !== ids.length) throw new WorkoutStoreError('not_found', 'One or more exercises are unavailable.');
	const images = await db.select().from(exerciseImages).where(and(eq(exerciseImages.ownerId, ownerId), inArray(exerciseImages.exerciseId, ids))).orderBy(asc(exerciseImages.position));
	return new Map(rows.map((exercise) => [exercise.id, {
		exerciseId: exercise.id, exerciseName: exercise.name, exerciseInstructions: exercise.instructions,
		exerciseImages: images.filter((image) => image.exerciseId === exercise.id).map(({ id, blobPathname, externalUrl, altText, caption, source, license, attribution }) => ({ id, blobPathname, externalUrl, altText, caption, source, license, attribution }))
	}]));
}

export async function resolvePlanSnapshots(
	db: WorkoutExecutor, ownerId: string, items: { id?: string; exerciseId: string }[], existing: (ExerciseSnapshot & { id: string })[] = []
): Promise<ExerciseSnapshot[]> {
	const byId = new Map(existing.map((item) => [item.id, item]));
	for (const item of items) {
		if (item.id && !byId.has(item.id)) throw new WorkoutStoreError('not_found', 'Plan item not found.');
	}
	const fresh = await loadExerciseSnapshots(db, ownerId, items.filter((item) => !item.id || byId.get(item.id)?.exerciseId !== item.exerciseId).map((item) => item.exerciseId));
	return items.map((item) => {
		const previous = item.id ? byId.get(item.id) : undefined;
		const snapshot = previous?.exerciseId === item.exerciseId ? previous : fresh.get(item.exerciseId);
		if (!snapshot) throw new WorkoutStoreError('not_found', 'Exercise not found.');
		return { exerciseId: snapshot.exerciseId, exerciseName: snapshot.exerciseName, exerciseInstructions: snapshot.exerciseInstructions, exerciseImages: snapshot.exerciseImages };
	});
}
