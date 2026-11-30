<script lang="ts">
 /**
  * Near-invisible when idle, unmissable once a session runs. Where the browser supports it the
  * timer moves into an always-on-top floating window; everywhere else it grows in place.
  */
 import { mount, onMount, unmount } from 'svelte';
 import { DEFAULT_DURATION, PRESETS, formatDurationInput, parseDuration } from '$lib/pomodoro';
 import { notificationsSupported, pomodoro } from '$lib/pomodoro.svelte';
 import { openFloatingWindow, supportsFloatingWindow } from '$lib/floating-window';
 import Icon from './Icon.svelte';
 import PomodoroFloat from './PomodoroFloat.svelte';
 let open = $state(false);
 let canFloat = $state(false);
 let canNotify = $state(false);
 let input = $state(formatDurationInput(DEFAULT_DURATION));
 let message = $state('');
 let root: HTMLDivElement;
 let floatWindow: Window | null = null;
 let floatApp: Record<string, unknown> | null = null;
 let validInput = $derived(parseDuration(input) !== null);
 let status = $derived(pomodoro.timer.completed ? 'Done' : pomodoro.timer.running ? 'Focus' : 'Paused');
 onMount(() => {
  const release = pomodoro.connect();
  canFloat = supportsFloatingWindow();
  canNotify = notificationsSupported();
  input = formatDurationInput(pomodoro.timer.durationMs);
  const dismissOnOutside = (event: PointerEvent) => { if (open && event.target instanceof Node && !root?.contains(event.target)) open = false; };
  document.addEventListener('pointerdown', dismissOnOutside);
  return () => { document.removeEventListener('pointerdown', dismissOnOutside); bringInline(); release(); };
 });
 function choosePreset(minutes: number) {
  pomodoro.setDuration(minutes * 60_000);
  input = formatDurationInput(minutes * 60_000);
  message = '';
 }
 function applyInput(event: SubmitEvent) {
  event.preventDefault();
  const duration = parseDuration(input);
  if (duration === null) { message = 'Use MM:SS or HH:MM:SS, up to 99 per part.'; return; }
  pomodoro.setDuration(duration);
  message = '';
 }
 async function startFocus() {
  const duration = parseDuration(input);
  if (duration === null) { message = 'Use MM:SS or HH:MM:SS, up to 99 per part.'; return; }
  if (duration !== pomodoro.timer.durationMs) pomodoro.setDuration(duration);
  pomodoro.start();
  open = false;
  message = '';
  if (pomodoro.preferFloat && canFloat) await popOut();
 }
 async function toggleNotify(event: Event & { currentTarget: HTMLInputElement }) {
  const wanted = event.currentTarget.checked;
  const granted = await pomodoro.setNotify(wanted);
  event.currentTarget.checked = granted;
  message = wanted && !granted ? 'Notifications are blocked for this site in your browser settings.' : '';
 }
 /** Opening requires the user gesture that called us, so this must stay on the click path. */
 async function popOut() {
  if (floatWindow || !canFloat) return;
  try {
   const floating = await openFloatingWindow({ width: 360, height: 220 });
   if (!floating) return;
   floating.document.title = 'Focus timer';
   floatApp = mount(PomodoroFloat, { target: floating.document.body });
   floatWindow = floating;
   pomodoro.floating = true;
   floating.addEventListener('pagehide', () => detachFloat(), { once: true });
  } catch {
   detachFloat();
   message = 'Could not open the floating window.';
  }
 }
 /** Tears down our side of the floating window. The session itself keeps running. */
 function detachFloat() {
  if (floatApp) { void unmount(floatApp); floatApp = null; }
  floatWindow = null;
  pomodoro.floating = false;
 }
 function bringInline() {
  const floating = floatWindow;
  detachFloat();
  floating?.close();
 }
</script>

