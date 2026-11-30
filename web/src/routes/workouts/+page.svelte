<script lang="ts">
	import { enhance } from '$app/forms';
	import { onDestroy, onMount } from 'svelte';
	import type { PageData, ActionData } from './$types';
	import type { WorkoutDetail, WorkoutItem } from '$lib/server/workout-store';
	import type { WorkoutTemplate } from '$lib/server/template-store';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let starting = $state(false);
	let startingId = $state<string | null>(null);
	let timeZone = $state('UTC');
	let now = $state(Date.now());
	let timerInterval: ReturnType<typeof setInterval> | undefined;

	onMount(() => {
		timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		timerInterval = setInterval(() => {
			now = Date.now();
		}, 1000);
	});

	onDestroy(() => {
		if (timerInterval) clearInterval(timerInterval);
	});

	function date(value: Date | string) {
		return new Date(value).toLocaleString('en-GB', {
			day: 'numeric',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			timeZone,
			timeZoneName: 'short'
		});
	}

	function shortDate(value: Date | string) {
		return new Date(value).toLocaleString('en-GB', {
			day: 'numeric',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit',
			timeZone
		});
	}

	function formatElapsed(startedAt: Date | string): string {
		const diff = Math.max(0, now - new Date(startedAt).getTime());
		const totalSeconds = Math.floor(diff / 1000);
		const hours = Math.floor(totalSeconds / 3600);
		const minutes = Math.floor((totalSeconds % 3600) / 60);
		const seconds = totalSeconds % 60;
		const pad = (n: number) => String(n).padStart(2, '0');
		return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
	}

	function getDuration(startedAt: Date | string, completedAt: Date | string | null): string {
		if (!completedAt) return '';
		const diffMs = new Date(completedAt).getTime() - new Date(startedAt).getTime();
		const mins = Math.max(1, Math.round(diffMs / (1000 * 60)));
		if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'}`;
		const hrs = Math.floor(mins / 60);
		const remMins = mins % 60;
		return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
	}

	function getWorkoutTitle(workout: WorkoutDetail, templates: WorkoutTemplate[]): string {
		if (workout.sourceTemplateId) {
			const matched = templates.find((t) => t.id === workout.sourceTemplateId);
			if (matched?.name) return matched.name;
		}
		const d = new Date(workout.startedAt);
		const day = d.toLocaleDateString('en-GB', { weekday: 'long', timeZone });
		const hour = d.getHours();
		const timeOfDay = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
		return `${day} ${timeOfDay} Session`;
	}

	function getWorkoutSetStats(workout: WorkoutDetail) {
		let completedSets = 0;
		let totalSets = 0;
		let completedReps = 0;
		for (const item of workout.items) {
			for (const set of item.sets) {
				totalSets += 1;
				if (set.completed) {
					completedSets += 1;
					if (set.actualReps != null) completedReps += set.actualReps;
				}
			}
		}
		return { completedSets, totalSets, completedReps };
	}

	// Derived metrics for telemetry bar
	const totalRecentSets = $derived.by(() => {
		return data.recent.reduce((acc, session) => acc + getWorkoutSetStats(session).completedSets, 0);
	});

	const restHours = $derived.by(() => {
		if (!data.recent.length || !data.recent[0].completedAt) return null;
		const diffMs = Math.max(0, now - new Date(data.recent[0].completedAt).getTime());
		return Math.round(diffMs / (1000 * 60 * 60));
	});
</script>

<svelte:head>
	<title>Workouts · dst</title>
</svelte:head>

