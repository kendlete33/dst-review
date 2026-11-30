# Kandinsky inspired Dstask design

## Intent

Give the private Dstask sign-in a memorable welcome using Kandinsky's *Composition VIII* directly, then bring its colour and geometric typography into the task and notes workspace without making daily work visually noisy. Keep the name `dstask` and omit a slogan.

## Scope and constraints

- The sign-in uses a locally stored public-domain reproduction of *Composition VIII*, a discreet title/artist credit, a clear Google sign-in action, and responsive art-first composition. Authentication behaviour and the approved-account message stay intact.
- Jost, self-hosted under its SIL Open Font License, sets the wordmark, headings, navigation, and buttons. Dense task and note text keeps the existing UI font; dates, shortcuts, and timer digits keep monospace.
- Warm paper, near-black ink, cobalt action blue, measured yellow highlights, and red urgency replace the green shared Dstask palette. Preserve user-selected project colours; revise only the suggested/automatic palette.
- Task and notes pages receive restrained geometric rules, circles, and colour cues. Focus, error, loading, empty, mobile, and keyboard states remain clear and accessible.
- Workouts retains its separate dark visual style and login presentation.

## Approaches

- Landing only: fast and expressive, but the sign-in would promise an identity the workspace does not deliver.
- Full poster treatment in every view: highly distinctive, but would compete with task and note content.
- **Chosen: expressive sign-in, restrained workspace.** The artwork is literal at the entrance; its visual grammar appears in the working UI through typography, palette, and a few purposeful details.

## Build decisions

Use the existing SvelteKit/CSS structure and shared semantic tokens. Bundle the chosen Wikimedia Commons file and Jost font locally with their source/licence notes. Treat the painting as artwork in a `<figure>`, never as a text background. Keep actionable colours distinct from decorative ones and check desktop and mobile layouts.
