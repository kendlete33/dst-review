import { z } from 'zod';
import { workoutTrackingModes } from './db/schema';

const nullableText = (max: number) => z.string().trim().max(max).nullable().optional().transform((value) => value || null);
const labels = z.array(z.string().trim().min(1).max(100)).max(50).default([]).transform((values) => [...new Set(values)]);
const amount = (max: number) => z.number().finite().min(0).max(max).nullable().optional().transform((value) => value ?? null);
const whole = (max: number) => z.number().finite().int().min(0).max(max).nullable().optional().transform((value) => value ?? null);
const reps = whole(100_000);
const weight = amount(100_000);
const duration = whole(31_536_000);
const distance = amount(1_000_000_000);
const id = z.string().uuid();
export const trackingModeSchema = z.enum(workoutTrackingModes);
const units = { weightUnit: z.literal('kg').default('kg'), distanceUnit: z.literal('m').default('m'), durationUnit: z.literal('s').default('s') };

export const externalExerciseImageSchema = z.strictObject({
	externalUrl: z.string().trim().max(2048).url().refine((value) => { try { return new URL(value).protocol === 'https:'; } catch { return false; } }, 'Use an HTTPS image URL.'),
	altText: nullableText(500), caption: nullableText(2000), source: nullableText(2000),
	license: nullableText(2000), attribution: nullableText(2000)
});

export const exerciseCreateSchema = z.strictObject({
	name: z.string().trim().min(1, 'Add an exercise name.').max(200),
	trackingMode: trackingModeSchema,
	aliases: labels, instructions: nullableText(10_000), cues: labels, equipment: labels,
	category: nullableText(100), tags: labels, notes: nullableText(10_000),
	defaultSetCount: whole(100), defaultReps: reps, defaultWeight: weight,
	defaultDurationSeconds: duration, defaultDistance: distance, ...units,
	// Private Blob paths are registered only by the authorized media flow, never from arbitrary form input.
	images: z.array(externalExerciseImageSchema).max(20).default([])
}).superRefine((value, context) => {
	const invalid = (field: keyof typeof value) => {
		if (value[field] !== null) context.addIssue({ code: 'custom', path: [field], message: 'This target does not apply to the selected tracking mode.' });
	};
	if (value.trackingMode !== 'sets_reps_weight') { invalid('defaultReps'); invalid('defaultWeight'); }
	if (value.trackingMode === 'sets_reps_weight') invalid('defaultDurationSeconds');
	if (value.trackingMode === 'sets_reps_weight' || value.trackingMode === 'timed_sets') invalid('defaultDistance');
	if (value.trackingMode === 'distance' || value.trackingMode === 'distance_duration') invalid('defaultSetCount');
	if (value.trackingMode === 'distance') invalid('defaultDurationSeconds');
});

const plannedSetSchema = z.strictObject({
	id: id.optional(), plannedReps: reps, plannedWeight: weight, plannedDurationSeconds: duration,
	weightUnit: units.weightUnit, durationUnit: units.durationUnit
});
export const workoutPlanItemSchema = z.strictObject({
	id: id.optional(), exerciseId: id, trackingMode: trackingModeSchema,
	plannedDistance: distance, plannedDurationSeconds: duration, ...units,
	notes: nullableText(10_000), sets: z.array(plannedSetSchema).max(100).default([])
}).superRefine((value, context) => {
	const issue = (path: (string | number)[], message: string) => context.addIssue({ code: 'custom', path, message });
	if (value.trackingMode === 'sets_reps_weight' || value.trackingMode === 'timed_sets') {
		if (value.plannedDistance !== null) issue(['plannedDistance'], 'Set-based exercises cannot have an activity distance.');
		if (value.plannedDurationSeconds !== null) issue(['plannedDurationSeconds'], 'Put each duration on its timed set.');
		value.sets.forEach((set, index) => {
			if (value.trackingMode === 'sets_reps_weight' && set.plannedDurationSeconds !== null) issue(['sets', index, 'plannedDurationSeconds'], 'Strength sets use reps and weight.');
			if (value.trackingMode === 'timed_sets') {
				if (set.plannedReps !== null) issue(['sets', index, 'plannedReps'], 'Timed sets use duration.');
				if (set.plannedWeight !== null) issue(['sets', index, 'plannedWeight'], 'Timed sets use duration.');
			}
		});
	} else {
		if (value.sets.length) issue(['sets'], 'Distance exercises use one activity entry rather than sets.');
		if (value.trackingMode === 'distance' && value.plannedDurationSeconds !== null) issue(['plannedDurationSeconds'], 'This mode records distance only.');
	}
	const setIds = value.sets.flatMap((set) => set.id ? [set.id] : []);
	if (new Set(setIds).size !== setIds.length) issue(['sets'], 'Each set ID must occur only once.');
});

export const workoutPlanSchema = z.strictObject({
	name: z.string().trim().min(1).max(200).optional(), notes: nullableText(10_000),
	items: z.array(workoutPlanItemSchema).max(100).default([])
}).superRefine((value, context) => {
	const ids = value.items.flatMap((item) => item.id ? [item.id] : []);
	if (new Set(ids).size !== ids.length) context.addIssue({ code: 'custom', path: ['items'], message: 'Each item ID must occur only once.' });
	if (value.items.reduce((total, item) => total + item.sets.length, 0) > 1000) context.addIssue({ code: 'custom', path: ['items'], message: 'Use up to 1,000 sets per plan.' });
	const setIds = value.items.flatMap((item) => item.sets.flatMap((set) => set.id ? [set.id] : []));
	if (new Set(setIds).size !== setIds.length) context.addIssue({ code: 'custom', path: ['items'], message: 'Each set ID must occur only once in a plan.' });
});

// Preserve omitted vs explicitly blank values: omitted values can prefill from the plan.
const actualReps = z.number().finite().int().min(0).max(100_000).nullable().optional();
const actualWeight = z.number().finite().min(0).max(100_000).nullable().optional();
const actualDurationSeconds = z.number().finite().int().min(0).max(31_536_000).nullable().optional();
const actualDistance = z.number().finite().min(0).max(1_000_000_000).nullable().optional();
export const actualSetSchema = z.strictObject({ actualReps, actualWeight, actualDurationSeconds });
export const actualActivitySchema = z.strictObject({ actualDistance, actualDurationSeconds });
export type ExerciseCreateInput = z.infer<typeof exerciseCreateSchema>;
export type WorkoutPlanInput = z.infer<typeof workoutPlanSchema>;
export type WorkoutPlanItemInput = z.infer<typeof workoutPlanItemSchema>;
export type ActualSetInput = z.infer<typeof actualSetSchema>;
export type ActualActivityInput = z.infer<typeof actualActivitySchema>;

export function parseExerciseCreate(input: unknown) { return exerciseCreateSchema.safeParse(input); }
export function parseWorkoutPlan(input: unknown) { return workoutPlanSchema.safeParse(input); }
export function parseActualSet(input: unknown) { return actualSetSchema.safeParse(input); }
export function parseActualActivity(input: unknown) { return actualActivitySchema.safeParse(input); }
