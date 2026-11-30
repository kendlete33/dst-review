/**
 * After a task is saved, SvelteKit moves focus to the document. The caret should come back
 * to the capture field when that happens, and stay where the user put it otherwise.
 */
export function shouldReturnCaptureFocus<T>(active: T | null, field: T, takenFrom: readonly (T | null)[]): boolean {
 if (active === field) return false;
 if (active === null) return true;
 return takenFrom.includes(active);
}
