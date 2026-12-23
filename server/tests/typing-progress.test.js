import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { io } from 'socket.io-client';

async function availablePort() {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

function event(socket, name, predicate = () => true, timeout = 12000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(name, listener); reject(new Error(`Timed out waiting for ${name}`)); }, timeout);
    const listener = payload => { if (!predicate(payload)) return; clearTimeout(timer); resolve(payload); };
    socket.on(name, listener);
  });
}

test('interleaved players keep typing after the other player updates or finishes', async t => {
  const port = await availablePort();
  const child = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: String(port), MONGODB_URI: '' }, stdio: 'ignore' });
  t.after(() => child.kill());
  const clients = [io(`http://127.0.0.1:${port}`), io(`http://127.0.0.1:${port}`)];
  t.after(() => clients.forEach(client => client.close()));
  await Promise.all(clients.map(client => event(client, 'connect')));
  const [host, guest] = clients;
  const createdP = event(host, 'room-created'); host.emit('create-room', { name: 'Host' });
  const created = await createdP;
  assert.equal(created.room.settings.mode, 'English');
  const joinedP = event(guest, 'room-joined'); guest.emit('join-room', { name: 'Guest', roomCode: created.room.code }); await joinedP;
  for (const client of clients) { const update = event(host, 'room-updated', room => room.players.find(player => player.id === client.id)?.ready); client.emit('player-ready', true); await update; }
  const countdownP = event(host, 'countdown-started'); host.emit('start-race');
  const countdown = await countdownP;
  assert.ok(countdown.remainingMs > 0 && countdown.remainingMs <= 3000);
  const startedP = event(host, 'race-started'); const started = await startedP;
  assert.ok(started.elapsedMs >= 0);
  await new Promise(resolve => setTimeout(resolve, 3100));
  let passage = started.passage;
  const startNextRace = async () => {
    const reset = event(guest, 'race-again'); host.emit('race-again'); const resetRoom = (await reset).room;
    assert.equal('passage' in resetRoom, false);
    assert.equal(resetRoom.settings.mode, 'English');
    for (const client of clients) { const update = event(host, 'room-updated', room => room.players.find(player => player.id === client.id)?.ready); client.emit('player-ready', true); await update; }
    const start = event(host, 'race-started'); host.emit('start-race'); passage = (await start).passage;
    await new Promise(resolve => setTimeout(resolve, 3100));
  };
  for (const [first, second] of [[host, guest], [guest, host]]) {
    const firstUpdate = event(first, 'progress-updated', update => update.playerId === first.id && update.progress > 0);
    first.emit('typing-progress', { typed: passage.slice(0, 6) }); await firstUpdate;
    const otherUpdate = event(first, 'progress-updated', update => update.playerId === second.id && update.progress > 0);
    second.emit('typing-progress', { typed: passage.slice(0, 5) }); await otherUpdate;
    const firstFinished = event(host, 'player-finished', player => player.playerId === first.id);
    first.emit('typing-progress', { typed: passage }); await firstFinished;
    const secondFinished = event(host, 'player-finished', player => player.playerId === second.id);
    second.emit('typing-progress', { typed: passage }); await secondFinished;
    if (first === host) await startNextRace();
  }
  const codeRoomP = event(host, 'room-created');
  host.emit('create-room', { name: 'Host', mode: 'Code', language: 'Python' });
  const codeRoom = await codeRoomP;
  assert.equal(codeRoom.room.settings.mode, 'Code');
  assert.equal(codeRoom.room.settings.language, 'Python');
  assert.equal('passage' in codeRoom.room, false);
  const codeJoinP = event(guest, 'room-joined');
  guest.emit('join-room', { name: 'Guest', roomCode: codeRoom.room.code });
  const joinedCode = await codeJoinP;
  assert.equal('passage' in joinedCode.room, false);
  assert.deepEqual(joinedCode.room.settings, codeRoom.room.settings);
  for (const client of clients) {
    const readyP = event(host, 'room-updated', room => room.players.find(player => player.id === client.id)?.ready);
    client.emit('player-ready', true);
    await readyP;
  }
  const codeStartP = event(host, 'race-started');
  host.emit('start-race');
  const codeStarted = await codeStartP;
  assert.match(codeStarted.passage, /\n/);
  await new Promise(resolve => setTimeout(resolve, 3100));
  for (const client of clients) {
    const finishedP = event(host, 'player-finished', player => player.playerId === client.id);
    client.emit('typing-progress', { typed: codeStarted.passage });
    await finishedP;
  }
});

