import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Marked } from 'marked';
import { searchText, searchPassages } from './search-index.mjs';

test('search excerpts use visible link labels instead of Markdown destinations', () => {
  const tokens = new Marked().lexer('Read [the approval guide](https://example.invalid/hidden-destination) and **fresh evidence**.');
  assert.equal(searchText(tokens), 'Read the approval guide and fresh evidence.');
});

test('search text preserves list, table and literal code content', () => {
  const tokens = new Marked().lexer('# Contract\n\n- Fresh approval\n- Live evidence\n\n| State | Result |\n| --- | --- |\n| Holds | Permit |\n\n`<permit>` &amp; audit');
  assert.equal(searchText(tokens), 'Contract Fresh approval Live evidence State Result Holds Permit <permit> & audit');
});

test('hard line breaks separate words in search text', () => {
  assert.equal(searchText(new Marked().lexer('First line  \nSecond line')), 'First line Second line');
});

test('prose passages distinguish filename matches while retaining their visible text', () => {
  const tokens = new Marked().lexer('## Approval reference\n\nSee `PHASE-5-APPROVAL.md`.\n\n- Human **approval** requires `live` evidence.\n\n```text\napproval code only\n```');
  assert.deepEqual(searchPassages(tokens), [
    { text: 'See PHASE-5-APPROVAL.md.', prose: 'See .' },
    { text: 'Human approval requires live evidence.', prose: 'Human approval requires evidence.' },
  ]);
});
