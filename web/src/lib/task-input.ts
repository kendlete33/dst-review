export type Priority = 'P0' | 'P1' | 'P2' | 'P3';

/** Values the current view contributes when the typed input stays silent about them. */
export type QuickTaskDefaults = {
	project?: string;
	dueDate?: string;
	/** Added unless the input already names one of `tagChoices`: typing #home in the work context means home, not both. */
	tag?: string;
	tagChoices?: readonly string[];
};

export type QuickTask = {
	summary: string;
	project: string;
	tags: string[];
	priority: Priority;
	dueDate: string;
	error?: string;
};

function dayOffset(day: string, offset: number) {
	const date = new Date(`${day}T00:00:00.000Z`);
	date.setUTCDate(date.getUTCDate() + offset);
	return date.toISOString().slice(0, 10);
}

export function validDate(value: string) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T00:00:00.000Z`);
	return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function parseQuickTask(input: string, today = new Date().toISOString().slice(0, 10), defaults: QuickTaskDefaults = {}): QuickTask {
	const parts = input.match(/@"[^"]+"|\S+/g) ?? [];
	const summary: string[] = [];
	const tags: string[] = [];
	let project = '';
	let priority: Priority = 'P2';
	let dueDate = '';
	let error: string | undefined;
	// Tracked separately from the values: typing @inbox or due:none means "no project/date",
	// which has to beat the view's default rather than look like an unanswered field.
	let projectGiven = false;
	let dueGiven = false;

	for (const part of parts) {
		if (/^@"[^"]+"$/.test(part)) {
			project = part.slice(2, -1);
			projectGiven = true;
		} else if (/^@[\w.-]+$/.test(part)) {
			const name = part.slice(1);
			project = name.toLowerCase() === 'inbox' ? '' : name;
			projectGiven = true;
		} else if (/^#[\w-]+$/.test(part)) {
			const tag = part.slice(1).toLowerCase();
			if (!tags.includes(tag)) tags.push(tag);
		} else if (/^P[0-3]$/i.test(part)) {
			priority = part.toUpperCase() as Priority;
		} else if (/^due:/i.test(part)) {
			const value = part.slice(4).toLowerCase();
			dueGiven = true;
			if (value === 'today') dueDate = today;
			else if (value === 'tomorrow') dueDate = dayOffset(today, 1);
			else if (value === 'none' || value === 'never') dueDate = '';
			else if (validDate(value)) dueDate = value;
			else { dueGiven = false; error = 'Use due:YYYY-MM-DD, due:today, due:tomorrow, or due:none.'; }
		} else {
			summary.push(part);
		}
	}

	if (!projectGiven && defaults.project) project = defaults.project;
	if (!dueGiven && defaults.dueDate) dueDate = defaults.dueDate;
	const choices: readonly (string | undefined)[] = defaults.tagChoices ?? [defaults.tag];
	if (defaults.tag && !tags.some((tag) => choices.includes(tag))) tags.push(defaults.tag);

	return { summary: summary.join(' ').trim(), project, tags, priority, dueDate, error };
}

export function parseTags(input: string) {
	return [...new Set(input.split(/[\s,]+/).map((tag) => tag.replace(/^#/, '').trim().toLowerCase()).filter(Boolean))];
}