<div class="pomodoro" bind:this={root}>
 {#if pomodoro.active && pomodoro.floating}
  <div class="pomodoro-stub">
   <button type="button" class="button button-quiet pomodoro-stub-open" onclick={() => floatWindow?.focus()} title="Bring the floating timer to the front"><Icon name="popout" size={15} /><span>{pomodoro.clock}</span></button>
   <button type="button" class="button button-quiet icon-button" onclick={bringInline} aria-label="Close the floating window and show the timer here" title="Show here"><Icon name="close" size={14} /></button>
  </div>
 {:else if pomodoro.active}
  <div class="pomodoro-inline" class:done={pomodoro.timer.completed} class:paused={!pomodoro.timer.running && !pomodoro.timer.completed}>
   <div class="pomodoro-inline-row">
    <button type="button" class="button button-quiet icon-button" onclick={() => pomodoro.toggle()} aria-label={pomodoro.timer.running ? 'Pause timer' : pomodoro.timer.completed ? 'Start another session' : 'Resume timer'} title={pomodoro.timer.running ? 'Pause' : 'Resume'}><Icon name={pomodoro.timer.running ? 'pause' : 'play'} size={14} /></button>
    <span class="pomodoro-clock" role="timer" aria-label={`${pomodoro.clock} remaining. ${status}.`}>{pomodoro.clock}</span>
    {#if pomodoro.timer.completed}<span class="pomodoro-status">Done</span>{/if}
    <button type="button" class="button button-quiet icon-button" onclick={() => pomodoro.reset()} aria-label="Reset timer" title="Reset"><Icon name="reset" size={14} /></button>
    {#if canFloat && !pomodoro.timer.completed}<button type="button" class="button button-quiet icon-button" onclick={popOut} aria-label="Move the timer to a floating window" title="Float"><Icon name="popout" size={14} /></button>{/if}
   </div>
   <div class="pomodoro-track" aria-hidden="true"><span style={`--progress: ${pomodoro.progress}`}></span></div>
  </div>
 {:else}
  <button type="button" class="button button-quiet pomodoro-trigger" aria-expanded={open} onclick={() => open = !open}><Icon name="timer" size={16} />Focus</button>
 {/if}
 {#if open && !pomodoro.active}
  <div class="pomodoro-panel" role="dialog" aria-label="Start a focus session">
   <div class="pomodoro-presets" role="group" aria-label="Session length in minutes">
    {#each PRESETS as minutes}<button type="button" class="pomodoro-preset" aria-pressed={pomodoro.timer.durationMs === minutes * 60_000} onclick={() => choosePreset(minutes)}>{minutes}</button>{/each}
    <span class="pomodoro-unit">min</span>
   </div>
   <form class="pomodoro-custom" onsubmit={applyInput}>
    <label for="pomodoro-duration">Custom</label>
    <input id="pomodoro-duration" bind:value={input} inputmode="numeric" maxlength="8" aria-describedby="pomodoro-help" />
    <button class="button" disabled={!validInput}>Set</button>
   </form>
   <small id="pomodoro-help">MM:SS or HH:MM:SS · max 99 per part</small>
   {#if canFloat || canNotify}
    <div class="pomodoro-options">
     {#if canFloat}<label><input type="checkbox" checked={pomodoro.preferFloat} onchange={(event) => pomodoro.setPreferFloat(event.currentTarget.checked)} />Float in its own window</label>{/if}
     {#if canNotify}<label><input type="checkbox" checked={pomodoro.notify} onchange={toggleNotify} />Notify when done</label>{/if}
    </div>
   {/if}
   {#if message}<p class="pomodoro-message" role="alert">{message}</p>{/if}
   <button type="button" class="button button-primary pomodoro-start" disabled={!validInput} onclick={startFocus}>Start focus</button>
  </div>
 {/if}
</div>
{#if pomodoro.timer.running}<div class="pomodoro-line" aria-hidden="true"><span style={`--progress: ${pomodoro.progress}`}></span></div>{/if}

<style>
 .pomodoro { position: relative; flex: none; }
 .pomodoro-trigger { padding-right: var(--space-3); }

 /* Running in the page: deliberately quiet. The floating window is where the big clock lives. */
 .pomodoro-inline { display: grid; gap: 3px; padding-top: 3px; }
 .pomodoro-inline-row { display: flex; align-items: center; gap: 1px; }
 .pomodoro-inline .icon-button { width: 26px; height: 26px; min-height: 26px; padding: 0; }
 .pomodoro-clock { padding: 0 var(--space-1); font-family: var(--font-mono); font-size: 15px; font-weight: 650; font-variant-numeric: tabular-nums; }
 .pomodoro-inline.paused .pomodoro-clock { color: var(--color-muted); }
 .pomodoro-inline.done .pomodoro-clock, .pomodoro-inline.done .pomodoro-status { color: var(--color-accent-hover); }
 .pomodoro-status { padding-right: var(--space-1); font-size: 9px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
 .pomodoro-track { height: 2px; overflow: hidden; border-radius: 999px; background: var(--color-border); }
 .pomodoro-track > span { display: block; width: 100%; height: 100%; background: var(--color-accent); transform: scaleX(var(--progress)); transform-origin: left; transition: transform 1s linear; }

 /* Running in a floating window: just enough to prove it is still going. */
 .pomodoro-stub { display: flex; align-items: center; }
 .pomodoro-stub-open { gap: var(--space-2); font-variant-numeric: tabular-nums; }
 .pomodoro-stub-open span { font-family: var(--font-mono); font-weight: 650; }

 /* Ambient progress, visible at any scroll position while a session runs. */
 .pomodoro-line { position: fixed; z-index: 50; top: 0; right: 0; left: 0; height: 2px; background: transparent; pointer-events: none; }
 .pomodoro-line > span { display: block; width: 100%; height: 100%; background: var(--color-accent); transform: scaleX(var(--progress)); transform-origin: left; transition: transform 1s linear; }

 .pomodoro-panel { position: absolute; z-index: 30; top: calc(100% + 8px); right: 0; display: grid; gap: var(--space-3); width: min(264px, calc(100vw - 32px)); padding: var(--space-4); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); box-shadow: 0 12px 32px #24351c24; color: var(--color-text); text-align: left; }
 .pomodoro-presets { display: flex; align-items: center; gap: var(--space-2); }
 .pomodoro-preset { flex: 1; min-height: 34px; padding: 0; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); font: 600 var(--text-sm)/1 var(--font-mono); font-variant-numeric: tabular-nums; }
 .pomodoro-preset:hover { background: var(--color-surface-hover); }
 .pomodoro-preset[aria-pressed="true"] { border-color: transparent; background: var(--color-accent); color: var(--color-on-accent); }
 .pomodoro-unit { color: var(--color-muted); font-size: var(--text-xs); }
 .pomodoro-custom { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--space-2); }
 .pomodoro-custom label { color: var(--color-muted); font-size: var(--text-xs); font-weight: 650; }
 .pomodoro-custom input { min-width: 0; padding: var(--space-2); border: 1px solid var(--color-control-border); border-radius: var(--radius-md); font: 500 var(--text-sm) var(--font-mono); }
 .pomodoro-custom .button { min-height: 34px; }
 .pomodoro-panel small { color: var(--color-muted); font-size: var(--text-xs); }
 .pomodoro-options { display: grid; gap: var(--space-2); padding-top: var(--space-3); border-top: 1px solid var(--color-border); }
 .pomodoro-options label { display: flex; align-items: center; gap: var(--space-2); color: var(--color-muted); font-size: var(--text-xs); cursor: pointer; }
 .pomodoro-options input { margin: 0; }
 .pomodoro-message { margin: 0; color: var(--color-danger); font-size: var(--text-xs); }
 .pomodoro-start { width: 100%; }
 </style>
