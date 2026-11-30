import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, isNull, notInArray, sql } from 'drizzle-orm';
import { getWorkoutDb, requireOwner, WorkoutStoreError, type WorkoutTransaction } from './workout-db';
import { workoutItems, workouts, workoutSets, workoutTemplates, workoutTemplateItems, workoutTemplateSets } from './db/schema';
import { resolvePlanSnapshots } from './exercise-store';
import { actualActivitySchema, actualSetSchema, workoutPlanSchema, type ActualActivityInput, type ActualSetInput, type WorkoutPlanInput } from './workout-input';

export type Workout = typeof workouts.$inferSelect;
export type WorkoutSet = typeof workoutSets.$inferSelect;
export type WorkoutItem = typeof workoutItems.$inferSelect & { sets: WorkoutSet[] };
export type WorkoutDetail = Workout & { items: WorkoutItem[] };

/** All session writers acquire this lock before reading children or checking status. */
export async function lockActiveWorkout(tx: WorkoutTransaction, ownerId: string, workoutId: string): Promise<Workout> {
	requireOwner(ownerId);
	const [workout] = await tx.select().from(workouts).where(and(eq(workouts.ownerId, ownerId), eq(workouts.id, workoutId))).for('update');
	if (!workout) throw new WorkoutStoreError('not_found', 'Workout not found.');
	if (workout.status !== 'active') throw new WorkoutStoreError('conflict', 'This workout is no longer active.');
	return workout;
}

export async function listWorkouts(ownerId: string, options: { status?: Workout['status']; limit?: number } = {}): Promise<Workout[]> {
	requireOwner(ownerId);
	const limit = Number.isFinite(options.limit) ? Math.min(200, Math.max(1, Math.trunc(options.limit!))) : 50;
	return getWorkoutDb().select().from(workouts).where(and(eq(workouts.ownerId, ownerId), options.status ? eq(workouts.status, options.status) : notInArray(workouts.status, ['discarded']))).orderBy(desc(workouts.startedAt)).limit(limit);
}

/** Read a bounded page of sessions and their ordered results without per-session queries. */
export async function listWorkoutDetails(ownerId: string, options: { status?: Workout['status']; limit?: number; offset?: number } = {}): Promise<WorkoutDetail[]> {
	requireOwner(ownerId);
	const limit = Number.isFinite(options.limit) ? Math.min(200, Math.max(1, Math.trunc(options.limit!))) : 20;
	const offset = Number.isFinite(options.offset) ? Math.min(1_000_000, Math.max(0, Math.trunc(options.offset!))) : 0;
	return getWorkoutDb().transaction(async (tx) => {
		const sessions = await tx.select().from(workouts).where(and(eq(workouts.ownerId, ownerId), options.status ? eq(workouts.status, options.status) : notInArray(workouts.status, ['discarded'])))
			.orderBy(desc(workouts.startedAt), desc(workouts.id)).limit(limit).offset(offset).for('share');
		if (!sessions.length) return [];
		const items = await tx.select().from(workoutItems).where(and(eq(workoutItems.ownerId, ownerId), inArray(workoutItems.workoutId, sessions.map((session) => session.id)))).orderBy(asc(workoutItems.position));
		const sets = items.length ? await tx.select().from(workoutSets).where(and(eq(workoutSets.ownerId, ownerId), inArray(workoutSets.workoutItemId, items.map((item) => item.id)))).orderBy(asc(workoutSets.position)) : [];
		const setsByItem = new Map<string, WorkoutSet[]>();
		for (const set of sets) {
			const group = setsByItem.get(set.workoutItemId) ?? [];
			group.push(set);
			setsByItem.set(set.workoutItemId, group);
		}
		const itemsByWorkout = new Map<string, WorkoutItem[]>();
		for (const item of items) {
			const group = itemsByWorkout.get(item.workoutId) ?? [];
			group.push({ ...item, sets: setsByItem.get(item.id) ?? [] });
			itemsByWorkout.set(item.workoutId, group);
		}
		return sessions.map((session) => ({ ...session, items: itemsByWorkout.get(session.id) ?? [] }));
	});
}

