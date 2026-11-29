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
