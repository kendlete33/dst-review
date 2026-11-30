<script lang="ts">
 /** The whole contents of the floating window. Sizes itself to whatever the user drags it to. */
 import { onMount } from 'svelte';
 import { pomodoro } from '$lib/pomodoro.svelte';
 import Icon from './Icon.svelte';
 let label = $derived(pomodoro.timer.completed ? 'Session complete' : pomodoro.timer.running ? `Focus · ${pomodoro.minutes} min` : 'Paused');
 onMount(() => pomodoro.connect());
</script>

<div class="float" class:done={pomodoro.timer.completed}>
 <span class="float-clock" role="timer" style={`--chars: ${pomodoro.clock.length}`} aria-label={`${pomodoro.clock} remaining`}>{pomodoro.clock}</span>
 <div class="float-track" aria-hidden="true"><span style={`--progress: ${pomodoro.progress}`}></span></div>
 <p class="float-label">{label}</p>
 <div class="float-actions">
  <button class="button button-primary" onclick={() => pomodoro.toggle()}><Icon name={pomodoro.timer.running ? 'pause' : 'play'} size={15} />{pomodoro.timer.running ? 'Pause' : pomodoro.timer.completed ? 'Start again' : 'Resume'}</button>
  <button class="button button-quiet icon-button" onclick={() => pomodoro.reset()} aria-label="Reset timer" title="Reset"><Icon name="reset" size={15} /></button>
 </div>
</div>

<style>
 .float { display: grid; align-content: center; justify-items: center; gap: 8px; box-sizing: border-box; width: 100%; height: 100dvh; padding: 5% 6%; background: var(--color-canvas); color: var(--color-text); text-align: center; }
 .float.done { background: var(--color-selected); }
 /* Longhands, not the font shorthand: a min() size inside the shorthand is dropped and the clock
    silently falls back to body text. The first font-size is the floor if min() is unsupported.
    140vw / character count keeps even an HH:MM:SS clock on one line as the window is resized. */
 .float-clock { max-width: 100%; font-family: var(--font-mono); font-size: 64px; font-size: min(calc(140vw / var(--chars, 5)), 42vh); font-weight: 650; line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: -.04em; white-space: nowrap; }
 .float.done .float-clock { color: var(--color-accent-hover); }
 .float-track { width: 100%; height: 4px; overflow: hidden; border-radius: 999px; background: var(--color-border); }
 .float-track > span { display: block; width: 100%; height: 100%; background: var(--color-accent); transform: scaleX(var(--progress)); transform-origin: left; transition: transform 1s linear; }
 .float-label { margin: 0; color: var(--color-muted); font-size: var(--text-xs); font-weight: 650; letter-spacing: .08em; text-transform: uppercase; }
 .float-actions { display: flex; gap: var(--space-2); margin-top: 2px; }
</style>