export async function countCompletedWorkoutsSince(ownerId: string, since: Date): Promise<number> {
	requireOwner(ownerId);
	const [result] = await getWorkoutDb()
		.select({ count: sql<number>`count(*)::int` })
		.from(workouts)
		.where(
			and(
				eq(workouts.ownerId, ownerId),
				eq(workouts.status, 'completed'),
				gte(workouts.completedAt, since)
			)
		);
	return result?.count ?? 0;
}

export async function getWorkout(ownerId: string, workoutId: string): Promise<WorkoutDetail | null> {
	requireOwner(ownerId);
	return getWorkoutDb().transaction(async (tx) => {
		const [workout] = await tx.select().from(workouts).where(and(eq(workouts.ownerId, ownerId), eq(workouts.id, workoutId))).for('share');
		if (!workout) return null;
		const items = await tx.select().from(workoutItems).where(and(eq(workoutItems.ownerId, ownerId), eq(workoutItems.workoutId, workoutId))).orderBy(asc(workoutItems.position));
		const sets = items.length ? await tx.select().from(workoutSets).where(and(eq(workoutSets.ownerId, ownerId), inArray(workoutSets.workoutItemId, items.map((item) => item.id)))).orderBy(asc(workoutSets.position)) : [];
		return { ...workout, items: items.map((item) => ({ ...item, sets: sets.filter((set) => set.workoutItemId === item.id) })) };
	});
}

export async function createWorkout(ownerId: string, input: { sourceTemplateId?: string | null; startedAt: Date; notes?: string | null }): Promise<Workout> {
	requireOwner(ownerId);
	if (!(input.startedAt instanceof Date) || !Number.isFinite(input.startedAt.getTime())) throw new WorkoutStoreError('invalid', 'Choose a valid start time.');
	const { notes } = workoutPlanSchema.parse({ notes: input.notes, items: [] });
	return getWorkoutDb().transaction(async (tx) => {
		if (input.sourceTemplateId) {
			const [template] = await tx.select({ id: workoutTemplates.id }).from(workoutTemplates).where(and(eq(workoutTemplates.ownerId, ownerId), eq(workoutTemplates.id, input.sourceTemplateId), isNull(workoutTemplates.archivedAt))).for('share');
			if (!template) throw new WorkoutStoreError('not_found', 'Template not found.');
		}
		const [workout] = await tx.insert(workouts).values({ ownerId, sourceTemplateId: input.sourceTemplateId ?? null, startedAt: input.startedAt, notes }).returning();
		return workout;
	});
}

