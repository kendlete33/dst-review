<script lang="ts">
 import { authClient } from '$lib/auth-client';
 import type { PageData } from './$types';
 let { data }: { data: PageData } = $props();
 let error = $state('');
 let loading = $state(false);

 async function signIn() {
  loading = true;
  error = '';
  const result = await authClient.signIn.social({ provider: 'google', callbackURL: data.next });
  if (result.error) {
   error = result.error.message ?? 'Could not start Google sign-in.';
   loading = false;
  } else if (result.data?.url) {
   window.location.assign(result.data.url);
  }
 }
</script>

{#snippet signInButton()}
 <button class="sign-in-button" onclick={signIn} disabled={loading}>
  <svg aria-hidden="true" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 38.02 47 31.84 47 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.95 23.95 0 0 0 0 21.56l7.98-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.44-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
  {loading ? 'Connecting…' : 'Continue with Google'}
 </button>
{/snippet}

<svelte:head>
 <title>Sign in · {data.workoutApp ? 'Workouts' : 'dstask'}</title>
 <meta name="description" content={data.workoutApp ? 'Sign in to your private workout tracker.' : 'Sign in to your private dstask workspace.'} />
</svelte:head>

{#if data.workoutApp}
 <main class="workout-login">
  <div class="workout-eyebrow">WORKOUTS · PRIVATE TRACKER</div>
  <h1>Your workouts,<br />in one place.</h1>
  <p>Sign in with one of the Google accounts that has access.</p>
  {@render signInButton()}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <footer>Access is limited to approved Google accounts.</footer>
 </main>
{:else}
 <main class="dstask-login">
  <div class="sign-in-panel">
   <div class="brand-mark" aria-hidden="true"><span></span><i></i></div>
   <div class="sign-in-content">
    <h1>dstask<span>.</span></h1>
    <div class="title-rule" aria-hidden="true"><span></span></div>
    <p>Sign in with your approved Google account.</p>
    {@render signInButton()}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
   </div>
   <footer>Private workspace · Access is limited to approved accounts.</footer>
  </div>
  <figure class="artwork">
   <div class="artwork-frame"><img src="/art/composition-viii.jpg" alt="Kandinsky’s abstract composition of intersecting lines, circles and colourful geometric shapes" width="980" height="682" /></div>
   <figcaption>Wassily Kandinsky <span aria-hidden="true">·</span> <cite>Composition VIII</cite> <span aria-hidden="true">·</span> 1923</figcaption>
  </figure>
 </main>
{/if}

<style>
 .dstask-login { display: grid; grid-template-columns: minmax(370px, 44%) minmax(0, 1fr); min-height: 100dvh; background: var(--color-canvas); }
 .sign-in-panel { display: flex; flex-direction: column; min-height: 100dvh; padding: clamp(30px, 4vw, 68px); }
 .brand-mark { position: relative; width: 54px; height: 54px; border: 2px solid var(--color-text); border-radius: 50%; }
 .brand-mark span { position: absolute; top: 50%; left: 50%; width: 16px; height: 16px; border-radius: 50%; background: var(--color-art-violet); transform: translate(-50%, -50%); }
 .brand-mark i { position: absolute; top: 24px; left: 36px; width: 30px; height: 2px; background: var(--color-text); transform: rotate(-30deg); transform-origin: left center; }
 .sign-in-content { margin: auto 0; padding: 7vh 0; }
 .sign-in-content h1 { margin: 0; font-family: var(--font-display); font-size: clamp(4.5rem, 9vw, 6rem); font-weight: 600; letter-spacing: -.035em; line-height: 1; }
 .sign-in-content h1 span { color: var(--color-danger); }
 .title-rule { display: flex; align-items: center; gap: 13px; width: min(100%, 350px); margin: 38px 0 30px; }
 .title-rule::before { content: ''; flex: 1; height: 2px; background: var(--color-text); }
 .title-rule span { width: 19px; height: 19px; border-radius: 50%; background: var(--color-art-yellow); border: 1px solid var(--color-text); }
 .sign-in-content p { max-width: 26ch; margin-bottom: 28px; color: var(--color-muted); font-size: 1.06rem; line-height: 1.55; }
 .sign-in-button { display: inline-flex; align-items: center; justify-content: center; gap: 13px; min-height: 52px; padding: 12px 21px; border: 1px solid var(--color-accent); border-radius: 7px; background: var(--color-accent); color: #fff; font-family: var(--font-display); font-size: 1rem; font-weight: 600; cursor: pointer; transition: background 160ms ease, transform 160ms ease; }
 .sign-in-button:hover:not(:disabled) { background: var(--color-accent-hover); transform: translateY(-2px); }
 .sign-in-button:focus-visible { outline: 3px solid var(--color-text); outline-offset: 3px; }
 .sign-in-button:disabled { opacity: .7; cursor: wait; }
 .sign-in-button svg { width: 21px; height: 21px; flex: none; padding: 2px; border-radius: 50%; background: white; }
 .error { margin: 18px 0 0 !important; color: var(--color-danger) !important; font-size: .9rem !important; }
 .sign-in-panel footer { border-top: 1px solid var(--color-border); padding-top: 17px; color: var(--color-muted); font-size: .78rem; }
 .artwork { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 18px; min-width: 0; margin: 0; padding: clamp(28px, 5vw, 80px); background: #e8dfcf; }
 .artwork-frame { width: 100%; max-width: 900px; padding: clamp(8px, 1vw, 14px); background: #fffdfa; box-shadow: 0 18px 46px #24221d29; }
 .artwork img { display: block; width: 100%; height: auto; }
 .artwork figcaption { width: 100%; max-width: 900px; color: #4c4840; font-family: var(--font-display); font-size: .8rem; letter-spacing: .025em; }
 .artwork cite { font-style: italic; }
 :global(body:has(.workout-login)) { background: #f6f5f1; }
 .workout-login { width: min(100% - 48px, 720px); margin: 0 auto; padding: 17vh 0 48px; color: #24332f; --color-surface: #fff; --color-surface-hover: #f4f7f3; --color-border: #dee2db; --color-text: #24332f; --color-muted: #596b62; --color-danger: #b44335; }
 .workout-eyebrow { color: var(--color-muted); font-size: 12px; font-weight: 700; letter-spacing: .14em; }
 .workout-login h1 { margin: 28px 0 20px; font-family: Georgia, 'Times New Roman', serif; font-size: clamp(56px, 10vw, 92px); font-weight: 400; letter-spacing: -.035em; line-height: .98; }
 .workout-login p { max-width: 510px; color: var(--color-muted); font-size: 18px; line-height: 1.65; }
 .workout-login .sign-in-button { min-height: auto; margin-top: 20px; padding: 14px 20px; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-surface); color: var(--color-text); font: inherit; font-size: 15px; font-weight: 650; }
 .workout-login .sign-in-button:hover:not(:disabled) { background: var(--color-surface-hover); transform: none; }
 .workout-login .sign-in-button svg { padding: 0; background: none; }
 .workout-login footer { margin-top: 104px; border-top: 1px solid var(--color-border); padding-top: 18px; color: var(--color-muted); font-size: 13px; }
 @media (max-width: 800px) {
  .dstask-login { display: flex; flex-direction: column; }
  .artwork { order: -1; min-height: 0; padding: 22px 22px 16px; }
  .artwork-frame { width: min(100%, 620px); padding: 6px; box-shadow: 0 8px 24px #24221d24; }
  .artwork figcaption { width: min(100%, 620px); font-size: .7rem; }
  .sign-in-panel { min-height: 0; padding: 28px max(24px, 6vw) 24px; }
  .brand-mark { width: 38px; height: 38px; }
  .brand-mark span { width: 11px; height: 11px; }
  .brand-mark i { top: 17px; left: 26px; width: 21px; }
  .sign-in-content { padding: 28px 0 46px; }
  .sign-in-content h1 { font-size: clamp(3.5rem, 12vw, 5rem); }
  .title-rule { margin: 23px 0 19px; }
 }
 @media (max-width: 480px) {
  .artwork { padding: 14px 14px 12px; }
  .artwork figcaption { font-size: .65rem; }
  .sign-in-panel { padding: 25px 24px; }
  .sign-in-content { padding: 25px 0 36px; }
  .sign-in-content p { margin-bottom: 22px; font-size: 1rem; }
  .sign-in-button { width: 100%; }
 }
</style>