test('race again selects a hidden, non-repeating passage for three English and Code races', async t => {
  const port = await availablePort();
  const child = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: String(port), MONGODB_URI: '' }, stdio: 'ignore' });
  t.after(() => child.kill());
  const [host, guest] = [io(`http://127.0.0.1:${port}`), io(`http://127.0.0.1:${port}`)];
  t.after(() => { host.close(); guest.close(); });
  await Promise.all([host, guest].map(client => event(client, 'connect')));
  const health = await fetch(`http://127.0.0.1:${port}/api/health`).then(response => response.json());
  assert.equal(health.database, 'disabled');
  const recentResults = await fetch(`http://127.0.0.1:${port}/api/results`);
  assert.equal(recentResults.status, 503);

  for (const options of [{ mode: 'English' }, { mode: 'Code', language: 'JavaScript' }]) {
    const createdP = event(host, 'room-created');
    host.emit('create-room', { name: 'Host', ...options });
    const created = await createdP;
    const joinedP = event(guest, 'room-joined');
    guest.emit('join-room', { name: 'Guest', roomCode: created.room.code });
    const joined = await joinedP;
    assert.equal('passage' in created.room, false);
    assert.equal('passage' in joined.room, false);

    let previousPassage;
    for (let race = 0; race < 3; race++) {
      for (const client of [host, guest]) {
        const readyP = event(host, 'room-updated', room => room.players.find(player => player.id === client.id)?.ready);
        client.emit('player-ready', true);
        await readyP;
      }
      const countdownHostP = event(host, 'countdown-started');
      const countdownGuestP = event(guest, 'countdown-started');
      host.emit('start-race');
      const [countdownHost, countdownGuest] = await Promise.all([countdownHostP, countdownGuestP]);
      assert.equal('passage' in countdownHost, false);
      assert.equal('passage' in countdownGuest, false);

      const startedHostP = event(host, 'race-started');
      const startedGuestP = event(guest, 'race-started');
      const [startedHost, startedGuest] = await Promise.all([startedHostP, startedGuestP]);
      assert.equal(startedGuest.passage, startedHost.passage);
      assert.notEqual(startedHost.passage, previousPassage);
      previousPassage = startedHost.passage;

      const hostFinishedP = event(host, 'player-finished', player => player.playerId === host.id);
      const guestFinishedP = event(host, 'player-finished', player => player.playerId === guest.id);
      let roomCompleted = false;
      const completedP = event(host, 'race-completed').then(payload => { roomCompleted = true; return payload; });
      host.emit('typing-progress', { typed: startedHost.passage });
      await hostFinishedP;
      await new Promise(resolve => setTimeout(resolve, 20));
      assert.equal(roomCompleted, false, 'the first finisher must not end the room or reveal a winner');
      guest.emit('typing-progress', { typed: startedGuest.passage });
      await guestFinishedP;
      const result = await completedP;
      for (const [index, player] of result.leaderboard.entries()) {
        assert.equal(player.rank, index + 1);
        assert.equal(player.score, player.wpm * (player.accuracy / 100));
      }

      if (race < 2) {
        const hostAgainP = event(host, 'race-again');
        const guestAgainP = event(guest, 'race-again');
        host.emit('race-again');
        const [hostAgain, guestAgain] = await Promise.all([hostAgainP, guestAgainP]);
        for (const reset of [hostAgain.room, guestAgain.room]) {
          assert.equal('passage' in reset, false);
          assert.equal(reset.settings.mode, options.mode);
          assert.equal(reset.settings.language, options.language ?? null);
          assert.ok(reset.players.every(player => player.progress === 0 && player.typed === '' && !player.finished));
        }
      }
    }
  }
});

test('races still complete while the configured MongoDB server is unavailable', async t => {
  const port = await availablePort();
  const child = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: String(port), MONGODB_URI: 'mongodb://127.0.0.1:1/typing_arena' }, stdio: 'ignore' });
  t.after(() => child.kill());
  const [host, guest] = [io(`http://127.0.0.1:${port}`), io(`http://127.0.0.1:${port}`)];
  t.after(() => { host.close(); guest.close(); });
  await Promise.all([host, guest].map(client => event(client, 'connect')));
  const deadline = Date.now() + 12000;
  let health;
  do {
    health = await fetch(`http://127.0.0.1:${port}/api/health`).then(response => response.json());
    if (health.database === 'disconnected') break;
    await new Promise(resolve => setTimeout(resolve, 100));
  } while (Date.now() < deadline);
  assert.equal(health.database, 'disconnected');
  const unavailable = await fetch(`http://127.0.0.1:${port}/api/results`);
  assert.equal(unavailable.status, 503);

  const createdP = event(host, 'room-created'); host.emit('create-room', { name: 'Offline host' });
  const created = await createdP;
  const joinedP = event(guest, 'room-joined'); guest.emit('join-room', { name: 'Offline guest', roomCode: created.room.code }); await joinedP;
  for (const client of [host, guest]) {
    const readyP = event(host, 'room-updated', room => room.players.find(player => player.id === client.id)?.ready);
    client.emit('player-ready', true); await readyP;
  }
  const startedP = event(host, 'race-started'); host.emit('start-race');
  const started = await startedP;
  const hostFinishedP = event(host, 'player-finished', player => player.playerId === host.id);
  const guestFinishedP = event(host, 'player-finished', player => player.playerId === guest.id);
  const completedP = event(host, 'race-completed');
  host.emit('typing-progress', { typed: started.passage });
  guest.emit('typing-progress', { typed: started.passage });
  await Promise.all([hostFinishedP, guestFinishedP, completedP]);
});
