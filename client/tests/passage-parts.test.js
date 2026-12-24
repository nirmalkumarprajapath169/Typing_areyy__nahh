import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitEnglishPassage } from '../src/passage-parts.js';

test('English words and spaces retain their original scoring indices', () => {
  const passage = 'Hello,  world! Next word.';
  const parts = splitEnglishPassage(passage);
  assert.deepEqual(parts.map(part => [part.text, part.start, part.isWord]), [
    ['Hello,', 0, true], ['  ', 6, false], ['world!', 8, true],
    [' ', 14, false], ['Next', 15, true], [' ', 19, false], ['word.', 20, true]
  ]);
  assert.equal(parts.map(part => part.text).join(''), passage);
  for (const part of parts) assert.equal(passage.slice(part.start, part.start + part.text.length), part.text);
});
