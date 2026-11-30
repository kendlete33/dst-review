<script lang="ts">
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';
	import { authClient } from '$lib/auth-client';
	import Icon, { type IconName } from '$lib/components/Icon.svelte';
	let { children }: { children: Snippet } = $props();
	let signingOut = $state(false);
	let signOutError = $state('');
	const path = $derived(page.url.pathname.replace(/^\/workouts(?=\/|$)/, '') || '/');
	const links: { href: string; label: string; icon: IconName; section: string }[] = [
		{ href: '/#start-workout', label: 'Start workout', icon: 'play', section: '/' },
		{ href: '/history', label: 'History', icon: 'calendar', section: '/history' },
		{ href: '/templates', label: 'Templates', icon: 'copy', section: '/templates' },
		{ href: '/exercises', label: 'Exercises', icon: 'tasks', section: '/exercises' }
	];
	async function signOut() {
		signingOut = true;
		signOutError = '';
		try {
			const result = await authClient.signOut();
			if (result.error) throw new Error();
			window.location.assign('/login');
		} catch {
			signOutError = 'Sign out failed. Please try again.';
			signingOut = false;
		}
	}
</script>

<div class="workout-app">
	<a class="workout-skip" href="#workout-content">Skip to content</a>
	<header class="workout-topbar">
		<div class="workout-topbar-inner">
			<a class="workout-brand" href="/">Workouts<span aria-hidden="true">.</span></a>
			<nav class="workout-navigation" aria-label="Workouts">
				{#each links as link}
					<a href={link.href} aria-current={(link.section === '/' ? path === '/' : path === link.section || path.startsWith(`${link.section}/`)) ? 'page' : undefined}>
						<Icon name={link.icon} size={19} /><span>{link.label}</span>
					</a>
				{/each}
			</nav>
			<button class="button button-quiet workout-signout" type="button" onclick={signOut} disabled={signingOut}><Icon name="logout" size={17} /><span>{signingOut ? 'Signing out…' : 'Sign out'}</span></button>
		</div>
	</header>
	<main id="workout-content" class="workout-content" tabindex="-1">
		{#if signOutError}<p class="notice notice-error" role="alert">{signOutError}</p>{/if}
		{@render children()}
	</main>
</div>
