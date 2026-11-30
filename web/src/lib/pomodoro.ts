const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
export const MAX_DURATION = 99 * HOUR + 99 * MINUTE + 99 * SECOND;
export const DEFAULT_DURATION = 25 * MINUTE;
export const PRESETS = [5, 15, 25, 50] as const;

export interface PomodoroState {
	durationMs: number;
	remainingMs: number;
	running: boolean;
	endAt: number | null;
	completed: boolean;
}

export function parseDuration(value: string): number | null {
	const parts = value.trim().split(':');
	if (!value.trim() || parts.length > 3 || parts.some((part) => !/^\d{1,2}$/.test(part))) return null;
	const numbers = parts.map(Number);
	if (numbers.some((number) => number > 99)) return null;
	const [hours, minutes, seconds] = parts.length === 3 ? numbers : parts.length === 2 ? [0, ...numbers] : [0, numbers[0], 0];
	const duration = hours * HOUR + minutes * MINUTE + seconds * SECOND;
	return duration > 0 && duration <= MAX_DURATION ? duration : null;
}

export function formatDuration(milliseconds: number): string {
	const totalSeconds = Math.max(0, Math.ceil(milliseconds / SECOND));
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Display clock: MM:SS below an hour, H:MM:SS above it. Keeps the readout from reading 00:25:00. */
export function formatClock(milliseconds: number): string {
	const [hours, minutes, seconds] = formatDuration(milliseconds).split(':');
	return hours === '00' ? `${minutes}:${seconds}` : `${Number(hours)}:${minutes}:${seconds}`;
}

export function formatDurationInput(milliseconds: number): string {
	if (milliseconds === MAX_DURATION) return '99:99:99';
	return formatDuration(milliseconds);
}

export function remainingDuration(state: PomodoroState, now = Date.now()): number {
	return state.running && state.endAt ? Math.max(0, state.endAt - now) : Math.max(0, state.remainingMs);
}

export function restoreTimer(value: unknown, now = Date.now()): PomodoroState {
	const fallback: PomodoroState = { durationMs: DEFAULT_DURATION, remainingMs: DEFAULT_DURATION, running: false, endAt: null, completed: false };
	if (!value || typeof value !== 'object') return fallback;
	const saved = value as Partial<PomodoroState>;
	if (!Number.isFinite(saved.durationMs) || !saved.durationMs || saved.durationMs > MAX_DURATION) return fallback;
	const durationMs = saved.durationMs;
	if (saved.running && Number.isFinite(saved.endAt)) {
		const remainingMs = Math.max(0, saved.endAt! - now);
		return { durationMs, remainingMs, running: remainingMs > 0, endAt: remainingMs > 0 ? saved.endAt! : null, completed: remainingMs === 0 };
	}
	const remainingMs = Number.isFinite(saved.remainingMs) ? Math.min(durationMs, Math.max(0, saved.remainingMs!)) : durationMs;
	return { durationMs, remainingMs, running: false, endAt: null, completed: Boolean(saved.completed && remainingMs === 0) };
}