/** Copy only a template's plan. New IDs, results and completion state always belong to this session. */
export async function startWorkoutFromTemplate(ownerId: string, templateId: string, startedAt: Date): Promise<Workout> {
	requireOwner(ownerId);
	if (!(startedAt instanceof Date) || !Number.isFinite(startedAt.getTime())) throw new WorkoutStoreError('invalid', 'Choose a valid start time.');
	return getWorkoutDb().transaction(async (tx) => {
		const [template] = await tx.select().from(workoutTemplates).where(and(eq(workoutTemplates.ownerId, ownerId), eq(workoutTemplates.id, templateId), isNull(workoutTemplates.archivedAt))).for('share');
		if (!template) throw new WorkoutStoreError('not_found', 'Template not found.');
		const items = await tx.select().from(workoutTemplateItems).where(and(eq(workoutTemplateItems.ownerId, ownerId), eq(workoutTemplateItems.templateId, templateId))).orderBy(asc(workoutTemplateItems.position));
		const sets = items.length ? await tx.select().from(workoutTemplateSets).where(and(eq(workoutTemplateSets.ownerId, ownerId), inArray(workoutTemplateSets.templateItemId, items.map((item) => item.id)))).orderBy(asc(workoutTemplateSets.position)) : [];
		const [workout] = await tx.insert(workouts).values({ ownerId, sourceTemplateId: template.id, status: 'active', startedAt, completedAt: null, discardedAt: null, notes: template.notes }).returning();
		const copiedItems = items.map((item, position) => ({
			id: randomUUID(), ownerId, workoutId: workout.id, position, exerciseId: item.exerciseId,
			exerciseName: item.exerciseName, exerciseInstructions: item.exerciseInstructions, exerciseImages: item.exerciseImages,
			trackingMode: item.trackingMode, plannedDistance: item.plannedDistance, plannedDurationSeconds: item.plannedDurationSeconds,
			weightUnit: item.weightUnit, distanceUnit: item.distanceUnit, durationUnit: item.durationUnit, notes: item.notes,
			actualDistance: null, actualDurationSeconds: null, completed: false, completedAt: null
		}));
		if (copiedItems.length) await tx.insert(workoutItems).values(copiedItems);
		const copiedSets = items.flatMap((item, itemIndex) => sets.filter((set) => set.templateItemId === item.id).map((set, position) => ({
			ownerId, workoutItemId: copiedItems[itemIndex].id, position, plannedReps: set.plannedReps, plannedWeight: set.plannedWeight,
			plannedDurationSeconds: set.plannedDurationSeconds, weightUnit: set.weightUnit, durationUnit: set.durationUnit,
			actualReps: null, actualWeight: null, actualDurationSeconds: null, completed: false, completedAt: null
		})));
		if (copiedSets.length) await tx.insert(workoutSets).values(copiedSets);
		return workout;
	});
}

/** Snapshot the saved plan only; session notes and all results stay with the workout. */
export async function saveWorkoutAsTemplate(ownerId: string, workoutId: string, name: string): Promise<typeof workoutTemplates.$inferSelect> {
	requireOwner(ownerId);
	const plan = workoutPlanSchema.parse({ name, items: [] });
	if (!plan.name) throw new WorkoutStoreError('invalid', 'Add a template name.');
	return getWorkoutDb().transaction(async (tx) => {
		const [workout] = await tx.select().from(workouts).where(and(eq(workouts.ownerId, ownerId), eq(workouts.id, workoutId))).for('share');
		if (!workout || workout.status === 'discarded') throw new WorkoutStoreError('not_found', 'Workout not found.');
		const items = await tx.select().from(workoutItems).where(and(eq(workoutItems.ownerId, ownerId), eq(workoutItems.workoutId, workoutId))).orderBy(asc(workoutItems.position));
		const sets = items.length ? await tx.select().from(workoutSets).where(and(eq(workoutSets.ownerId, ownerId), inArray(workoutSets.workoutItemId, items.map((item) => item.id)))).orderBy(asc(workoutSets.position)) : [];
		const [template] = await tx.insert(workoutTemplates).values({ ownerId, name: plan.name!, notes: null }).returning();
		const copiedItems = items.map((item, position) => ({
			id: randomUUID(), ownerId, templateId: template.id, position, exerciseId: item.exerciseId,
			exerciseName: item.exerciseName, exerciseInstructions: item.exerciseInstructions, exerciseImages: item.exerciseImages,
			trackingMode: item.trackingMode, plannedDistance: item.plannedDistance, plannedDurationSeconds: item.plannedDurationSeconds,
			weightUnit: item.weightUnit, distanceUnit: item.distanceUnit, durationUnit: item.durationUnit, notes: null
		}));
		if (copiedItems.length) await tx.insert(workoutTemplateItems).values(copiedItems);
		const copiedSets = items.flatMap((item, index) => sets.filter((set) => set.workoutItemId === item.id).map((set, position) => ({
			ownerId, templateItemId: copiedItems[index].id, position, plannedReps: set.plannedReps, plannedWeight: set.plannedWeight,
			plannedDurationSeconds: set.plannedDurationSeconds, weightUnit: set.weightUnit, durationUnit: set.durationUnit
		})));
		if (copiedSets.length) await tx.insert(workoutTemplateSets).values(copiedSets);
		return template;
	});
}

