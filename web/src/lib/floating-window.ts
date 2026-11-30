/**
 * Thin wrapper around Document Picture-in-Picture: a real always-on-top window the
 * operating system keeps above other applications. Chromium only, so every caller must
 * check `supportsFloatingWindow()` first and carry on happily without it.
 */
interface DocumentPictureInPicture {
	requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
}

function api(): DocumentPictureInPicture | null {
	if (typeof window === 'undefined') return null;
	return (window as unknown as { documentPictureInPicture?: DocumentPictureInPicture }).documentPictureInPicture ?? null;
}

export function supportsFloatingWindow(): boolean {
	return api() !== null;
}

/** Must be called from a user gesture; the browser refuses otherwise. */
export async function openFloatingWindow(options: { width: number; height: number }): Promise<Window | null> {
	const pictureInPicture = api();
	if (!pictureInPicture) return null;
	const floating = await pictureInPicture.requestWindow(options);
	copyStyles(document, floating.document);
	return floating;
}

/** The new document starts bare, so the app's tokens and component styles have to be carried over. */
function copyStyles(from: Document, to: Document) {
	for (const sheet of from.styleSheets) {
		try {
			const style = to.createElement('style');
			style.textContent = [...sheet.cssRules].map((rule) => rule.cssText).join('');
			to.head.append(style);
		} catch {
			// Cross-origin sheets hide their rules, so re-link them instead.
			if (!sheet.href) continue;
			const link = to.createElement('link');
			link.rel = 'stylesheet';
			link.href = sheet.href;
			to.head.append(link);
		}
	}
	to.adoptedStyleSheets = [...from.adoptedStyleSheets];
}
