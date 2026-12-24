import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import { Zap, Users, Copy } from 'lucide-react';
import { splitEnglishPassage } from './passage-parts.js';
import './style.css';

const socket = io(import.meta.env.VITE_SOCKET_URL || 'https://typing-arena-backend-yfcm.onrender.com', { autoConnect: false, transports: ['websocket', 'polling'] });
const palette = ['#e05b62', '#7562d9', '#20a889', '#e79a36', '#368cc4', '#c04f98', '#718d39', '#d36e35'];

function App() {
  const [name, setName] = useState(''), [mode, setMode] = useState('English'), [language, setLanguage] = useState('JavaScript'), [room, setRoom] = useState(null), [code, setCode] = useState(() => new URLSearchParams(location.search).get('room')?.toUpperCase() || ''), [typed, setTyped] = useState(''), [error, setError] = useState(''), [copyStatus, setCopyStatus] = useState(''), [count, setCount] = useState(0), [countdownAt, setCountdownAt] = useState(0), [goVisible, setGoVisible] = useState(false), [windowFocused, setWindowFocused] = useState(document.hasFocus()), [results, setResults] = useState([]), [unranked, setUnranked] = useState([]), [finishers, setFinishers] = useState([]), [raceStartedAt, setRaceStartedAt] = useState(0), [now, setNow] = useState(performance.now());
  const inputRef = useRef(null), passageRef = useRef(null), textRef = useRef(null), charRefs = useRef([]);
  useEffect(() => {
    const unavailable = () => setError('Room service is unavailable. The multiplayer server needs to be deployed and configured for this site.');
    socket.on('connect_error', unavailable); socket.on('disconnect', unavailable); socket.on('connect', () => setError(''));
    socket.on('room-created', x => { setRoom(x.room); setTyped(''); setResults([]); }); socket.on('room-joined', x => { setRoom(x.room); setTyped(''); setResults([]); }); socket.on('room-updated', setRoom); socket.on('error', x => setError(x.message));
    socket.on('countdown-started', x => { const deadline = performance.now() + Math.max(0, x.remainingMs); setCountdownAt(deadline); setCount(Math.max(1, Math.ceil((deadline - performance.now()) / 1000))); setRoom(r => r && ({ ...r, status: 'countdown' })); });
    socket.on('race-started', x => { setRoom(r => ({ ...r, ...x, status: 'racing' })); setRaceStartedAt(performance.now() - Math.max(0, x.elapsedMs || 0)); setTyped(''); setResults([]); setGoVisible(true); setTimeout(() => setGoVisible(false), 700); });
    socket.on('player-finished', x => setFinishers(old => old.some(p => p.playerId === x.playerId) ? old : [...old, x]));
    socket.on('progress-updated', x => setRoom(r => r && ({ ...r, players: r.players.map(p => p.id === x.playerId ? { ...p, ...x } : p) })));
    socket.on('race-completed', x => { setResults(x.leaderboard); setUnranked(x.unranked || []); setRoom(r => r && ({ ...r, status: 'completed' })); });
    socket.on('race-again', x => { if (passageRef.current) passageRef.current.scrollTop = 0; setRoom(x.room); setTyped(''); setResults([]); setUnranked([]); setFinishers([]); setCount(0); setCountdownAt(0); setRaceStartedAt(0); setGoVisible(false); });
    socket.connect(); const tick = setInterval(() => { const t = performance.now(); setNow(t); if (countdownAt) setCount(Math.max(1, Math.ceil((countdownAt - t) / 1000))); }, 50);
    return () => { clearInterval(tick); socket.disconnect(); };
  }, []);
  useEffect(() => {
    const focused = () => setWindowFocused(document.hasFocus());
    window.addEventListener('focus', focused); window.addEventListener('blur', focused);
    return () => { window.removeEventListener('focus', focused); window.removeEventListener('blur', focused); };
  }, []);
  useEffect(() => {
    const panel = passageRef.current;
    const text = textRef.current;
    if (!panel || !text || room?.status !== 'racing' || !room.passage) return;
    const cursor = charRefs.current[Math.min(typed.length, room.passage.length - 1)];
    if (!cursor) return;
    const lineHeight = Number.parseFloat(getComputedStyle(text).lineHeight) || 40;
    const textRect = text.getBoundingClientRect();
    const cursorLine = Math.max(0, Math.round((cursor.getBoundingClientRect().top - textRect.top) / lineHeight));
    const targetTop = cursorLine * lineHeight;
    if (Math.abs(panel.scrollTop - targetTop) > 1) panel.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, [typed, room?.status, room?.passage, room?.settings?.mode]);
  useEffect(() => {
    if (room?.status !== 'racing' || room.players.find(p => p.id === socket.id)?.finished) return;
    const frame = requestAnimationFrame(() => { const input = inputRef.current; if (input && !input.disabled) input.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(frame);
  }, [room?.status, room?.players]);
  useEffect(() => {
    if (room?.status !== 'racing' || room.players.find(p => p.id === socket.id)?.finished) return;
    const recoverFirstKey = e => {
      const input = inputRef.current;
      if (!input || input.disabled || document.activeElement === input || e.altKey || e.metaKey || (e.ctrlKey && e.key.toLowerCase() !== 'backspace')) return;
      if (e.key === 'Backspace') { e.preventDefault(); changeTyped(e.ctrlKey ? typed.replace(/\s*\S+\s*$/, '') : typed.slice(0, -1)); }
      else if (e.key.length === 1 && !e.ctrlKey) { e.preventDefault(); changeTyped(typed + e.key); }
      else return;
      input.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', recoverFirstKey, true);
    return () => window.removeEventListener('keydown', recoverFirstKey, true);
  }, [room, typed]);
  function create() { if (!socket.connected) return setError('Room service is unavailable. The multiplayer server needs to be deployed and configured for this site.'); setError(''); socket.emit('create-room', { name: name || 'Player', mode, language: mode === 'Code' ? language : undefined, category: 'Technology', difficulty: 'Medium' }); }
  function join() { if (!socket.connected) return setError('Room service is unavailable. The multiplayer server needs to be deployed and configured for this site.'); setError(''); socket.emit('join-room', { name: name || 'Player', roomCode: code.toUpperCase() }); }
  function changeTyped(value) { if (!room || room.status !== 'racing') return; const next = value.slice(0, room.passage.length); setTyped(next); socket.emit('typing-progress', { typed: next }); }
  function handleKeyDown(e) {
    if (!room || room.status !== 'racing') return;
    if (e.key === 'Backspace') { e.preventDefault(); changeTyped(e.ctrlKey || e.metaKey ? typed.replace(/\s*\S+\s*$/, '') : typed.slice(0, -1)); }
    else if (e.key === 'Enter' && room.settings?.mode === 'Code') { e.preventDefault(); const indent = typed.split('\n').at(-1).match(/^\s*/)?.[0] || ''; changeTyped(typed + '\n' + indent); }
    else if (e.key === 'Tab' || e.key === 'Escape' || (e.ctrlKey && e.key.toLowerCase() === 'v')) e.preventDefault();
  }
  const self = room?.players.find(p => p.id === socket.id), allReady = room?.players.length >= 2 && room.players.every(p => p.ready && p.connected);
  const readyHint = room?.players.length < 2 ? 'Waiting for at least 2 players' : room?.players.some(p => !p.connected) ? 'Waiting for all players to connect' : 'Waiting for all players to ready up';
  const elapsed = raceStartedAt && room?.status === 'racing' ? Math.max(0, Math.floor((now - raceStartedAt) / 1000)) : 0;
  function startRaceAgain() { socket.emit('race-again'); }
  function syntaxClass(text, i) {
    if (room?.settings?.mode !== 'Code') return '';
    const language = room.settings.language;
    const keywords = language === 'Python' ? /\b(def|return|if|else|for|in|class|import|from|print|True|False|None)\b/g : language === 'HTML/CSS' ? /<\/?[\w-]+|[\w-]+(?=\s*:)/g : /\b(const|let|var|function|return|if|else|for|while|class|new|public|static|void|int|include)\b/g;
    const lineStart = text.lastIndexOf('\n', i - 1) + 1, line = text.slice(lineStart, i + 1);
    const comment = language === 'Python' ? line.indexOf('#') : line.indexOf('//');
    if (comment >= 0 && i - lineStart >= comment) return 'syntax-comment';
    const textBefore = text.slice(0, i + 1);
    const inString = /(['\"`])(?:\\.|(?!\1)[^\\])*?\1/g;
    if ([...textBefore.matchAll(inString)].some(m => i >= m.index && i < m.index + m[0].length)) return 'syntax-string';
    return [...text.matchAll(keywords)].some(m => i >= m.index && i < m.index + m[0].length) ? 'syntax-keyword' : '';
  }
  async function copyText(value, label) {
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) await navigator.clipboard.writeText(value);
      else {
        const field = document.createElement('textarea'); field.value = value; field.setAttribute('readonly', '');
        field.style.position = 'fixed'; field.style.opacity = '0'; document.body.appendChild(field); field.select();
        const copied = document.execCommand('copy'); field.remove(); if (!copied) throw new Error('Clipboard copy command was rejected');
      }
      setCopyStatus(`${label} copied!`); window.setTimeout(() => setCopyStatus(''), 1800);
    } catch { setCopyStatus('Copy failed — select the room code to copy it manually.'); window.setTimeout(() => setCopyStatus(''), 4000); }
  }
  function copyRoomCode() { copyText(room.code, 'Copied!'); }
  function copyInvite() { const url = new URL(location.pathname, location.origin); url.searchParams.set('room', room.code); copyText(url.toString(), 'Invite link copied!'); }
  function renderCharacter(ch, index, space = false) {
    return <span key={index} ref={el => charRefs.current[index] = el} className={`typing-char ${space ? 'typing-space' : ''} ${index < typed.length ? typed[index] === ch ? 'correct' : 'incorrect' : 'pending'} ${index === typed.length ? 'cursor' : ''} ${syntaxClass(room.passage, index)}`}>{ch}</span>;
  }
  const countdownText = room?.status === 'countdown' && countdownAt ? Math.max(1, Math.ceil((countdownAt - now) / 1000)) : '';
  return <><div className="alphabet-backdrop" aria-hidden="true"><span>A</span><span>R</span><span>E</span><span>Y</span><span>Z</span><span>B</span><span>T</span><span>K</span><span>M</span><span>W</span></div>{(countdownText || goVisible) && <div className="countdown-overlay" aria-live="assertive">{goVisible ? 'Go!' : countdownText}</div>}<main>
    <nav><div className="brand"><Zap/> TYPING ARENA</div><span>REAL-TIME MULTIPLAYER</span></nav>
    {!room ? <section className="hero"><div className="hero-copy"><div className="tag">THE RACE IS ON</div><h1>Words fly.<br/><em>Friends compete.</em></h1><p>Challenge your crew to a real-time typing race. Fast fingers, friendly rivalries.</p><div className="actions"><input placeholder="Your display name" value={name} onChange={e => setName(e.target.value)}/><button onClick={create}>Create room</button></div><div className="mode-controls"><label>Race mode <select value={mode} onChange={e => setMode(e.target.value)}><option>English</option><option>Code</option></select></label>{mode === 'Code' && <label>Language <select value={language} onChange={e => setLanguage(e.target.value)}><option>JavaScript</option><option>Python</option><option>C</option><option>Java</option><option>HTML/CSS</option></select></label>}</div><div className="join"><input maxLength="6" placeholder="ROOM CODE" value={code} onChange={e => setCode(e.target.value)}/><button className="light" onClick={join}>Join room</button></div>{error && <small>{error}</small>}<div className="preview"><Users/> Create a room and invite your players to race.</div></div></section> : <section className="arena">
      <div className="roomhead"><div><small>ROOM CODE</small><h2><span className="selectable-code">{room.code}</span> <button className="icon-copy" onClick={copyRoomCode} aria-label="Copy room code" title="Copy room code"><Copy size={17}/></button></h2><button className="invite-copy" onClick={copyInvite}><Copy size={15}/> Copy invite link</button>{copyStatus && <small className="copy-feedback" role="status">{copyStatus}</small>}</div><div className="pill">{room.status.toUpperCase()}</div></div>
      {room.status === 'racing' && <div className="race-stats"><div><small>WPM</small><b>{self?.wpm || 0}</b></div><div><small>ACCURACY</small><b>{self?.accuracy ?? 100}%</b></div><div><small>TIME</small><b>{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</b></div></div>}
      <div className="players">{room.players.map((p, i) => <article key={p.id}><div className="player-title"><b>{p.name}{p.id === room.hostId ? ' · HOST' : ''}</b><strong className={p.finished ? 'finished' : p.ready ? 'ready' : 'not-ready'}>{p.finished ? 'FINISHED' : room.status === 'lobby' ? p.ready ? 'READY' : 'NOT READY' : `${p.wpm || 0} WPM · ${p.accuracy ?? 100}%`}</strong></div><div className="bar"><i style={{ width: `${p.progress || 0}%`, background: palette[i % palette.length] }}/></div><small>{Math.round(p.progress || 0)}%{p.connected ? '' : ' · DISCONNECTED'}</small></article>)}</div>
      {room.status === 'lobby' ? <><p>Waiting for your crew to join. Share the code above.</p><div className="lobby-actions"><button onClick={() => socket.emit('player-ready', !self?.ready)}>{self?.ready ? 'Cancel ready' : 'Ready up'}</button>{room.hostId === socket.id && <span><button className="light" onMouseDown={e => e.preventDefault()} onClick={() => socket.emit('start-race')} disabled={!allReady} title={allReady ? 'Start race' : readyHint}>Start race</button>{!allReady && <small>{readyHint}</small>}</span>}</div></> : room.status === 'countdown' ? <div className="countdown-spacer"/> : room.status === 'racing' ? <>
        <div className="typing-stats"><span>{self?.wpm || 0} <small>WPM</small></span><span>{self?.accuracy ?? 100}% <small>ACCURACY</small></span><span>{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')} <small>TIME</small></span></div>
        {!windowFocused && <div className="focus-hint">Click here to type</div>}{finishers.length > 0 && <div className="finish-feed" aria-live="polite">{finishers.map((p, i) => <span key={p.playerId} style={{'--finish-color':palette[i%palette.length]}}>✓ {p.name} finished · {(p.finishTime/1000).toFixed(2)}s</span>)}</div>}
        <textarea ref={inputRef} className="typing-input" aria-label="Type the passage" rows={1} value={typed} disabled={room.status !== 'racing' || !!self?.finished} onChange={e => changeTyped(e.target.value)} onKeyDown={handleKeyDown} onPaste={e => e.preventDefault()} autoComplete="off" autoCapitalize="off" spellCheck="false"/>
        <div className={`typing-panel ${room.settings?.mode === 'Code' ? 'code-panel' : ''}`} ref={passageRef} onClick={() => inputRef.current?.focus({ preventScroll: true })}>
          <div ref={textRef} className={`typing-text ${room.settings?.mode === 'Code' ? 'code-passage' : ''}`}>
            {room.settings?.mode === 'Code' ? room.passage.split('').map((ch, i) => renderCharacter(ch, i)) : splitEnglishPassage(room.passage).map(({ text, start, isWord }) => isWord
              ? <span key={start} className="typing-word">{text.split('').map((ch, i) => renderCharacter(ch, start + i))}</span>
              : <React.Fragment key={start}>{text.split('').map((ch, i) => renderCharacter(ch, start + i, true))}</React.Fragment>)}
            {room.players.filter(p => p.id !== socket.id && !p.finished).map(p => {
              const index = Math.min(Math.floor((p.progress || 0) / 100 * room.passage.length), room.passage.length - 1);
              const target = charRefs.current[index]?.getBoundingClientRect(), text = textRef.current?.getBoundingClientRect();
              return <span key={`ghost-${p.id}`} className="ghost-cursor" style={{ left: `${target && text ? target.left - text.left : 0}px`, top: `${target && text ? target.top - text.top : 0}px`, background: palette[room.players.indexOf(p) % palette.length] }} title={`${p.name} · ${Math.round(p.progress || 0)}%`}/>;
            })}
          </div>
          {goVisible && <div className="go-overlay">Go!</div>}
        </div>
      </> : <div className="results"><h2>Race results</h2><p className="score-formula">Score = WPM × (accuracy / 100)</p>{results.map(p => <article key={p.id}><b>#{p.rank} {p.name}</b><span>{Number(p.score).toFixed(2)} score · {(p.finishTime / 1000).toFixed(2)}s · {Number(p.wpm).toFixed(1)} WPM · {Number(p.accuracy).toFixed(2)}% accuracy</span></article>)}{unranked.length > 0 && <><h3>Unranked (under 80% accuracy)</h3>{unranked.map(p => <article key={p.id}><b>{p.name}</b><span>{Number(p.score).toFixed(2)} score · {(p.finishTime / 1000).toFixed(2)}s · {Number(p.wpm).toFixed(1)} WPM · {Number(p.accuracy).toFixed(2)}% accuracy</span></article>)}</>}{room.hostId === socket.id && <button onMouseDown={e => e.preventDefault()} onClick={startRaceAgain}>Race again</button>}</div>}
    </section>}</main></>;
}
createRoot(document.getElementById('root')).render(<App/>);