export async function updateWorkoutPlan(ownerId: string, workoutId: string, input: WorkoutPlanInput): Promise<WorkoutDetail> {
	requireOwner(ownerId);
	const plan = workoutPlanSchema.parse(input);
	await getWorkoutDb().transaction(async (tx) => {
		await lockActiveWorkout(tx, ownerId, workoutId);
		const existing = await tx.select().from(workoutItems).where(and(eq(workoutItems.ownerId, ownerId), eq(workoutItems.workoutId, workoutId)));
		const snapshots = await resolvePlanSnapshots(tx, ownerId, plan.items, existing);
		const previous = new Map(existing.map((item) => [item.id, item]));
		const sets = existing.length ? await tx.select().from(workoutSets).where(and(eq(workoutSets.ownerId, ownerId), inArray(workoutSets.workoutItemId, existing.map((item) => item.id)))) : [];
		const previousSets = new Map(sets.map((set) => [set.id, set]));
		for (const item of plan.items) {
			const old = item.id ? previous.get(item.id) : undefined;
			if (old && (old.exerciseId !== item.exerciseId || old.trackingMode !== item.trackingMode)) throw new WorkoutStoreError('invalid', 'Remove an exercise and add it again to change its identity or tracking mode.');
			for (const set of item.sets) if (set.id && (!item.id || previousSets.get(set.id)?.workoutItemId !== item.id)) throw new WorkoutStoreError('not_found', 'Set not found in this exercise.');
		}
		const retained = plan.items.flatMap((item) => item.id ? [item.id] : []);
		await tx.delete(workoutItems).where(and(eq(workoutItems.ownerId, ownerId), eq(workoutItems.workoutId, workoutId), retained.length ? notInArray(workoutItems.id, retained) : undefined));
		// Move retained rows out of the final range before reordering their unique positions.
		await tx.update(workoutItems).set({ position: sql`${workoutItems.position} + 1000` }).where(and(eq(workoutItems.ownerId, ownerId), eq(workoutItems.workoutId, workoutId)));
		for (const [position, item] of plan.items.entries()) {
			const itemId = item.id ?? randomUUID();
			const values = { ...snapshots[position], position, trackingMode: item.trackingMode, plannedDistance: item.plannedDistance, plannedDurationSeconds: item.plannedDurationSeconds, weightUnit: item.weightUnit, distanceUnit: item.distanceUnit, durationUnit: item.durationUnit, notes: item.notes, updatedAt: new Date() };
			if (item.id) await tx.update(workoutItems).set(values).where(and(eq(workoutItems.ownerId, ownerId), eq(workoutItems.workoutId, workoutId), eq(workoutItems.id, itemId)));
			else await tx.insert(workoutItems).values({ ...values, id: itemId, ownerId, workoutId });
			const retainedSets = item.sets.flatMap((set) => set.id ? [set.id] : []);
			await tx.delete(workoutSets).where(and(eq(workoutSets.ownerId, ownerId), eq(workoutSets.workoutItemId, itemId), retainedSets.length ? notInArray(workoutSets.id, retainedSets) : undefined));
			await tx.update(workoutSets).set({ position: sql`${workoutSets.position} + 1000` }).where(and(eq(workoutSets.ownerId, ownerId), eq(workoutSets.workoutItemId, itemId)));
			for (const [setPosition, set] of item.sets.entries()) {
				const values = { position: setPosition, plannedReps: set.plannedReps, plannedWeight: set.plannedWeight, plannedDurationSeconds: set.plannedDurationSeconds, weightUnit: set.weightUnit, durationUnit: set.durationUnit, updatedAt: new Date() };
				if (set.id) await tx.update(workoutSets).set(values).where(and(eq(workoutSets.ownerId, ownerId), eq(workoutSets.workoutItemId, itemId), eq(workoutSets.id, set.id)));
				else await tx.insert(workoutSets).values({ ...values, ownerId, workoutItemId: itemId });
			}
		}
		await tx.update(workouts).set({ notes: plan.notes, updatedAt: new Date() }).where(and(eq(workouts.ownerId, ownerId), eq(workouts.id, workoutId)));
	});
	return (await getWorkout(ownerId, workoutId))!;
}

