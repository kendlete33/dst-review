# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary user is the owner of this app, a software engineer using it for personal task management.

## Product Purpose

Provide a web app for managing the user's tasks and notes. Success means the user can quickly capture, organize, prioritize, and complete work from one hosted workspace.

## Positioning

The app presents tasks and notes in a hosted web workspace. The current app is implemented in `web/`.

## Operating Context

The web app runs as a SvelteKit service with a PostgreSQL database. Local development is supported from the `web/` directory.

## Capabilities and Constraints

- Current capabilities include task views, projects, Markdown notes, and Pomodoro timers.
- The web app is the active product.

## Product Principles

- Keep the workflow useful for one software engineer managing personal work.
- Keep the product local while that remains the user's intent.
- Make task capture and day-to-day task handling efficient.
- Preserve a path to change the task backend if dstask stops serving the product.
