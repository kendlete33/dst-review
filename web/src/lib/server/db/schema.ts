import { sql } from 'drizzle-orm';
import { boolean, check, doublePrecision, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { user as authUser } from '../auth-schema';

/** Reserved for future account support; no account UI or auth is enabled in v1. */
export const users = pgTable('users', {
	id: uuid('id').defaultRandom().primaryKey(),
	email: text('email').notNull().unique(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

export const tasks = pgTable('tasks', {
	id: uuid('id').defaultRandom().primaryKey(),
	// Nullable while the app is a single shared workspace. Populate once accounts arrive.
	userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
	summary: text('summary').notNull(),
	project: text('project'),
	priority: text('priority').notNull().default('P2'),
	description: text('description'),
	// The note this task belongs to, e.g. the meeting it came out of. Must be SET NULL, not
	// CASCADE: deleting a meeting note should orphan its tasks, never delete them.
	noteId: uuid('note_id').references(() => notes.id, { onDelete: 'set null' }),
	dueAt: timestamp('due_at', { withTimezone: true }),
	completed: boolean('completed').notNull().default(false),
	completedAt: timestamp('completed_at', { withTimezone: true }),
	startedAt: timestamp('started_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
}, (table) => [
	index('tasks_user_id_idx').on(table.userId),
	index('tasks_open_project_idx').on(table.userId, table.completed, table.project),
	index('tasks_due_at_idx').on(table.userId, table.dueAt),
	index('tasks_note_id_idx').on(table.noteId)
]);

export const taskTags = pgTable('task_tags', {
	taskId: uuid('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
	tag: text('tag').notNull()
}, (table) => [
	primaryKey({ columns: [table.taskId, table.tag] }),
	index('task_tags_tag_idx').on(table.tag)
]);

export const taskDependencies = pgTable('task_dependencies', {
	taskId: uuid('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
	dependsOnTaskId: uuid('depends_on_task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
}, (table) => [
	primaryKey({ columns: [table.taskId, table.dependsOnTaskId] }),
	index('task_dependencies_target_idx').on(table.dependsOnTaskId)
]);

export const noteFolders = pgTable('note_folders', {
	path: text('path').primaryKey(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

// Receipts deliberately survive task deletion, so delayed delivery cannot recreate a task.
export const whatsappMessages = pgTable('whatsapp_messages', {
	messageSid: text('message_sid').primaryKey(),
	reply: text('reply').notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

export const notes = pgTable('notes', {
	id: uuid('id').defaultRandom().primaryKey(),
	title: text('title').notNull(),
	body: jsonb('body').$type<Record<string, unknown>>().notNull().default({ type: 'doc', content: [{ type: 'paragraph' }] }),
	folderPath: text('folder_path').references(() => noteFolders.path, { onDelete: 'set null' }),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
}, (table) => [index('notes_folder_path_idx').on(table.folderPath)]);

export const preferences = pgTable('preferences', {
	id: uuid('id').defaultRandom().primaryKey(),
	// Null represents the shared workspace until account ownership is introduced.
	userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
	key: text('key').notNull(),
	value: jsonb('value').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
}, (table) => [
	index('preferences_user_id_idx').on(table.userId),
	index('preferences_key_idx').on(table.key)
]);

export const workoutTrackingModes = ['sets_reps_weight', 'timed_sets', 'distance', 'distance_duration'] as const;
export type WorkoutTrackingMode = (typeof workoutTrackingModes)[number];
export type WorkoutImageSnapshot = {
	id: string;
	blobPathname: string | null;
	externalUrl: string | null;
	altText: string | null;
	caption: string | null;
	source: string | null;
	license: string | null;
	attribution: string | null;
};

// PostgreSQL treats NaN as greater than Infinity; the upper bound rejects both.
const nonnegative = (name: string, column: AnyPgColumn) =>
	check(name, sql`${column} >= 0 and ${column} < 'Infinity'::double precision`);
const validTrackingMode = (name: string, column: AnyPgColumn) =>
	check(name, sql`${column} in ('sets_reps_weight', 'timed_sets', 'distance', 'distance_duration')`);
const owner = () => text('owner_id').notNull().references(() => authUser.id, { onDelete: 'cascade' });
const created = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
const updated = () => timestamp('updated_at', { withTimezone: true }).defaultNow().notNull();
const weightUnit = () => text('weight_unit').notNull().default('kg');
const distanceUnit = () => text('distance_unit').notNull().default('m');
const durationUnit = () => text('duration_unit').notNull().default('s');

export const exercises = pgTable('exercises', {
	id: uuid('id').defaultRandom().primaryKey(),
	ownerId: owner(),
	name: text('name').notNull(),
	aliases: text('aliases').array().notNull().default(sql`'{}'::text[]`),
	instructions: text('instructions'),
	cues: text('cues').array().notNull().default(sql`'{}'::text[]`),
	equipment: text('equipment').array().notNull().default(sql`'{}'::text[]`),
	category: text('category'),
	tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
	notes: text('notes'),
	trackingMode: text('tracking_mode', { enum: workoutTrackingModes }).notNull(),
	defaultSetCount: integer('default_set_count'),
	defaultReps: integer('default_reps'),
	defaultWeight: doublePrecision('default_weight'),
	defaultDurationSeconds: integer('default_duration_seconds'),
	defaultDistance: doublePrecision('default_distance'),
	weightUnit: weightUnit(),
	distanceUnit: distanceUnit(),
	durationUnit: durationUnit(),
	archivedAt: timestamp('archived_at', { withTimezone: true }),
	createdAt: created(),
	updatedAt: updated()
}, (table) => [
	unique('exercises_id_owner_unique').on(table.id, table.ownerId),
	index('exercises_owner_archive_name_idx').on(table.ownerId, table.archivedAt, table.name),
	validTrackingMode('exercises_tracking_mode_check', table.trackingMode),
	check('exercises_name_check', sql`length(trim(${table.name})) > 0`),
	nonnegative('exercises_default_set_count_check', table.defaultSetCount),
	nonnegative('exercises_default_reps_check', table.defaultReps),
	nonnegative('exercises_default_weight_check', table.defaultWeight),
	nonnegative('exercises_default_duration_check', table.defaultDurationSeconds),
	nonnegative('exercises_default_distance_check', table.defaultDistance)
]);

export const exerciseImages = pgTable('exercise_images', {
	id: uuid('id').defaultRandom().primaryKey(),
	ownerId: owner(),
	exerciseId: uuid('exercise_id').notNull(),
	position: integer('position').notNull(),
	blobPathname: text('blob_pathname'),
	externalUrl: text('external_url'),
	contentType: text('content_type'),
	byteSize: integer('byte_size'),
	altText: text('alt_text'),
	caption: text('caption'),
	source: text('source'),
	license: text('license'),
	attribution: text('attribution'),
	createdAt: created(),
	updatedAt: updated()
}, (table) => [
	foreignKey({ columns: [table.exerciseId, table.ownerId], foreignColumns: [exercises.id, exercises.ownerId], name: 'exercise_images_exercise_owner_fk' }).onDelete('cascade'),
	unique('exercise_images_exercise_position_unique').on(table.exerciseId, table.position),
	index('exercise_images_owner_idx').on(table.ownerId),
	check('exercise_images_source_check', sql`(${table.blobPathname} is not null and length(trim(${table.blobPathname})) > 0 and ${table.externalUrl} is null) or (${table.externalUrl} is not null and length(trim(${table.externalUrl})) > 0 and ${table.blobPathname} is null)`),
	nonnegative('exercise_images_position_check', table.position),
	nonnegative('exercise_images_byte_size_check', table.byteSize)
]);

export const workoutTemplates = pgTable('workout_templates', {
	id: uuid('id').defaultRandom().primaryKey(),
	ownerId: owner(),
	name: text('name').notNull(),
	notes: text('notes'),
	archivedAt: timestamp('archived_at', { withTimezone: true }),
	createdAt: created(),
	updatedAt: updated()
}, (table) => [
	unique('workout_templates_id_owner_unique').on(table.id, table.ownerId),
	index('workout_templates_owner_archive_idx').on(table.ownerId, table.archivedAt),
	check('workout_templates_name_check', sql`length(trim(${table.name})) > 0`)
]);

export const workoutTemplateItems = pgTable('workout_template_items', {
	id: uuid('id').defaultRandom().primaryKey(),
	ownerId: owner(),
	templateId: uuid('template_id').notNull(),
	exerciseId: uuid('exercise_id').notNull(),
	position: integer('position').notNull(),
	exerciseName: text('exercise_name').notNull(),
	exerciseInstructions: text('exercise_instructions'),
	exerciseImages: jsonb('exercise_images').$type<WorkoutImageSnapshot[]>().notNull().default([]),
	trackingMode: text('tracking_mode', { enum: workoutTrackingModes }).notNull(),
	plannedDistance: doublePrecision('planned_distance'),
	plannedDurationSeconds: integer('planned_duration_seconds'),
	weightUnit: weightUnit(),
	distanceUnit: distanceUnit(),
	durationUnit: durationUnit(),
	notes: text('notes'),
	createdAt: created(),
	updatedAt: updated()
}, (table) => [
	unique('workout_template_items_id_owner_unique').on(table.id, table.ownerId),
	unique('workout_template_items_position_unique').on(table.templateId, table.position),
	foreignKey({ columns: [table.templateId, table.ownerId], foreignColumns: [workoutTemplates.id, workoutTemplates.ownerId], name: 'workout_template_items_template_owner_fk' }).onDelete('cascade'),
	foreignKey({ columns: [table.exerciseId, table.ownerId], foreignColumns: [exercises.id, exercises.ownerId], name: 'workout_template_items_exercise_owner_fk' }).onDelete('no action'),
	index('workout_template_items_owner_idx').on(table.ownerId),
	validTrackingMode('workout_template_items_tracking_mode_check', table.trackingMode),
	nonnegative('workout_template_items_position_check', table.position),
	nonnegative('workout_template_items_distance_check', table.plannedDistance),
	nonnegative('workout_template_items_duration_check', table.plannedDurationSeconds)
]);

export const workoutTemplateSets = pgTable('workout_template_sets', {
	id: uuid('id').defaultRandom().primaryKey(),
	ownerId: owner(),
	templateItemId: uuid('template_item_id').notNull(),
	position: integer('position').notNull(),
	plannedReps: integer('planned_reps'),
	plannedWeight: doublePrecision('planned_weight'),
	plannedDurationSeconds: integer('planned_duration_seconds'),
	weightUnit: weightUnit(),
	durationUnit: durationUnit(),
	createdAt: created(),
	updatedAt: updated()
}, (table) => [
	unique('workout_template_sets_position_unique').on(table.templateItemId, table.position),
	foreignKey({ columns: [table.templateItemId, table.ownerId], foreignColumns: [workoutTemplateItems.id, workoutTemplateItems.ownerId], name: 'workout_template_sets_item_owner_fk' }).onDelete('cascade'),
	index('workout_template_sets_owner_idx').on(table.ownerId),
	nonnegative('workout_template_sets_position_check', table.position),
	nonnegative('workout_template_sets_reps_check', table.plannedReps),
	nonnegative('workout_template_sets_weight_check', table.plannedWeight),
	nonnegative('workout_template_sets_duration_check', table.plannedDurationSeconds)
]);

export const workouts = pgTable('workouts', {
	id: uuid('id').defaultRandom().primaryKey(),
	ownerId: owner(),
	sourceTemplateId: uuid('source_template_id'),
	status: text('status', { enum: ['active', 'completed', 'discarded'] }).notNull().default('active'),
	startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
	completedAt: timestamp('completed_at', { withTimezone: true }),
	discardedAt: timestamp('discarded_at', { withTimezone: true }),
	notes: text('notes'),
	createdAt: created(),
	updatedAt: updated()
}, (table) => [
	unique('workouts_id_owner_unique').on(table.id, table.ownerId),
	foreignKey({ columns: [table.sourceTemplateId, table.ownerId], foreignColumns: [workoutTemplates.id, workoutTemplates.ownerId], name: 'workouts_source_template_owner_fk' }).onDelete('no action'),
	index('workouts_owner_status_started_idx').on(table.ownerId, table.status, table.startedAt),
	check('workouts_status_check', sql`${table.status} in ('active', 'completed', 'discarded')`)
]);

export const workoutItems = pgTable('workout_items', {
	id: uuid('id').defaultRandom().primaryKey(),
	ownerId: owner(),
	workoutId: uuid('workout_id').notNull(),
	exerciseId: uuid('exercise_id').notNull(),
	position: integer('position').notNull(),
	exerciseName: text('exercise_name').notNull(),
	exerciseInstructions: text('exercise_instructions'),
	exerciseImages: jsonb('exercise_images').$type<WorkoutImageSnapshot[]>().notNull().default([]),
	trackingMode: text('tracking_mode', { enum: workoutTrackingModes }).notNull(),
	plannedDistance: doublePrecision('planned_distance'),
	plannedDurationSeconds: integer('planned_duration_seconds'),
	actualDistance: doublePrecision('actual_distance'),
	actualDurationSeconds: integer('actual_duration_seconds'),
	weightUnit: weightUnit(),
	distanceUnit: distanceUnit(),
	durationUnit: durationUnit(),
	completed: boolean('completed').notNull().default(false),
	completedAt: timestamp('completed_at', { withTimezone: true }),
	notes: text('notes'),
	createdAt: created(),
	updatedAt: updated()
}, (table) => [
	unique('workout_items_id_owner_unique').on(table.id, table.ownerId),
	unique('workout_items_position_unique').on(table.workoutId, table.position),
	foreignKey({ columns: [table.workoutId, table.ownerId], foreignColumns: [workouts.id, workouts.ownerId], name: 'workout_items_workout_owner_fk' }).onDelete('cascade'),
	foreignKey({ columns: [table.exerciseId, table.ownerId], foreignColumns: [exercises.id, exercises.ownerId], name: 'workout_items_exercise_owner_fk' }).onDelete('no action'),
	index('workout_items_owner_idx').on(table.ownerId),
	validTrackingMode('workout_items_tracking_mode_check', table.trackingMode),
	nonnegative('workout_items_position_check', table.position),
	nonnegative('workout_items_planned_distance_check', table.plannedDistance),
	nonnegative('workout_items_planned_duration_check', table.plannedDurationSeconds),
	nonnegative('workout_items_actual_distance_check', table.actualDistance),
	nonnegative('workout_items_actual_duration_check', table.actualDurationSeconds),
	check('workout_items_completion_check', sql`${table.completed} = (${table.completedAt} is not null)`)
]);

export const workoutSets = pgTable('workout_sets', {
	id: uuid('id').defaultRandom().primaryKey(),
	ownerId: owner(),
	workoutItemId: uuid('workout_item_id').notNull(),
	position: integer('position').notNull(),
	plannedReps: integer('planned_reps'),
	plannedWeight: doublePrecision('planned_weight'),
	plannedDurationSeconds: integer('planned_duration_seconds'),
	actualReps: integer('actual_reps'),
	actualWeight: doublePrecision('actual_weight'),
	actualDurationSeconds: integer('actual_duration_seconds'),
	weightUnit: weightUnit(),
	durationUnit: durationUnit(),
	completed: boolean('completed').notNull().default(false),
	completedAt: timestamp('completed_at', { withTimezone: true }),
	createdAt: created(),
	updatedAt: updated()
}, (table) => [
	unique('workout_sets_position_unique').on(table.workoutItemId, table.position),
	foreignKey({ columns: [table.workoutItemId, table.ownerId], foreignColumns: [workoutItems.id, workoutItems.ownerId], name: 'workout_sets_item_owner_fk' }).onDelete('cascade'),
	index('workout_sets_owner_idx').on(table.ownerId),
	nonnegative('workout_sets_position_check', table.position),
	nonnegative('workout_sets_planned_reps_check', table.plannedReps),
	nonnegative('workout_sets_planned_weight_check', table.plannedWeight),
	nonnegative('workout_sets_planned_duration_check', table.plannedDurationSeconds),
	nonnegative('workout_sets_actual_reps_check', table.actualReps),
	nonnegative('workout_sets_actual_weight_check', table.actualWeight),
	nonnegative('workout_sets_actual_duration_check', table.actualDurationSeconds),
	check('workout_sets_completion_check', sql`${table.completed} = (${table.completedAt} is not null)`)
]);
