import { test } from 'node:test';
import assert from 'node:assert/strict';
import { englishPassages, codePassages } from '../passages.js';

const proseWordCount = text => (text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)?/gu) || []).length;
const codeWordCount = text => text.trim().split(/\s+/u).length;

test('every English category has eight distinct natural passages of 70 to 100 words', () => {
  assert.deepEqual(Object.keys(englishPassages).sort(), ['General English', 'Programming', 'Technology']);
  assert.equal(new Set(Object.values(englishPassages).flat()).size, 24, 'English passages must be unique across categories');
  for (const [category, passages] of Object.entries(englishPassages)) {
    assert.equal(passages.length, 8, `${category} passage count`);
    assert.equal(new Set(passages).size, passages.length, `${category} duplicate passage`);
    for (const [index, passage] of passages.entries()) {
      const words = proseWordCount(passage);
      assert.ok(words >= 70 && words <= 100, `${category} passage ${index + 1} has ${words} words`);
    }
  }
});

test('every code language has eight distinct, 70 to 100 word snippets of 15 to 25 lines', () => {
  assert.deepEqual(Object.keys(codePassages).sort(), ['C', 'HTML/CSS', 'Java', 'JavaScript', 'Python']);
  assert.equal(new Set(Object.values(codePassages).flat()).size, 40, 'Code passages must be unique across languages');
  for (const [language, passages] of Object.entries(codePassages)) {
    assert.equal(passages.length, 8, `${language} passage count`);
    assert.equal(new Set(passages).size, passages.length, `${language} duplicate passage`);
    for (const [index, passage] of passages.entries()) {
      const words = codeWordCount(passage);
      const lines = passage.trim().split('\n').length;
      assert.ok(words >= 70 && words <= 100, `${language} passage ${index + 1} has ${words} words`);
      assert.ok(lines >= 15 && lines <= 25, `${language} passage ${index + 1} has ${lines} lines`);
    }
  }
});
