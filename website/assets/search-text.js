function matches(text, query) {
  const needle = query.trim();
  if (!needle) return [][Symbol.iterator]();
  const literal = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.matchAll(new RegExp(literal, 'giu'));
}

export function hasMatch(text, query) {
  return !matches(text, query).next().done;
}

export function excerpt(text, query, limit = 180, passages = []) {
  const preferred = passages.find(passage => hasMatch(passage.prose, query));
  const source = (preferred?.text ?? text).replace(/\s+/g, ' ').trim();
  const first = matches(source, query).next().value;
  const match = first?.index ?? -1;
  const matchLength = first?.[0].length ?? 0;
  let start = Math.max(0, match - 60);
  if (start > 0) {
    const space = source.indexOf(' ', start);
    if (space >= 0 && space < match) start = space + 1;
  }
  let end = Math.min(source.length, start + Math.max(limit, matchLength + 60));
  if (end < source.length) {
    const space = source.lastIndexOf(' ', end);
    if (space > Math.max(start, match + matchLength)) end = space;
  }
  return (start ? '…' : '') + source.slice(start, end) + (end < source.length ? '…' : '');
}

export function highlightMatches(text, query) {
  const parts = [];
  let cursor = 0;
  for (const match of matches(text, query)) {
    if (match.index > cursor) parts.push({ text: text.slice(cursor, match.index), match: false });
    parts.push({ text: match[0], match: true });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), match: false });
  return parts;
}
