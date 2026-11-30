<script lang="ts">
	import { onMount } from 'svelte';
	import type { WorkoutDetail, WorkoutItem, WorkoutSet } from '$lib/server/workout-store';
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
	let timeZone = $state('UTC');
	onMount(() => { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone; });
	function date(value: Date) {
		return new Date(value).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone, timeZoneName: 'short' });
	}
	function duration(seconds: number) {
		const value = Math.max(0, Math.round(seconds));
		const hours = Math.floor(value / 3600), minutes = Math.floor(value % 3600 / 60), remaining = value % 60;
		return [hours ? `${hours}h` : '', minutes ? `${minutes}m` : '', remaining || (!hours && !minutes) ? `${remaining}s` : ''].filter(Boolean).join(' ');
	}
	function elapsed(workout: WorkoutDetail) {
		const end = workout.completedAt ?? data.openedAt;
		return duration((new Date(end).getTime() - new Date(workout.startedAt).getTime()) / 1000);
	}
	function progress(workout: WorkoutDetail) {
		let completed = 0, total = 0;
		for (const item of workout.items) {
			if (item.trackingMode === 'sets_reps_weight' || item.trackingMode === 'timed_sets') { total += item.sets.length; completed += item.sets.filter((set) => set.completed).length; }
			else { total++; completed += Number(item.completed); }
		}
		return `${completed} of ${total} sets / activities complete`;
	}
	function setResult(set: WorkoutSet, timed: boolean) {
		if (!set.completed) return 'Not completed';
		if (timed) return set.actualDurationSeconds === null ? 'No time recorded' : duration(set.actualDurationSeconds);
		return `${set.actualReps ?? '—'} reps${set.actualWeight !== null ? ` × ${set.actualWeight.toLocaleString('en-GB')} ${set.weightUnit}` : ''}`;
	}
	function activityResult(item: WorkoutItem) {
		if (!item.completed) return 'No result recorded';
		const distance = item.actualDistance === null ? 'No distance recorded' : `${item.actualDistance.toLocaleString('en-GB')} ${item.distanceUnit}`;
		return item.trackingMode === 'distance_duration' && item.actualDurationSeconds !== null ? `${distance} in ${duration(item.actualDurationSeconds)}` : distance;
	}
	function pageLink(page: number) { return `/history?status=${data.status}&page=${page}`; }
</script>

<svelte:head><title>History · Workouts</title></svelte:head>
<header class="workout-page-header"><div><h1>Workout history</h1><p>Your saved sessions, with the work you actually completed.</p></div><a class="button button-primary" href="/#start-workout">Start a workout</a></header>

<nav class="workout-filters" aria-label="Workout status">
	<a href="/history" aria-current={data.status === 'completed' ? 'page' : undefined}>Completed</a>
	<a href="/history?status=active" aria-current={data.status === 'active' ? 'page' : undefined}>In progress</a>
	<a href="/history?status=all" aria-current={data.status === 'all' ? 'page' : undefined}>All sessions</a>
</nav>

{#if data.workouts.length}
	<div class="workout-history-list">
		{#each data.workouts as workout (workout.id)}
			<article class="workout-history-session" aria-labelledby={`session-${workout.id}`}>
				<header><div><h2 id={`session-${workout.id}`}><a href={`/${workout.id}`}><time datetime={new Date(workout.startedAt).toISOString()}>{date(workout.startedAt)}</time></a></h2><p class="workout-history-state">{workout.status === 'active' ? 'In progress' : 'Completed'}</p></div><a class="button" href={`/${workout.id}`}>{workout.status === 'active' ? 'Resume workout' : 'Open session'}</a></header>
				<dl class="workout-history-meta"><div><dt>{workout.status === 'active' ? 'Elapsed when opened' : 'Total time'}</dt><dd>{elapsed(workout)}</dd></div><div><dt>Recorded work</dt><dd>{progress(workout)}</dd></div></dl>
				{#if workout.items.length}
					<ul class="workout-history-exercises">
						{#each workout.items as item (item.id)}
							<li><h3>{item.exerciseName}</h3>
								{#if item.trackingMode === 'sets_reps_weight' || item.trackingMode === 'timed_sets'}
									{#if item.sets.length}<ol class="workout-history-sets">{#each item.sets as set, index (set.id)}<li class:uncompleted={!set.completed}><span>Set {index + 1}</span><span>{setResult(set, item.trackingMode === 'timed_sets')}</span></li>{/each}</ol>{:else}<p>No sets planned</p>{/if}
								{:else}<p class:workout-unrecorded={!item.completed}>{activityResult(item)}</p>{/if}
							</li>
						{/each}
					</ul>
				{:else}<p class="workout-unrecorded">No exercises recorded</p>{/if}
				{#if workout.notes}<details class="workout-history-notes"><summary>Workout notes</summary><p>{workout.notes}</p></details>{/if}
			</article>
		{/each}
	</div>
{:else}
	<section class="workout-empty"><h2>{data.currentPage > 1 ? 'No more sessions' : data.status === 'active' ? 'No workouts in progress' : data.status === 'all' ? 'Your history starts with a workout' : 'No completed workouts yet'}</h2><p>{data.currentPage > 1 ? 'Go back to the previous page to see earlier results.' : data.status === 'active' ? 'Start a workout when you are ready. Your unfinished session will stay here.' : 'Start blank or choose a template, then record your completed sets and activities.'}</p><a class="button button-primary" href="/#start-workout">Start a workout</a></section>
{/if}

{#if data.currentPage > 1 || data.hasNext}<nav class="workout-pagination" aria-label="History pages">{#if data.currentPage > 1}<a class="button" href={pageLink(data.currentPage - 1)}>Newer sessions</a>{/if}<span>Page {data.currentPage}</span>{#if data.hasNext}<a class="button" href={pageLink(data.currentPage + 1)}>Older sessions</a>{/if}</nav>{/if}
