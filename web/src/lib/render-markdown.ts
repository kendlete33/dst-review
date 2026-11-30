import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js/lib/common';
import dockerfile from 'highlight.js/lib/languages/dockerfile';

hljs.registerLanguage('dockerfile', dockerfile);

function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

const markdown = new MarkdownIt({
	html: false,
	linkify: true,
	breaks: true,
	highlight(source, language) {
		if (source.length > 50_000) return escapeHtml(source);
		if (language && hljs.getLanguage(language)) {
			try {
				return hljs.highlight(source, { language, ignoreIllegals: true }).value;
			} catch {
				return escapeHtml(source);
			}
		}
		try {
			return hljs.highlightAuto(source).value;
		} catch {
			return escapeHtml(source);
		}
	}
});

markdown.inline.ruler.before('link', 'wikilink', (state, silent) => {
	if (state.src.charCodeAt(state.pos) !== 0x5b || state.src.charCodeAt(state.pos + 1) !== 0x5b) return false;
	const match = state.src.slice(state.pos).match(/^\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/);
	if (!match) return false;
	if (!silent) {
		const token = state.push('wikilink', '', 0);
		token.meta = { targetTitle: match[1].trim(), displayText: match[2]?.trim() || match[1].trim() };
	}
	state.pos += match[0].length;
	return true;
});

markdown.renderer.rules.wikilink = (tokens, idx, _options, env) => {
	const meta = tokens[idx].meta as { targetTitle: string; displayText: string } | null;
	const targetTitle = meta?.targetTitle ?? '';
	const displayText = meta?.displayText ?? '';
	const notes = (env && env.notes) as Array<{ id: string; title: string }> | undefined;
	const target = notes?.find((n) => n.title.toLowerCase() === targetTitle.toLowerCase());
	if (target) {
		return `<a class="wikilink" href="/notes?note=${encodeURIComponent(target.id)}" data-note-id="${target.id}" title="Open note '${escapeHtml(target.title)}'">${escapeHtml(displayText)}</a>`;
	}
	return `<span class="wikilink wikilink-unresolved" title="Note '${escapeHtml(targetTitle)}' does not exist yet">${escapeHtml(displayText)}</span>`;
};

markdown.renderer.rules.fence = (tokens, idx, options) => {
	const token = tokens[idx];
	const info = token.info ? token.info.trim() : '';
	const lang = info ? info.split(/\s+/)[0] : '';
	const highlighted = options.highlight ? options.highlight(token.content, lang, '') : escapeHtml(token.content);
	const langClass = lang ? ` language-${escapeHtml(lang)}` : '';
	const langLabel = lang || 'text';
	return `<div class="code-fence-wrapper">
  <div class="code-fence-header">
    <span class="code-fence-lang">${escapeHtml(langLabel)}</span>
    <button type="button" class="code-copy-btn" aria-label="Copy code" data-code="${escapeHtml(token.content)}">
      <span class="copy-label">Copy</span>
    </button>
  </div>
  <pre class="code-fence-pre"><code class="hljs${langClass}">${highlighted}</code></pre>
</div>`;
};

export function renderMarkdown(source: string, notes?: Array<{ id: string; title: string }>) {
	return markdown.render(source, { notes });
}
