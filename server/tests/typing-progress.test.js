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
  const child = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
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
  const passage = created.room.passage;
  const startNextRace = async () => {
    const reset = event(guest, 'race-again'); host.emit('race-again'); await reset;
    for (const client of clients) { const update = event(host, 'room-updated', room => room.players.find(player => player.id === client.id)?.ready); client.emit('player-ready', true); await update; }
    const start = event(host, 'race-started'); host.emit('start-race'); await start;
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
  assert.match(codeRoom.room.passage, /\n/);
  const codeJoinP = event(guest, 'room-joined');
  guest.emit('join-room', { name: 'Guest', roomCode: codeRoom.room.code });
  const joinedCode = await codeJoinP;
  assert.equal(joinedCode.room.passage, codeRoom.room.passage);
  assert.deepEqual(joinedCode.room.settings, codeRoom.room.settings);
  for (const client of clients) {
    const readyP = event(host, 'room-updated', room => room.players.find(player => player.id === client.id)?.ready);
    client.emit('player-ready', true);
    await readyP;
  }
  const codeStartP = event(host, 'race-started');
  host.emit('start-race');
  await codeStartP;
  await new Promise(resolve => setTimeout(resolve, 3100));
  for (const client of clients) {
    const finishedP = event(host, 'player-finished', player => player.playerId === client.id);
    client.emit('typing-progress', { typed: codeRoom.room.passage });
    await finishedP;
  }
});
