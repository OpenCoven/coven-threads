import { test } from 'node:test';
import assert from 'node:assert/strict';
import { excerpt, hasMatch, highlightMatches } from './assets/search-text.js';

test('excerpts include a late body match with surrounding context', () => {
  const text = 'Earlier material. '.repeat(40) + 'Human approval requires fresh evidence. ' + 'Later material. '.repeat(40);
  const preview = excerpt(text, 'approval');
  assert.ok(preview.includes('Human approval requires fresh evidence.'));
  assert.ok(preview.startsWith('…') && preview.endsWith('…'));
  assert.ok(preview.length <= 182);
});

test('title-only matches still show a bounded introduction', () => {
  assert.equal(excerpt('A short introduction.', 'approval'), 'A short introduction.');
  assert.ok(excerpt('Introductory words. '.repeat(40), 'approval').length <= 182);
});

test('highlighting preserves case and treats punctuation literally', () => {
  assert.deepEqual(highlightMatches('C++ and c++ are literal; c is separate.', 'c++'), [
    { text: 'C++', match: true }, { text: ' and ', match: false },
    { text: 'c++', match: true }, { text: ' are literal; c is separate.', match: false },
  ]);
});

test('untrusted markup remains plain text in highlight segments', () => {
  const text = '<img src=x onerror=alert(1)> Approval <script>bad()</script>';
  const parts = highlightMatches(text, 'approval');
  assert.equal(parts.map(p => p.text).join(''), text);
  assert.deepEqual(parts.filter(p => p.match), [{ text: 'Approval', match: true }]);
});

test('empty queries terminate without dropping text', () => {
  assert.deepEqual(highlightMatches('Keep this text.', ' '), [{ text: 'Keep this text.', match: false }]);
});

test('Unicode case conversion before a match does not shift its boundaries', () => {
  assert.deepEqual(highlightMatches('İ approval', 'approval'), [
    { text: 'İ ', match: false }, { text: 'approval', match: true },
  ]);
});

test('selection and highlighting share the same Unicode case matching', () => {
  for (const [text, query] of [['S', 'ſ'], ['İ', 'i'], ['Approval', 'APPROVAL']]) {
    assert.equal(hasMatch(text, query), highlightMatches(text, query).some(part => part.match));
  }
});

test('excerpts prefer matching prose over filenames and keep code-only matches available', () => {
  const text = 'See PHASE-5-APPROVAL.md. Human approval requires live evidence.';
  const passages = [
    { text: 'See PHASE-5-APPROVAL.md.', prose: 'See .' },
    { text: 'Human approval requires live evidence.', prose: 'Human approval requires evidence.' },
  ];
  assert.equal(excerpt(text, 'approval', 180, passages), 'Human approval requires live evidence.');
  assert.ok(excerpt(text, 'PHASE-5', 180, passages).includes('PHASE-5-APPROVAL.md'));
});
