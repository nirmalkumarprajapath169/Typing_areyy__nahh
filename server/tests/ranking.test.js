import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankRacePlayers } from '../ranking.js';

const player = (id, rawWpm, rawAccuracy, finishTime) => ({
  id, name: `Player ${id}`, rawWpm, rawAccuracy, finishTime
});

test('a faster but less accurate player can lose on the combined score', () => {
  const { leaderboard } = rankRacePlayers([
    player('fast', 120, 80, 900),
    player('accurate', 100, 99, 1200)
  ]);
  assert.equal(leaderboard[0].id, 'accurate');
  assert.equal(leaderboard[0].score, 99);
  assert.equal(leaderboard[1].score, 96);
});

test('equal scores use faster finish time as the tiebreaker', () => {
  const { leaderboard } = rankRacePlayers([
    player('later', 100, 80, 1200),
    player('earlier', 80, 100, 900)
  ]);
  assert.equal(leaderboard[0].score, 80);
  assert.equal(leaderboard[1].score, 80);
  assert.equal(leaderboard[0].id, 'earlier');
});

test('accuracy below 80 percent is unranked even when its displayed rounding could reach 80', () => {
  const { leaderboard, unranked } = rankRacePlayers([
    player('eligible', 50, 80, 1000),
    player('below', 200, 79.999, 800)
  ]);
  assert.deepEqual(leaderboard.map(entry => entry.id), ['eligible']);
  assert.equal(unranked[0].id, 'below');
  assert.equal(unranked[0].rank, null);
  assert.equal(unranked[0].score, 159.998);
});

test('scores use unrounded speed and accuracy values', () => {
  const { leaderboard } = rankRacePlayers([player('fractional', 83.127, 94.375, 1000)]);
  assert.equal(leaderboard[0].score, 83.127 * (94.375 / 100));
});
