import MarkdownIt from 'markdown-it';

export type TaskTitlePart =
	| { type: 'text' | 'code'; text: string }
	| { type: 'link'; text: string; href: string };

const markdown = new MarkdownIt({ html: false, linkify: false }).disable([
	'emphasis', 'strikethrough', 'image', 'autolink'
]);

export function parseTaskTitle(source: string): TaskTitlePart[] {
	const tokens = markdown.parseInline(source, {})[0]?.children ?? [];
	const parts: TaskTitlePart[] = [];
	const addText = (text: string) => {
		const previous = parts.at(-1);
		if (previous?.type === 'text') previous.text += text;
		else parts.push({ type: 'text', text });
	};

	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		if (token.type === 'code_inline') {
			parts.push({ type: 'code', text: token.content });
		} else if (token.type === 'link_open') {
			const href = String(token.attrGet('href') ?? '');
			let text = '';
			while (++i < tokens.length && tokens[i].type !== 'link_close') text += String(tokens[i].content);
			parts.push({ type: 'link', text, href });
		} else if (token.type === 'text') {
			addText(token.content);
		}
	}
	return parts;
}
