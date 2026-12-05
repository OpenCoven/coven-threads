import { headingText } from './heading-text.mjs';

function inlineText(tokens) {
  return tokens.map(token => {
    if (token.type === 'br') return ' ';
    return token.tokens ? inlineText(token.tokens) : headingText([token]);
  }).join('');
}

// Use visible Markdown text so snippets do not expose link destinations.
export function searchText(tokens) {
  return tokens.map(token => {
    if (token.type === 'html' || token.type === 'space') return '';
    if (token.type === 'list') return token.items.map(item => searchText(item.tokens)).join(' ');
    if (token.type === 'table') return [...token.header, ...token.rows.flat()].map(cell => inlineText(cell.tokens)).join(' ');
    if (token.type === 'blockquote') return searchText(token.tokens);
    return token.tokens ? inlineText(token.tokens) : (token.text ?? '');
  }).join(' ').replace(/\s+/g, ' ').trim();
}

// Keep paragraph boundaries and distinguish prose from inline code for ranking.
// Full visible text remains intact for display and code/filename-only searches.
export function searchPassages(tokens) {
  function proseText(tokens) {
    return tokens.map(token => {
      if (['codespan', 'html', 'image'].includes(token.type)) return ' ';
      return token.tokens ? proseText(token.tokens) : inlineText([token]);
    }).join('').replace(/\s+/g, ' ').trim();
  }
  return tokens.flatMap(token => {
    if (token.type === 'list') return token.items.flatMap(item => searchPassages(item.tokens));
    if (token.type === 'blockquote') return searchPassages(token.tokens);
    if (['paragraph', 'text'].includes(token.type) && token.tokens) {
      return [{ text: inlineText(token.tokens).replace(/\s+/g, ' ').trim(), prose: proseText(token.tokens) }];
    }
    return [];
  });
}