export async function updateWorkoutNotes(ownerId: string, workoutId: string, notes: string | null): Promise<Workout> {
	requireOwner(ownerId);
	const parsed = workoutPlanSchema.parse({ notes, items: [] });
	return getWorkoutDb().transaction(async (tx) => {
		await lockActiveWorkout(tx, ownerId, workoutId);
		const [workout] = await tx.update(workouts).set({ notes: parsed.notes, updatedAt: new Date() }).where(and(eq(workouts.ownerId, ownerId), eq(workouts.id, workoutId))).returning();
		return workout;
	});
}

function resolveActual(value: number | null | undefined, stored: number | null, planned: number | null, completed: boolean): number | null {
	return value === undefined ? (completed ? stored : planned) : value;
}

async function recordSet(ownerId: string, workoutId: string, setId: string, input: ActualSetInput | null): Promise<WorkoutSet> {
	requireOwner(ownerId);
	const actual = input === null ? null : actualSetSchema.parse(input);
	return getWorkoutDb().transaction(async (tx) => {
		await lockActiveWorkout(tx, ownerId, workoutId);
		const [row] = await tx.select({ set: workoutSets, mode: workoutItems.trackingMode }).from(workoutSets)
			.innerJoin(workoutItems, and(eq(workoutItems.id, workoutSets.workoutItemId), eq(workoutItems.ownerId, ownerId)))
			.where(and(eq(workoutSets.ownerId, ownerId), eq(workoutSets.id, setId), eq(workoutItems.workoutId, workoutId)));
		if (!row) throw new WorkoutStoreError('not_found', 'Set not found.');
		if (row.mode !== 'sets_reps_weight' && row.mode !== 'timed_sets') throw new WorkoutStoreError('invalid', 'This exercise does not use sets.');
		if (actual && ((row.mode === 'timed_sets' && (actual.actualReps != null || actual.actualWeight != null)) || (row.mode === 'sets_reps_weight' && actual.actualDurationSeconds != null))) throw new WorkoutStoreError('invalid', 'Actual values do not match this exercise mode.');
		const values = {
			actualReps: actual && row.mode === 'sets_reps_weight' ? resolveActual(actual.actualReps, row.set.actualReps, row.set.plannedReps, row.set.completed) : null,
			actualWeight: actual && row.mode === 'sets_reps_weight' ? resolveActual(actual.actualWeight, row.set.actualWeight, row.set.plannedWeight, row.set.completed) : null,
			actualDurationSeconds: actual && row.mode === 'timed_sets' ? resolveActual(actual.actualDurationSeconds, row.set.actualDurationSeconds, row.set.plannedDurationSeconds, row.set.completed) : null,
			completed: actual !== null, completedAt: actual ? row.set.completedAt ?? new Date() : null, updatedAt: new Date()
		};
		if (actual && (row.mode === 'timed_sets' ? values.actualDurationSeconds === null : values.actualReps === null)) throw new WorkoutStoreError('invalid', row.mode === 'timed_sets' ? 'Record the actual duration.' : 'Record the actual reps.');
		const [set] = await tx.update(workoutSets).set(values).where(and(eq(workoutSets.ownerId, ownerId), eq(workoutSets.workoutItemId, row.set.workoutItemId), eq(workoutSets.id, setId))).returning();
		await tx.update(workouts).set({ updatedAt: new Date() }).where(and(eq(workouts.ownerId, ownerId), eq(workouts.id, workoutId)));
		return set;
	});
}

