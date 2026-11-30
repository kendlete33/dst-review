---
name: dstask
description: Painting-led, calm task and notes workspace
colors:
  canvas: "#f7f3e9"
  sidebar: "#eee9dd"
  surface: "#fffdfa"
  ink: "#252523"
  muted: "#5e5b54"
  border: "#d8d0c1"
  cobalt: "#2757a5"
  cobalt-hover: "#1c427f"
  selected: "#e2eafb"
  red: "#ad3934"
  yellow: "#e5bf35"
  violet: "#755191"
typography:
  display:
    fontFamily: "Jost, Futura, Avenir Next, sans-serif"
    fontWeight: 600
    letterSpacing: "-0.03em"
  body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    lineHeight: 1.5
  mono:
    fontFamily: "Maple Mono, ui-monospace, monospace"
rounded:
  sm: "0.375rem"
  md: "0.5rem"
  lg: "0.75rem"
spacing:
  1: "0.25rem"
  2: "0.5rem"
  3: "0.75rem"
  4: "1rem"
  6: "1.5rem"
  8: "2rem"
components:
  button-primary:
    backgroundColor: "{colors.cobalt}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
---

# Design System: dstask

## Overview

**Creative North Star: Colourful workbench.** *Composition VIII* by Wassily Kandinsky is the literal welcome on the private sign-in page. Inside the workspace, the painting's warm ground, dark rules, and controlled colour accents make tasks and notes feel like parts of the same place. The work itself remains visually quiet.

## Colors

Paper (`canvas`) surrounds off-white working surfaces. Near-black ink carries text. Cobalt marks actions, links, focus, and selection. Red is reserved for urgency and errors; yellow and violet are decorative accents or project colours. User-selected project colours take precedence over automatic suggestions. Source values live in `web/src/lib/styles/tokens.css`.

## Typography

Self-hosted Jost sets the wordmark, page and section headings, navigation, buttons, and note titles. System UI remains the reading face for task and note content. Monospace is for dates, keyboard shortcuts, code, and timer digits.

## Layout

The sign-in is a two-part artwork and action composition on wide screens. On phones the artwork appears above the sign-in form, with the action visible in the first viewport. Task and notes views keep their current compact workflows and responsive layouts.

## Elevation & Depth

The sign-in art has a soft framed shadow. Work surfaces rely mostly on tonal separation and fine borders; the capture box has only a very light lift.

## Shapes

Fine rules, circles, and an occasional arc reference the painting. They support hierarchy and status without obscuring content. Controls use modest radii; small circles carry colour markers.

## Components

Primary buttons use cobalt with white text and a darker hover. Selected navigation uses pale blue with deep blue text. Task and note surfaces remain off-white. Inputs receive a visible cobalt focus ring.

## Do's and Don'ts

- Do make sign-in artwork prominent and credit Kandinsky.
- Do use Jost for navigation and headings, and preserve the plain reading face for dense content.
- Do use colour to distinguish action, selection, and urgency.
- Don't place text over the painting or add a slogan to the sign-in.
- Don't apply this light identity to the separate Workouts interface.
