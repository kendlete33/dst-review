export type NoteDocument = Record<string, unknown> & { type: 'doc' };

export const EMPTY_NOTE_DOCUMENT: NoteDocument = { type: 'doc', content: [{ type: 'paragraph' }] };

export function extractPlainText(document: unknown): string {
	const parts: string[] = [];
	function visit(value: unknown): void {
		if (!value || typeof value !== 'object') return;
		if (Array.isArray(value)) { for (const child of value) visit(child); return; }
		const node = value as Record<string, unknown>;
		if (typeof node.text === 'string') parts.push(node.text);
		if (Array.isArray(node.content)) {
			for (const child of node.content) {
				visit(child);
				if (child && typeof child === 'object' && !Array.isArray(child) && ['paragraph', 'heading', 'codeBlock', 'blockquote', 'listItem'].includes(String((child as Record<string, unknown>).type))) parts.push('\n');
			}
		}
	}
	visit(document);
	return parts.join('').replace(/\n{3,}/g, '\n\n').trim();
}