export function completeWorkoutSet(ownerId: string, workoutId: string, setId: string, actual: ActualSetInput): Promise<WorkoutSet> { return recordSet(ownerId, workoutId, setId, actual); }
export function uncompleteWorkoutSet(ownerId: string, workoutId: string, setId: string): Promise<WorkoutSet> { return recordSet(ownerId, workoutId, setId, null); }

async function recordActivity(ownerId: string, workoutId: string, itemId: string, input: ActualActivityInput | null): Promise<typeof workoutItems.$inferSelect> {
	requireOwner(ownerId);
	const actual = input === null ? null : actualActivitySchema.parse(input);
	return getWorkoutDb().transaction(async (tx) => {
		await lockActiveWorkout(tx, ownerId, workoutId);
		const [item] = await tx.select().from(workoutItems).where(and(eq(workoutItems.ownerId, ownerId), eq(workoutItems.workoutId, workoutId), eq(workoutItems.id, itemId)));
		if (!item) throw new WorkoutStoreError('not_found', 'Exercise entry not found.');
		if (item.trackingMode !== 'distance' && item.trackingMode !== 'distance_duration') throw new WorkoutStoreError('invalid', 'Complete this exercise one set at a time.');
		if (actual && item.trackingMode === 'distance' && actual.actualDurationSeconds != null) throw new WorkoutStoreError('invalid', 'This exercise records distance only.');
		const values = { actualDistance: actual ? resolveActual(actual.actualDistance, item.actualDistance, item.plannedDistance, item.completed) : null, actualDurationSeconds: actual && item.trackingMode === 'distance_duration' ? resolveActual(actual.actualDurationSeconds, item.actualDurationSeconds, item.plannedDurationSeconds, item.completed) : null, completed: actual !== null, completedAt: actual ? item.completedAt ?? new Date() : null, updatedAt: new Date() };
		if (actual && (values.actualDistance === null || (item.trackingMode === 'distance_duration' && values.actualDurationSeconds === null))) throw new WorkoutStoreError('invalid', 'Record the actual distance and, when applicable, duration.');
		const [updated] = await tx.update(workoutItems).set(values).where(and(eq(workoutItems.ownerId, ownerId), eq(workoutItems.workoutId, workoutId), eq(workoutItems.id, itemId))).returning();
		await tx.update(workouts).set({ updatedAt: new Date() }).where(and(eq(workouts.ownerId, ownerId), eq(workouts.id, workoutId)));
		return updated;
	});
}

export function completeWorkoutItem(ownerId: string, workoutId: string, itemId: string, actual: ActualActivityInput) { return recordActivity(ownerId, workoutId, itemId, actual); }
export function uncompleteWorkoutItem(ownerId: string, workoutId: string, itemId: string) { return recordActivity(ownerId, workoutId, itemId, null); }

async function finishWorkout(ownerId: string, workoutId: string, status: 'completed' | 'discarded'): Promise<Workout> {
	requireOwner(ownerId);
	return getWorkoutDb().transaction(async (tx) => {
		const workout = await lockActiveWorkout(tx, ownerId, workoutId);
		const now = new Date();
		if (now < workout.startedAt) throw new WorkoutStoreError('invalid', 'The workout start time is in the future.');
		const [updated] = await tx.update(workouts).set({ status, completedAt: status === 'completed' ? now : null, discardedAt: status === 'discarded' ? now : null, updatedAt: now }).where(and(eq(workouts.ownerId, ownerId), eq(workouts.id, workoutId))).returning();
		return updated;
	});
}
export function completeWorkout(ownerId: string, workoutId: string) { return finishWorkout(ownerId, workoutId, 'completed'); }
export function discardWorkout(ownerId: string, workoutId: string) { return finishWorkout(ownerId, workoutId, 'discarded'); }
