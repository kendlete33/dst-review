<script lang="ts">
	import '$lib/styles/workouts.css';
	import WorkoutShell from '$lib/components/workouts/WorkoutShell.svelte';
	let { children } = $props();
</script>

<WorkoutShell>{@render children()}</WorkoutShell>
