import { formatClock, remainingDuration, restoreTimer, type PomodoroState } from './pomodoro';

const STORAGE_KEY = 'dstask-pomo-v1';
const PREFS_KEY = 'dstask-pomo-prefs-v1';
/** Matches the countdown this module prepends, so the tab title survives navigation. */
const TITLE_PREFIX = /^\d{1,2}:\d{2}(?::\d{2})? · /;

interface Preferences {
	float: boolean;
	notify: boolean;
}

function readJson(key: string): unknown {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null');
	} catch {
		return null; // Storage can be unavailable in private browsing.
	}
}

function writeJson(key: string, value: unknown) {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		/* Storage can be unavailable in private browsing. */
	}
}

export function notificationsSupported(): boolean {
	return typeof Notification !== 'undefined';
}

export function notificationsBlocked(): boolean {
	return notificationsSupported() && Notification.permission === 'denied';
}

/**
 * One timer shared by every view. The page header and the floating window both read this
 * instance, so they can never disagree about the clock.
 */
class Pomodoro {
	timer: PomodoroState = $state(restoreTimer(null));
	now = $state(Date.now());
	/** Open a floating window when a session starts. Only honoured where the browser supports it. */
	preferFloat = $state(true);
	/** Raise a notification when the session ends. Mirrors the granted browser permission. */
	notify = $state(false);
	/** True while the timer is showing in a floating window rather than in the page. */
	floating = $state(false);

	remaining = $derived(remainingDuration(this.timer, this.now));
	clock = $derived(formatClock(this.remaining));
	progress = $derived(this.timer.durationMs ? Math.max(0, Math.min(1, this.remaining / this.timer.durationMs)) : 0);
	minutes = $derived(Math.round(this.timer.durationMs / 60_000));
	/** A session is under way when it is running, finished, or paused part-way through. */
	active = $derived(this.timer.running || this.timer.completed || this.remaining < this.timer.durationMs);

	#clients = 0;
	#loaded = false;
	#tick: ReturnType<typeof setInterval> | undefined;

	/** Call from onMount. The clock ticks while at least one view is mounted; the returned function releases it. */
	connect(): () => void {
		if (!this.#loaded) {
			this.timer = restoreTimer(readJson(STORAGE_KEY));
			const preferences = readJson(PREFS_KEY) as Partial<Preferences> | null;
			this.preferFloat = preferences?.float !== false;
			this.notify = Boolean(preferences?.notify) && notificationsSupported() && Notification.permission === 'granted';
			this.#loaded = true;
		}
		if (this.#clients === 0) this.now = Date.now();
		this.#clients += 1;
		this.#syncTick();
		return () => {
			this.#clients = Math.max(0, this.#clients - 1);
			this.#syncTick();
		};
	}

	setDuration(durationMs: number) {
		this.timer = { durationMs, remainingMs: durationMs, running: false, endAt: null, completed: false };
		this.#save();
	}

	start() {
		const remainingMs = this.timer.completed || this.remaining <= 0 ? this.timer.durationMs : this.remaining;
		this.now = Date.now();
		this.timer = { ...this.timer, remainingMs, running: true, endAt: this.now + remainingMs, completed: false };
		this.#save();
	}

	pause() {
		this.timer = { ...this.timer, remainingMs: this.remaining, running: false, endAt: null };
		this.#save();
	}

	toggle() {
		if (this.timer.running) this.pause();
		else this.start();
	}

	reset() {
		this.timer = { durationMs: this.timer.durationMs, remainingMs: this.timer.durationMs, running: false, endAt: null, completed: false };
		this.#save();
	}

	setPreferFloat(value: boolean) {
		this.preferFloat = value;
		this.#savePreferences();
	}

	/** Asks the browser the first time it is switched on. Returns whether notifications are actually available. */
	async setNotify(value: boolean): Promise<boolean> {
		if (!value || !notificationsSupported()) {
			this.notify = false;
			this.#savePreferences();
			return !value;
		}
		let permission = Notification.permission;
		if (permission === 'default') {
			try {
				permission = await Notification.requestPermission();
			} catch {
				permission = 'denied';
			}
		}
		this.notify = permission === 'granted';
		this.#savePreferences();
		return this.notify;
	}

	#advance() {
		this.now = Date.now();
		if (this.timer.running && remainingDuration(this.timer, this.now) === 0) this.#finish();
		else this.#syncTitle();
	}

	/**
	 * Runs whenever a view is mounted or a session is under way. The second case matters: it keeps
	 * the tab-title countdown and the end-of-session notification alive after navigating to a page
	 * that has no timer on it.
	 */
	#syncTick() {
		const wanted = this.#clients > 0 || this.timer.running;
		if (wanted && !this.#tick) this.#tick = setInterval(() => this.#advance(), 1000);
		else if (!wanted && this.#tick) {
			clearInterval(this.#tick);
			this.#tick = undefined;
		}
	}

	#finish() {
		this.timer = { ...this.timer, remainingMs: 0, running: false, endAt: null, completed: true };
		this.#save();
		if (!this.notify || !notificationsSupported() || Notification.permission !== 'granted') return;
		try {
			new Notification('Focus session complete', {
				body: `${this.minutes} ${this.minutes === 1 ? 'minute' : 'minutes'} done.`,
				icon: '/favicon.svg',
				tag: 'dstask-pomodoro'
			});
		} catch {
			/* Notifications can still be refused by the operating system. */
		}
	}

	#save() {
		writeJson(STORAGE_KEY, this.timer);
		this.#syncTitle();
		this.#syncTick();
	}

	#savePreferences() {
		writeJson(PREFS_KEY, { float: this.preferFloat, notify: this.notify } satisfies Preferences);
	}

	/** Re-reads the title each tick so a SvelteKit navigation cannot strand a stale countdown. */
	#syncTitle() {
		if (typeof document === 'undefined') return;
		const base = document.title.replace(TITLE_PREFIX, '');
		document.title = this.timer.running ? `${this.clock} · ${base}` : base;
	}
}

export const pomodoro = new Pomodoro();
