<script lang="ts">
 import { enhance } from '$app/forms';
 import { onMount } from 'svelte';
 import type { Snippet } from 'svelte';
 import { authClient } from '$lib/auth-client';
 import { projectAccent, projectPalette } from '$lib/task-views';
 import Icon from './Icon.svelte';
 import type { IconName } from './Icon.svelte';
 let { children, active = 'today', mode = 'tasks', sidebarContent, project = '', projects = [], topPriorities = [], projectColors = {}, email = '', counts = {}, onselectpriority }: {
  children: Snippet; active?: string; mode?: 'tasks' | 'notes'; sidebarContent?: Snippet; project?: string; projects?: {name: string; taskCount: number; noteCount: number}[]; topPriorities?: {id: string; summary: string; project: string | null; score: number}[]; projectColors?: Record<string, string>; email?: string; counts?: Record<string, number>; onselectpriority?: (id: string) => void;
 } = $props();
 let menuOpen = $state(false);
 let openProjectColor = $state('');
 let signingOut = $state(false);
 let error = $state('');
 const links: {id: string; label: string; icon: IconName}[] = [
  {id:'today', label:'Today', icon:'sun'}, {id:'upcoming', label:'Upcoming', icon:'calendar'},
  {id:'all', label:'All tasks', icon:'tasks'}, {id:'inbox', label:'Inbox', icon:'inbox'}
 ];
 onMount(() => {
  const closeNavigation = () => menuOpen = false;
  window.addEventListener('dstask-close-navigation', closeNavigation);
  return () => window.removeEventListener('dstask-close-navigation', closeNavigation);
 });
 /** The project list scrolls, so a picker opened on one of its last rows would start out of view. */
 function reveal(node: HTMLElement) {
  node.scrollIntoView({ block: 'nearest' });
 }
 function openPriority(id: string) {
  menuOpen = false;
  onselectpriority?.(id);
 }
 async function signOut() {
  signingOut = true; error = '';
  try {
   const result = await authClient.signOut();
   if (result.error) throw new Error('Sign out failed. Please try again.');
   window.location.assign('/login');
  } catch { error = 'Sign out failed. Please try again.'; signingOut = false; }
 }
