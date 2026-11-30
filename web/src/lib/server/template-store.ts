import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { getWorkoutDb, requireOwner, WorkoutStoreError, type WorkoutTransaction } from './workout-db';
import { workoutTemplateItems, workoutTemplates, workoutTemplateSets } from './db/schema';
import { resolvePlanSnapshots, type ExerciseSnapshot } from './exercise-store';
import { workoutPlanSchema, type WorkoutPlanInput } from './workout-input';

export type WorkoutTemplate = typeof workoutTemplates.$inferSelect;
export type WorkoutTemplateSet = typeof workoutTemplateSets.$inferSelect;
export type WorkoutTemplateItem = typeof workoutTemplateItems.$inferSelect & { sets: WorkoutTemplateSet[] };
export type WorkoutTemplateDetail = WorkoutTemplate & { items: WorkoutTemplateItem[] };

export async function listTemplates(ownerId: string, options: { archived?: boolean } = {}): Promise<WorkoutTemplate[]> {
	requireOwner(ownerId);
	return getWorkoutDb().select().from(workoutTemplates).where(and(eq(workoutTemplates.ownerId, ownerId), options.archived ? isNotNull(workoutTemplates.archivedAt) : isNull(workoutTemplates.archivedAt))).orderBy(desc(workoutTemplates.updatedAt));
}

export async function getTemplate(ownerId: string, templateId: string): Promise<WorkoutTemplateDetail | null> {
	requireOwner(ownerId);
	return getWorkoutDb().transaction(async (tx) => {
		const [template] = await tx.select().from(workoutTemplates).where(and(eq(workoutTemplates.ownerId, ownerId), eq(workoutTemplates.id, templateId))).for('share');
		if (!template) return null;
		const items = await tx.select().from(workoutTemplateItems).where(and(eq(workoutTemplateItems.ownerId, ownerId), eq(workoutTemplateItems.templateId, templateId))).orderBy(asc(workoutTemplateItems.position));
		const sets = items.length ? await tx.select().from(workoutTemplateSets).where(and(eq(workoutTemplateSets.ownerId, ownerId), inArray(workoutTemplateSets.templateItemId, items.map((item) => item.id)))).orderBy(asc(workoutTemplateSets.position)) : [];
		return { ...template, items: items.map((item) => ({ ...item, sets: sets.filter((set) => set.templateItemId === item.id) })) };
	});
}

async function writePlan(tx: WorkoutTransaction, ownerId: string, templateId: string, plan: WorkoutPlanInput, existing: (ExerciseSnapshot & { id: string })[] = []) {
	const snapshots = await resolvePlanSnapshots(tx, ownerId, plan.items, existing);
	await tx.delete(workoutTemplateItems).where(and(eq(workoutTemplateItems.ownerId, ownerId), eq(workoutTemplateItems.templateId, templateId)));
	if (!plan.items.length) return;
	const items = plan.items.map((item, position) => ({
		id: randomUUID(), ownerId, templateId, position, ...snapshots[position], trackingMode: item.trackingMode,
		plannedDistance: item.plannedDistance, plannedDurationSeconds: item.plannedDurationSeconds,
		weightUnit: item.weightUnit, distanceUnit: item.distanceUnit, durationUnit: item.durationUnit, notes: item.notes
	}));
	await tx.insert(workoutTemplateItems).values(items);
	const sets = plan.items.flatMap((item, index) => item.sets.map((set, position) => ({
		ownerId, templateItemId: items[index].id, position, plannedReps: set.plannedReps, plannedWeight: set.plannedWeight,
		plannedDurationSeconds: set.plannedDurationSeconds, weightUnit: set.weightUnit, durationUnit: set.durationUnit
	})));
	if (sets.length) await tx.insert(workoutTemplateSets).values(sets);
}

export async function createTemplate(ownerId: string, input: WorkoutPlanInput & { name: string }): Promise<WorkoutTemplate> {
	requireOwner(ownerId);
	const plan = workoutPlanSchema.parse(input);
	if (!plan.name) throw new WorkoutStoreError('invalid', 'Add a template name.');
	return getWorkoutDb().transaction(async (tx) => {
		const [template] = await tx.insert(workoutTemplates).values({ ownerId, name: plan.name!, notes: plan.notes }).returning();
		await writePlan(tx, ownerId, template.id, plan);
		return template;
	});
}

export async function updateTemplate(ownerId: string, templateId: string, input: WorkoutPlanInput & { name: string }): Promise<WorkoutTemplate> {
	requireOwner(ownerId);
	const plan = workoutPlanSchema.parse(input);
	if (!plan.name) throw new WorkoutStoreError('invalid', 'Add a template name.');
	return getWorkoutDb().transaction(async (tx) => {
		const [existing] = await tx.select().from(workoutTemplates).where(and(eq(workoutTemplates.ownerId, ownerId), eq(workoutTemplates.id, templateId))).for('update');
		if (!existing) throw new WorkoutStoreError('not_found', 'Template not found.');
		const items = await tx.select().from(workoutTemplateItems).where(and(eq(workoutTemplateItems.ownerId, ownerId), eq(workoutTemplateItems.templateId, templateId)));
		await writePlan(tx, ownerId, templateId, plan, items);
		const [template] = await tx.update(workoutTemplates).set({ name: plan.name!, notes: plan.notes, updatedAt: new Date() }).where(and(eq(workoutTemplates.ownerId, ownerId), eq(workoutTemplates.id, templateId))).returning();
		return template;
	});
}

export async function renameTemplate(ownerId: string, templateId: string, name: string): Promise<WorkoutTemplate> {
	requireOwner(ownerId);
	const parsed = workoutPlanSchema.parse({ name, items: [] });
	const [template] = await getWorkoutDb().update(workoutTemplates).set({ name: parsed.name!, updatedAt: new Date() }).where(and(eq(workoutTemplates.ownerId, ownerId), eq(workoutTemplates.id, templateId))).returning();
	if (!template) throw new WorkoutStoreError('not_found', 'Template not found.');
	return template;
}

export async function archiveTemplate(ownerId: string, templateId: string, archived = true): Promise<WorkoutTemplate> {
	requireOwner(ownerId);
	const [template] = await getWorkoutDb().update(workoutTemplates).set({ archivedAt: archived ? new Date() : null, updatedAt: new Date() }).where(and(eq(workoutTemplates.ownerId, ownerId), eq(workoutTemplates.id, templateId))).returning();
	if (!template) throw new WorkoutStoreError('not_found', 'Template not found.');
	return template;
}
