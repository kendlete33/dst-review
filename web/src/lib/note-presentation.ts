function escapeHtml(value: string): string {
 return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
}

function highlightInline(source: string): string {
 const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\[[^\]\n]+\]\([^)\n]+\)|\*[^*\n]+\*|_[^_\n]+_)/g;
 let result = '';
 let cursor = 0;
 for (const match of source.matchAll(pattern)) {
  const index = match.index ?? 0;
  result += escapeHtml(source.slice(cursor, index));
  const token = match[0];
  const kind = token.startsWith('`') ? 'code' : token.startsWith('[') ? 'link' : token.startsWith('**') || token.startsWith('__') ? 'strong' : 'emphasis';
  result += `<span class="md-${kind}">${escapeHtml(token)}</span>`;
  cursor = index + token.length;
 }
 return result + escapeHtml(source.slice(cursor));
}

/** Keeps every Markdown character in place so the highlight layer tracks the textarea caret. */
export function highlightMarkdown(source: string): string {
 let fence = '';
 return source.split('\n').map((line) => {
  const marker = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/);
  if (marker && (!fence || marker[2][0] === fence[0] && marker[2].length >= fence.length && !marker[3].trim())) {
   fence = fence ? '' : marker[2];
   return `<span class="md-fence">${escapeHtml(line)}</span>`;
  }
  if (fence) return `<span class="md-code-line">${escapeHtml(line)}</span>`;
  const heading = line.match(/^(\s{0,3})(#{1,6})(\s+)(.*)$/);
  if (heading) return `${escapeHtml(heading[1])}<span class="md-marker">${escapeHtml(heading[2])}</span>${escapeHtml(heading[3])}<span class="md-heading">${highlightInline(heading[4])}</span>`;
  const list = line.match(/^(\s*)([-+*]|\d+[.)])(\s+)(.*)$/);
  if (list) return `${escapeHtml(list[1])}<span class="md-marker">${escapeHtml(list[2])}</span>${escapeHtml(list[3])}${highlightInline(list[4])}`;
  const quote = line.match(/^(\s*)(>)(\s?)(.*)$/);
  if (quote) return `${escapeHtml(quote[1])}<span class="md-marker">&gt;</span>${escapeHtml(quote[3])}<span class="md-quote">${highlightInline(quote[4])}</span>`;
  return highlightInline(line);
 }).join('\n');
}

/** Note summaries arrive newest first. Keep an explicit selection when it still exists. */
export function chooseNoteId(notes: { id: string; folderPath: string | null }[], requestedId: string, folder: string): string | null {
 if (requestedId && notes.some((note) => note.id === requestedId)) return requestedId;
 return notes.find((note) => !folder || note.folderPath === folder || note.folderPath?.startsWith(`${folder}/`))?.id ?? null;
}