<div class="k-page">
	<!-- Page Header -->
	<header class="k-header">
		<div>
			<div class="k-kicker">ATHLETIC TELEMETRY</div>
			<h1>Your workouts</h1>
			<p>Start with a plan, or build your session as you go.</p>
		</div>
	</header>

	{#if form?.message}
		<p class="notice notice-error" role="alert">{form.message}</p>
	{/if}

	<!-- Telemetry Status Strip -->
	<section class="k-telemetry-bar" aria-label="Training Telemetry">
		<div class="k-stat-tile">
			<span class="k-stat-label">Last 7 Days</span>
			<span class="k-stat-val">{data.workoutsLast7Days} <span>COMPLETED</span></span>
		</div>
		<div class="k-stat-tile">
			<span class="k-stat-label">Recent Volume</span>
			<span class="k-stat-val">{totalRecentSets} <span>SETS</span></span>
		</div>
		<div class="k-stat-tile">
			<span class="k-stat-label">Rest Status</span>
			<span class="k-stat-val">{restHours != null ? `${restHours} ` : 'READY'}<span>{restHours != null ? 'HRS' : ''}</span></span>
		</div>
	</section>

	<!-- In Progress Workouts -->
	{#if data.active.length}
		<section class="k-section" aria-labelledby="resume-heading">
			<div class="k-section-head">
				<h2 id="resume-heading">In progress</h2>
				{#if data.active.length > 1}
					<a href="/history?status=active" class="k-text-link">All unfinished workouts ({data.active.length})</a>
				{/if}
			</div>

			<div class="k-active-stack">
				{#each data.active as workout (workout.id)}
					{@const stats = getWorkoutSetStats(workout)}
					{@const title = getWorkoutTitle(workout, data.templates)}
					<div class="k-active-banner">
						<div class="k-active-header">
							<span class="k-active-pill">
								<span class="k-pulse-dot"></span>
								SESSION IN PROGRESS
							</span>
							<time class="k-active-stamp" datetime={new Date(workout.startedAt).toISOString()}>
								{shortDate(workout.startedAt)}
							</time>
						</div>

						<h3 class="k-active-title">{title}</h3>
						<p class="k-active-meta">
							{#if workout.items.length}
								{workout.items.length} exercise{workout.items.length === 1 ? '' : 's'} · {stats.completedSets} of {stats.totalSets} planned sets completed
							{:else}
								No exercises added yet · Ready for workout input
							{/if}
						</p>

						<div class="k-active-footer">
							<div class="k-timer-group">
								<span class="k-timer-label">Elapsed Time</span>
								<div class="k-timer-digits">{formatElapsed(workout.startedAt)}</div>
							</div>
							<a class="k-btn-resume" href={`/${workout.id}`}>
								<span>Resume workout</span>
								<span aria-hidden="true">▶</span>
							</a>
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<!-- Start a Workout: Quick Launch Grid -->
	<section id="start-workout" class="k-section" aria-labelledby="start-heading">
		<div class="k-section-head">
			<h2 id="start-heading">Quick launch</h2>
			<a href="/templates" class="k-text-link">Browse all templates →</a>
		</div>

		<div class="k-launch-grid">
			<!-- Blank session card -->
			<div class="k-launch-card blank-card">
				<div>
					<span class="k-card-tag">EMPTY SLATE</span>
					<h3 class="k-card-name">Blank Session</h3>
					<p class="k-card-sub">Build freestyle exercises and sets as you train.</p>
				</div>
				<form
					method="POST"
					action="?/blank"
					use:enhance={() => {
						starting = true;
						startingId = 'blank';
						return async ({ update }) => {
							try {
								await update();
							} finally {
								starting = false;
								startingId = null;
							}
						};
					}}
				>
					<button class="k-btn-card-action" type="submit" disabled={starting}>
						<span>{starting && startingId === 'blank' ? 'Starting…' : 'Start empty'}</span>
						<span class="k-card-icon">+</span>
					</button>
				</form>
			</div>

			<!-- Template Cards -->
			{#if data.templates.length}
				{#each data.templates as template (template.id)}
					<div class="k-launch-card">
						<div>
							<span class="k-card-tag volt">TEMPLATE</span>
							<h3 class="k-card-name">{template.name}</h3>
							<p class="k-card-sub">{template.notes ? template.notes : 'Saved training split'}</p>
						</div>
						<form
							method="POST"
							action="?/start"
							use:enhance={() => {
								starting = true;
								startingId = template.id;
								return async ({ update }) => {
									try {
										await update();
									} finally {
										starting = false;
										startingId = null;
									}
								};
							}}
						>
							<input type="hidden" name="templateId" value={template.id} />
							<button class="k-btn-card-action volt" type="submit" disabled={starting}>
								<span>{starting && startingId === template.id ? 'Starting…' : 'Load split'}</span>
								<span class="k-card-icon">⚡</span>
							</button>
						</form>
					</div>
				{/each}
			{:else}
				<div class="k-launch-card empty-templates-card">
					<div>
						<span class="k-card-tag">CUSTOM SPLIT</span>
						<h3 class="k-card-name">Create a Template</h3>
						<p class="k-card-sub">Save reusable plans with exercises, rep targets, and rest intervals.</p>
					</div>
					<a class="k-btn-card-action" href="/templates/new">
						<span>New template</span>
						<span class="k-card-icon">→</span>
					</a>
				</div>
			{/if}
		</div>
	</section>

	<!-- Recent Sessions Telemetry Feed -->
	<section class="k-section" aria-labelledby="recent-heading">
		<div class="k-section-head">
			<h2 id="recent-heading">Recent sessions</h2>
			<a href="/history" class="k-text-link">Full history →</a>
		</div>

		{#if data.recent.length}
			<div class="k-recent-list">
				{#each data.recent as workout (workout.id)}
					{@const stats = getWorkoutSetStats(workout)}
					{@const title = getWorkoutTitle(workout, data.templates)}
					{@const duration = getDuration(workout.startedAt, workout.completedAt)}
					<div class="k-recent-item">
						<div class="k-recent-left">
							<div class="k-recent-badge" aria-hidden="true">🏋️</div>
							<div>
								<h3 class="k-recent-name">
									<a href={`/${workout.id}`}>{title}</a>
								</h3>
								<div class="k-recent-date">
									<time datetime={new Date(workout.startedAt).toISOString()}>{shortDate(workout.startedAt)}</time>
									{#if duration}
										<span class="k-sep">·</span>
										<span>{duration}</span>
									{/if}
								</div>
							</div>
						</div>

						<div class="k-recent-right">
							<div class="k-recent-stat">
								<span class="k-recent-stat-num">{stats.completedSets} sets</span>
								{#if stats.completedReps > 0}
									<span class="k-recent-stat-sub">· {stats.completedReps} reps</span>
								{/if}
							</div>
							<a class="k-text-action" href={`/${workout.id}`}>Results →</a>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<div class="k-empty-state">
				<h3>No completed sessions recorded yet</h3>
				<p>Finish your first workout to see your telemetry log, completion times, and set volume recorded here.</p>
			</div>
		{/if}
	</section>

	<!-- Exercise Directory Prompt -->
	<aside class="k-directory-strip">
		<div class="k-dir-info">
			<h3>Exercise Catalog</h3>
			<p>Manage movements, instructional cues, and default training modes.</p>
		</div>
		<div class="k-dir-actions">
			<a class="k-btn-ghost" href="/exercises">Browse exercises</a>
			<a class="k-btn-ghost volt" href="/exercises/new">+ New exercise</a>
		</div>
	</aside>
</div>

<style>
	.k-page {
		display: flex;
		flex-direction: column;
		gap: 28px;
	}

	/* Header */
	.k-header {
		margin-bottom: 4px;
	}
	.k-kicker {
		font-family: 'JetBrains Mono', monospace;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 1.5px;
		color: var(--k-volt);
		margin-bottom: 6px;
	}
	.k-header h1 {
		font-family: 'Chakra Petch', sans-serif;
		font-size: clamp(1.8rem, 4vw, 2.3rem);
		font-weight: 700;
		letter-spacing: 0.5px;
		color: #fff;
		margin: 0 0 4px;
		text-transform: uppercase;
	}
	.k-header p {
		color: var(--k-muted);
		font-size: 13px;
		margin: 0;
	}

	/* Telemetry Strip */
	.k-telemetry-bar {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 12px;
		background: var(--k-surface);
		border: 1px solid var(--k-border);
		border-radius: 10px;
		padding: 14px 18px;
	}
	.k-stat-tile {
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.k-stat-label {
		font-size: 10px;
		text-transform: uppercase;
		letter-spacing: 1px;
		color: var(--k-muted);
		font-family: 'JetBrains Mono', monospace;
		font-weight: 600;
	}
	.k-stat-val {
		font-size: 18px;
		font-weight: 700;
		font-family: 'Chakra Petch', sans-serif;
		color: #fff;
		letter-spacing: 0.5px;
	}
	.k-stat-val span {
		font-size: 11px;
		color: var(--k-volt);
		margin-left: 3px;
		font-weight: 700;
	}

	/* Section Headings */
	.k-section {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.k-section-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.k-section-head h2 {
		font-family: 'Chakra Petch', sans-serif;
		font-size: 14px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 1.2px;
		color: #fff;
		margin: 0;
	}
	.k-text-link {
		font-size: 12px;
		color: var(--k-muted);
		text-decoration: none;
		font-family: 'JetBrains Mono', monospace;
		transition: color 0.15s ease;
	}
	.k-text-link:hover {
		color: var(--k-volt);
	}

	/* Active Session Card (Updated Kinetic Obsidian: symmetric 12px, top specular line, glow) */
	.k-active-stack {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.k-active-banner {
		background: radial-gradient(circle at 85% 15%, rgba(214, 255, 56, 0.08) 0%, transparent 55%),
			linear-gradient(135deg, #18202b 0%, #10141a 100%);
		border: 1px solid rgba(214, 255, 56, 0.28);
		border-radius: 12px;
		padding: 20px 22px;
		position: relative;
		overflow: hidden;
		box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45), 0 0 24px -4px rgba(214, 255, 56, 0.12);
	}
	.k-active-banner::before {
		content: '';
		position: absolute;
		top: 0;
		left: 15%;
		right: 15%;
		height: 1px;
		background: linear-gradient(90deg, transparent, var(--k-volt), transparent);
		opacity: 0.75;
	}
	.k-active-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 10px;
	}
	.k-active-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 10px;
		font-weight: 700;
		font-family: 'JetBrains Mono', monospace;
		color: var(--k-volt);
		background: rgba(214, 255, 56, 0.1);
		padding: 3px 9px;
		border-radius: 4px;
		letter-spacing: 0.5px;
	}
	.k-pulse-dot {
		width: 6px;
		height: 6px;
		background: var(--k-volt);
		border-radius: 50%;
		box-shadow: 0 0 8px var(--k-volt);
		animation: k-pulse 1.8s infinite;
	}
	@keyframes k-pulse {
		0%, 100% { opacity: 1; transform: scale(1); }
		50% { opacity: 0.35; transform: scale(0.85); }
	}
	.k-active-stamp {
		font-family: 'JetBrains Mono', monospace;
		font-size: 11px;
		color: var(--k-muted);
	}
	.k-active-title {
		font-family: 'Chakra Petch', sans-serif;
		font-size: 19px;
		font-weight: 700;
		color: #fff;
		margin: 0 0 4px;
	}
	.k-active-meta {
		font-size: 12px;
		color: var(--k-muted);
		margin: 0;
		font-family: 'Inter', sans-serif;
	}
	.k-active-footer {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		margin-top: 18px;
		padding-top: 16px;
		border-top: 1px solid rgba(255, 255, 255, 0.08);
	}
	.k-timer-group {
		display: flex;
		flex-direction: column;
	}
	.k-timer-label {
		font-size: 10px;
		text-transform: uppercase;
		letter-spacing: 1px;
		color: var(--k-muted);
		font-family: 'JetBrains Mono', monospace;
	}
	.k-timer-digits {
		font-family: 'JetBrains Mono', monospace;
		font-size: 22px;
		font-weight: 700;
		color: #fff;
		letter-spacing: -0.5px;
	}
	.k-btn-resume {
		background: var(--k-volt);
		color: #0b0d10;
		font-family: 'Chakra Petch', sans-serif;
		font-weight: 700;
		font-size: 13px;
		letter-spacing: 0.5px;
		text-transform: uppercase;
		padding: 10px 20px;
		border-radius: 8px;
		text-decoration: none;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		box-shadow: 0 0 14px var(--k-volt-glow);
		transition: all 0.15s ease;
	}
	.k-btn-resume:hover {
		background: #e2ff62;
		transform: translateY(-1px);
	}

	/* Launch Grid */
	.k-launch-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 14px;
	}
	.k-launch-card {
		background: var(--k-surface);
		border: 1px solid var(--k-border);
		border-radius: 10px;
		padding: 18px;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		min-height: 140px;
		transition: all 0.15s ease;
	}
	.k-launch-card:hover {
		border-color: #3b4555;
		background: var(--k-surface-alt);
	}
	.k-launch-card.blank-card {
		border-style: dashed;
		border-color: #2e3848;
	}
	.k-launch-card.blank-card:hover {
		border-color: var(--k-volt);
	}
	.k-card-tag {
		font-size: 9px;
		font-family: 'JetBrains Mono', monospace;
		font-weight: 700;
		letter-spacing: 1px;
		color: var(--k-muted);
		text-transform: uppercase;
		display: block;
		margin-bottom: 6px;
	}
	.k-card-tag.volt {
		color: var(--k-volt);
	}
	.k-card-name {
		font-family: 'Chakra Petch', sans-serif;
		font-size: 16px;
		font-weight: 700;
		color: #fff;
		margin: 0 0 4px;
	}
	.k-card-sub {
		font-size: 12px;
		color: var(--k-muted);
		margin: 0 0 16px;
		line-height: 1.4;
	}
	.k-btn-card-action {
		width: 100%;
		background: #1c222c;
		border: 1px solid var(--k-border);
		color: #fff;
		border-radius: 6px;
		padding: 8px 12px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-family: 'Chakra Petch', sans-serif;
		font-size: 12px;
		font-weight: 700;
		cursor: pointer;
		text-decoration: none;
		transition: all 0.15s ease;
	}
	.k-btn-card-action:hover:not(:disabled) {
		border-color: #4a576c;
		background: #252d3a;
	}
	.k-btn-card-action.volt:hover:not(:disabled) {
		border-color: var(--k-volt);
		color: var(--k-volt);
	}
	.k-card-icon {
		color: var(--k-volt);
		font-size: 13px;
	}

	/* Recent Sessions List */
	.k-recent-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.k-recent-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: var(--k-surface);
		border: 1px solid var(--k-border);
		border-radius: 10px;
		padding: 14px 18px;
		transition: border-color 0.15s ease;
	}
	.k-recent-item:hover {
		border-color: #3b4555;
	}
	.k-recent-left {
		display: flex;
		align-items: center;
		gap: 14px;
	}
	.k-recent-badge {
		width: 36px;
		height: 36px;
		border-radius: 8px;
		background: #181d26;
		display: grid;
		place-items: center;
		font-size: 15px;
		flex-shrink: 0;
	}
	.k-recent-name {
		font-family: 'Chakra Petch', sans-serif;
		font-size: 15px;
		font-weight: 700;
		color: #fff;
		margin: 0 0 3px;
	}
	.k-recent-name a {
		color: inherit;
		text-decoration: none;
	}
	.k-recent-name a:hover {
		color: var(--k-volt);
	}
	.k-recent-date {
		font-family: 'JetBrains Mono', monospace;
		font-size: 11px;
		color: var(--k-muted);
	}
	.k-sep {
		margin: 0 4px;
	}
	.k-recent-right {
		display: flex;
		align-items: center;
		gap: 18px;
	}
	.k-recent-stat {
		text-align: right;
		font-family: 'JetBrains Mono', monospace;
		font-size: 12px;
	}
	.k-recent-stat-num {
		font-weight: 700;
		color: #fff;
	}
	.k-recent-stat-sub {
		color: var(--k-muted);
	}
	.k-text-action {
		font-size: 12px;
		color: var(--k-volt);
		text-decoration: none;
		font-weight: 600;
		font-family: 'JetBrains Mono', monospace;
	}
	.k-text-action:hover {
		text-decoration: underline;
	}

	/* Empty State */
	.k-empty-state {
		background: var(--k-surface);
		border: 1px dashed var(--k-border);
		border-radius: 10px;
		padding: 24px;
		text-align: center;
	}
	.k-empty-state h3 {
		font-family: 'Chakra Petch', sans-serif;
		font-size: 16px;
		color: #fff;
		margin: 0 0 6px;
	}
	.k-empty-state p {
		color: var(--k-muted);
		font-size: 13px;
		margin: 0;
		max-width: 50ch;
		margin: 0 auto;
	}

	/* Directory Strip */
	.k-directory-strip {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		background: #11151c;
		border: 1px solid var(--k-border);
		border-radius: 10px;
		padding: 16px 20px;
		margin-top: 10px;
	}
	.k-dir-info h3 {
		font-family: 'Chakra Petch', sans-serif;
		font-size: 14px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.8px;
		color: #fff;
		margin: 0 0 2px;
	}
	.k-dir-info p {
		font-size: 12px;
		color: var(--k-muted);
		margin: 0;
	}
	.k-dir-actions {
		display: flex;
		gap: 10px;
	}
	.k-btn-ghost {
		font-family: 'Chakra Petch', sans-serif;
		font-size: 12px;
		font-weight: 700;
		padding: 6px 12px;
		border-radius: 6px;
		border: 1px solid var(--k-border);
		background: #171d27;
		color: var(--k-text);
		text-decoration: none;
		transition: all 0.15s ease;
	}
	.k-btn-ghost:hover {
		background: #202735;
		color: #fff;
	}
	.k-btn-ghost.volt {
		border-color: rgba(214, 255, 56, 0.4);
		color: var(--k-volt);
	}
	.k-btn-ghost.volt:hover {
		background: rgba(214, 255, 56, 0.12);
	}

	@media (max-width: 640px) {
		.k-telemetry-bar {
			grid-template-columns: 1fr;
			gap: 8px;
		}
		.k-directory-strip {
			flex-direction: column;
			align-items: flex-start;
		}
		.k-recent-item {
			flex-direction: column;
			align-items: flex-start;
			gap: 12px;
		}
		.k-recent-right {
			width: 100%;
			justify-content: space-between;
		}
	}
</style>
