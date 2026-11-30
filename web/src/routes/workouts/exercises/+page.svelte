<script lang="ts">
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
	const labels: Record<string, string> = { sets_reps_weight: 'Sets, reps & weight', timed_sets: 'Timed sets', distance: 'Distance', distance_duration: 'Distance & time' };
</script>
<svelte:head><title>Exercises · Workouts</title></svelte:head>
<header><div><h1>Exercise directory</h1><p>Your movements, instructions and images.</p></div><a class="primary" href="/exercises/new">Create exercise</a></header>
<form method="GET" class="search"><label for="exercise-search">Find an exercise</label><div><input id="exercise-search" type="search" name="q" value={data.search} placeholder="Search names and instructions" maxlength="200" />{#if data.archived}<input type="hidden" name="archived" value="1" />{/if}<button type="submit">Search</button></div></form>
<nav aria-label="Exercise status"><a href="/exercises" aria-current={!data.archived ? 'page' : undefined}>Available</a><a href="/exercises?archived=1" aria-current={data.archived ? 'page' : undefined}>Archived</a></nav>
{#if data.exercises.length}
	<ul>{#each data.exercises as exercise (exercise.id)}<li><a href={`/exercises/${exercise.id}`}><span><strong>{exercise.name}</strong><small>{labels[exercise.trackingMode]}{exercise.equipment.length ? ` · ${exercise.equipment.join(', ')}` : ''}</small></span><span aria-hidden="true">→</span></a></li>{/each}</ul>
{:else}<section class="empty"><h2>{data.search ? 'No exercises found' : data.archived ? 'No archived exercises' : 'Build your exercise directory'}</h2><p>{data.search ? 'Try another name, or create the exercise you need.' : data.archived ? 'Archived movements stay available in your past workouts.' : 'Add the exercises you use, with your own targets and movement images.'}</p>{#if !data.archived}<a href="/exercises/new">Create an exercise</a>{/if}</section>{/if}
<style>
	header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); flex-wrap: wrap; margin-bottom: var(--space-6); } h1 { margin: 0; font-size: clamp(1.6rem, 5vw, 2rem); } p { color: var(--color-muted); line-height: 1.6; margin: .5rem 0; }
	a { color: var(--color-accent); text-underline-offset: 3px; } .primary, button { display: inline-flex; min-height: 44px; align-items: center; justify-content: center; padding: .65rem 1rem; border-radius: var(--radius-md); background: var(--color-accent); color: var(--color-on-accent); text-decoration: none; font: inherit; border: 0; font-weight: 600; cursor: pointer; }
	.search { display: grid; gap: var(--space-2); margin-bottom: var(--space-5); } .search label { font-size: var(--text-sm); font-weight: 600; } .search div { display: flex; gap: var(--space-2); } input { min-width: 0; flex: 1; min-height: 44px; padding: .7rem; background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-control-border); border-radius: var(--radius-md); font: inherit; font-size: 1rem; }
	nav { display: flex; gap: var(--space-5); border-bottom: 1px solid var(--color-border); } nav a { min-height: 44px; display: flex; align-items: center; text-decoration: none; border-bottom: 2px solid transparent; color: var(--color-muted); } nav a[aria-current] { color: var(--color-accent); border-bottom-color: var(--color-accent); }
	ul { list-style: none; padding: 0; margin: 0; } li { border-bottom: 1px solid var(--color-border); } li a { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-5) 0; color: var(--color-text); text-decoration: none; } strong, small { display: block; } small { margin-top: var(--space-2); font-size: var(--text-sm); color: var(--color-muted); line-height: 1.5; } .empty { padding: var(--space-8) 0; } .empty h2 { font-size: var(--text-lg); }
	:where(input, button, a):focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
