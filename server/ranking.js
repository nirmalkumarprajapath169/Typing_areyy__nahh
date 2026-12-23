function rankRacePlayers(players) {
  const scored = players.map(player => ({
    id: player.id,
    name: player.name,
    finishTime: player.finishTime,
    wpm: player.rawWpm,
    accuracy: player.rawAccuracy,
    score: player.rawWpm * (player.rawAccuracy / 100)
  }));
  const eligible = scored.filter(player => player.accuracy >= 80)
    .sort((a, b) => b.score - a.score || a.finishTime - b.finishTime);
  const leaderboard = eligible.map((player, index) => ({ ...player, rank: index + 1 }));
  const unranked = scored.filter(player => player.accuracy < 80).map(player => ({ ...player, rank: null }));
  return { leaderboard, unranked };
}

export { rankRacePlayers };