</script>
<div class="app-shell">
 <header class="mobile-bar"><a class="brand" href="/"><img class="brand-mark" src="/favicon.svg" alt="" />dstask<span>.</span></a><button class="button button-quiet icon-button" aria-label="Toggle navigation" aria-expanded={menuOpen} aria-controls="app-navigation" onclick={() => menuOpen = !menuOpen}><Icon name={menuOpen ? 'close' : 'menu'} /></button></header>
 <aside id="app-navigation" class="sidebar" class:menu-open={menuOpen} class:notes-sidebar-shell={mode === 'notes'}>
  <a class="brand desktop-brand" href="/" aria-label="dstask home"><img class="brand-mark" src="/favicon.svg" alt="" />dstask<span>.</span></a>
  {#if mode === 'notes'}
   {@render sidebarContent?.()}
  {:else}
  <nav aria-label="Task views" class="navigation">
   {#each links as link}<a class:active={active === link.id} aria-current={active === link.id ? 'page' : undefined} href={`/?view=${link.id}`} onclick={() => menuOpen = false}><Icon name={link.icon} /><span>{link.label}</span>{#if counts[link.id] !== undefined}<span class="nav-count">{counts[link.id]}</span>{/if}</a>{/each}
  </nav>
  {#if projects.length}<nav aria-label="Projects" class="navigation project-navigation"><h2>Projects</h2><div class="project-list">{#each projects as item}<div class="project-entry"><a class:active={active === 'project' && project === item.name} aria-current={active === 'project' && project === item.name ? 'page' : undefined} href={`/?view=project&project=${encodeURIComponent(item.name)}`} onclick={() => menuOpen = false}><Icon name="folder" size={16} /><span class="project-name">{item.name}</span><span class="nav-count">{item.taskCount}{#if item.noteCount}<span class="project-note-count" title={`${item.noteCount} ${item.noteCount === 1 ? "note" : "notes"}`}><Icon name="notes" size={11} />{item.noteCount}</span>{/if}</span></a><button class="project-color-trigger" type="button" aria-label={`Choose ${item.name} project colour`} aria-expanded={openProjectColor === item.name} title="Choose project colour" onclick={() => openProjectColor = openProjectColor === item.name ? '' : item.name}><span class="project-color-dot" style={`--project-accent: ${projectAccent(item.name, projectColors)}`} aria-hidden="true"></span></button>{#if openProjectColor === item.name}<div class="project-color-picker" use:reveal role="group" aria-label={`${item.name} colour palette`}><form method="POST" action="?/setProjectColor" use:enhance={() => async ({ result, update }) => { if (result.type === 'success') openProjectColor = ''; await update(); }}><input type="hidden" name="project" value={item.name} /><button class="color-swatch automatic-swatch" type="submit" name="color" value="automatic" aria-label="Use automatic colour" title="Automatic" aria-pressed={!projectColors[item.name]}>A</button>{#each projectPalette as color, index}<button class="color-swatch" type="submit" name="color" value={color} style={`--swatch-color: ${color}`} aria-label={`Colour ${index + 1}`} title={`Colour ${index + 1}`} aria-pressed={projectColors[item.name] === color}></button>{/each}</form><form class="project-remove" method="POST" action="?/deleteProject" use:enhance={() => async ({ result, update }) => { if (result.type === 'success') openProjectColor = ''; await update(); }}><input type="hidden" name="project" value={item.name} /><button type="submit" onclick={(event) => { if (!confirm(`Remove “${item.name}” from the project list?\n\nIts notes become Unfiled. Its tasks keep the project, so it reappears while any task still uses it.`)) event.preventDefault(); }}><Icon name="close" size={12} />Remove project</button></form></div>{/if}</div>{/each}</div></nav>{/if}
  <nav aria-label="Workspace" class="navigation secondary-navigation">
   <a href="/notes" class:active={active === 'notes'} aria-current={active === 'notes' ? 'page' : undefined} onclick={() => menuOpen = false}><Icon name="notes" /><span>Notes</span></a>
   <a href="/?view=completed" class:active={active === 'completed'} aria-current={active === 'completed' ? 'page' : undefined} onclick={() => menuOpen = false}><Icon name="check" /><span>Recently completed</span></a>
  </nav>
  <!-- Always rendered: its auto top margin is what pins the account block to the bottom of the sidebar. -->
  <section class="top-priorities">{#if topPriorities.length}<h2>Most urgent</h2><ol>{#each topPriorities as item, index (item.id)}<li><button type="button" onclick={() => openPriority(item.id)} title={item.summary}><span class="priority-rank">{index + 1}</span><span class="priority-title">{item.summary}</span><span class="priority-dot" style={`--project-accent: ${projectAccent(item.project, projectColors) ?? 'transparent'}`} aria-hidden="true"></span></button></li>{/each}</ol>{/if}</section>
  {/if}
  <div class="account"><span class="account-email" title={email}>{email}</span><button class="button button-quiet" onclick={signOut} disabled={signingOut}><Icon name="logout" size={16} />{signingOut ? 'Signing out…' : 'Sign out'}</button>{#if error}<p role="alert" class="account-error">{error}</p>{/if}</div>
 </aside>
 <div class="workspace">{@render children()}</div>
</div>
<style>
 .app-shell { display: grid; grid-template-columns: var(--sidebar-width) minmax(0, 1fr); min-height: 100dvh; }
 .sidebar { position: sticky; top: 0; height: 100dvh; display: flex; flex-direction: column; padding: var(--space-4) var(--space-3) var(--space-3); background: var(--color-sidebar); border-right: 1px solid var(--color-border); overflow-y: auto; }
 .brand { display: flex; align-items: center; color: var(--color-text); font-family: var(--font-display); font-size: 1.38rem; font-weight: 650; letter-spacing: -.03em; text-decoration: none; }
 .brand-mark { width: var(--space-6); height: var(--space-6); flex: none; margin-right: var(--space-2); border-radius: var(--radius-sm); }
 .brand span { color: var(--color-accent); }
 .desktop-brand { margin: 0 0 var(--space-5); }
 .navigation { display: grid; }
 .navigation > a { margin-bottom: 1px; }
 .navigation > a:last-child { margin-bottom: 0; }
 .navigation a { display: flex; align-items: center; min-height: var(--nav-item-height); padding: var(--space-1) var(--space-3); color: var(--color-muted); font-family: var(--font-display); font-size: .88rem; font-weight: 500; text-decoration: none; border-radius: var(--radius-md); }
 .navigation a :global(svg) { flex: none; margin-right: var(--space-3); }
 .navigation a:hover { background: var(--color-surface-hover); color: var(--color-text); }
 .navigation a.active { background: var(--color-selected); color: var(--color-accent-hover); font-weight: 650; }
 .nav-count { display: flex; align-items: center; margin-left: auto; font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
 .project-note-count { display: inline-flex; align-items: center; margin-left: var(--space-2); color: var(--color-muted); }
 .project-note-count :global(svg) { margin-right: 2px; }
 .navigation h2 { margin: var(--space-4) var(--space-3) var(--space-1); color: var(--color-muted); font-family: var(--font-display); font-size: var(--text-xs); font-weight: 650; letter-spacing: .05em; text-transform: uppercase; }
 .project-name { min-width: 0; padding-left: var(--space-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
 /* Six and a half rows: the half-visible seventh is what shows the list scrolls. */
 .project-list { max-height: calc(6.5 * (var(--nav-item-height) + var(--space-1))); overflow-y: auto; overscroll-behavior: contain; }
 .project-entry { position: relative; min-width: 0; margin-bottom: var(--space-1); }
 .project-entry:last-child { margin-bottom: 0; }
 .project-entry > a { padding-right: var(--space-3); }
 .project-color-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--project-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--project-accent) 18%, transparent); }
 .project-color-trigger { position: absolute; top: 50%; left: 34px; display: grid; place-items: center; width: 20px; height: 28px; padding: 0; border: 0; border-radius: var(--radius-sm); background: transparent; transform: translateY(-50%); cursor: pointer; }
 .project-color-trigger:hover, .project-color-trigger[aria-expanded="true"] { background: var(--color-surface-hover); }
 .project-color-picker { position: absolute; z-index: 20; top: calc(100% + 4px); right: 0; padding: 6px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); box-shadow: 0 8px 24px rgb(25 38 32 / 16%); }
 .project-color-picker form { display: grid; grid-template-columns: repeat(5, 28px); gap: 5px; }
 .color-swatch { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 2px solid transparent; border-radius: 50%; background: var(--swatch-color); cursor: pointer; }
 .color-swatch[aria-pressed="true"] { border-color: var(--color-text); box-shadow: inset 0 0 0 2px var(--color-surface); }
 .automatic-swatch { border-color: var(--color-border); background: conic-gradient(#2757a5 0 25%, #ad3934 25% 50%, #e5bf35 50% 75%, #755191 75%); color: white; font-size: 11px; font-weight: 700; }
 .color-swatch:focus-visible, .project-color-trigger:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
 .project-remove { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--color-border); }
 .project-remove button { display: flex; align-items: center; gap: var(--space-1); width: 100%; padding: 4px 6px; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-muted); font-size: var(--text-xs); }
 .project-remove button:hover { background: var(--color-danger-soft); color: var(--color-danger); }
 .secondary-navigation { margin-top: var(--space-3); border-top: 1px solid var(--color-border); padding-top: var(--space-3); }
 .top-priorities { min-width: 0; margin-top: auto; margin-bottom: var(--space-2); }
 .top-priorities h2 { margin: 0 var(--space-3) var(--space-1); color: var(--color-muted); font-size: var(--text-xs); font-weight: 600; }
 .top-priorities ol { display: grid; margin: 0; padding: 0; list-style: none; }
 .top-priorities button { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--space-2); width: 100%; min-width: 0; padding: var(--space-1) var(--space-3); border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-muted); font-size: var(--text-xs); line-height: 1.6; text-align: left; }
 .top-priorities button:hover { background: var(--color-surface-hover); color: var(--color-text); }
 .priority-rank { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
 .priority-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
 .priority-dot { width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--project-accent); }
 .account { margin-top: 0; padding: var(--space-3) var(--space-2) 0; border-top: 1px solid var(--color-border); }
 .account-email { display: block; overflow: hidden; text-overflow: ellipsis; color: var(--color-muted); font-size: var(--text-xs); }
 .account .button { padding-left: 0; }
 .account-error { color: var(--color-danger); font-size: var(--text-xs); }
 .workspace { min-width: 0; }
 .mobile-bar { display: none; }
 @media (max-width: 760px) {
  .app-shell { display: block; }
  .mobile-bar { display: flex; align-items: center; justify-content: space-between; padding: var(--space-2) var(--space-4); border-bottom: 1px solid var(--color-border); background: var(--color-sidebar); }
  .mobile-bar { position: sticky; top: 0; z-index: 41; }
  .sidebar { display: none; position: fixed; top: 58px; bottom: 0; left: 0; z-index: 40; width: min(86vw, var(--sidebar-width)); height: auto; max-height: none; box-shadow: 12px 18px 32px rgb(25 38 32 / 16%); }
  .sidebar.menu-open { display: flex; }
  .desktop-brand { display: none; }
 }
</style>
