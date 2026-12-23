import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import cors from 'cors';
import helmet from 'helmet';
import { Server } from 'socket.io';
import { z } from 'zod';
import mongoose from 'mongoose';
import { randomBytes, createHash } from 'node:crypto';

const allowedOrigins=(process.env.CLIENT_URL||'http://localhost:5173,https://nirmalkumarprajapath169.github.io').split(',').map(x=>x.trim()).filter(Boolean);
const corsOptions={origin:(origin,callback)=>{if(!origin||allowedOrigins.includes(origin))return callback(null,true);return callback(new Error('Origin not allowed by CORS'));}};
const app=express(); app.use(helmet()); app.use(cors(corsOptions)); app.use(express.json());
app.get('/api/health',(_,res)=>res.json({ok:true,database:mongoose.connection.readyState===1?'connected':'memory'}));
const server=http.createServer(app); const io=new Server(server,{cors:corsOptions,transports:['websocket','polling']});
const rooms=new Map(); const passages={
 'General English':['The best way to learn is to practice a little every day. Small steps can lead to remarkable progress.','A curious mind turns ordinary moments into opportunities to discover something new.'],
 Technology:['Technology works best when it helps people solve meaningful problems.','Good software is built through clear thinking, careful testing, and steady improvement.'],
 Programming:['Programs are written for people to read, and only incidentally for machines to execute.','Great code makes the next change easier to understand and safer to make.']};
const code=()=>randomBytes(4).toString('hex').slice(0,6).toUpperCase(); const safe=r=>({code:r.code,hostId:r.hostId,settings:r.settings,status:r.status,passage:r.passage,players:[...r.players.values()].map(({tokenHash,...p})=>p),countdownAt:r.countdownAt});
const schema=z.object({name:z.string().trim().min(1).max(24),category:z.string().optional(),difficulty:z.enum(['Easy','Medium','Hard']).optional(),roomCode:z.string().length(6).optional(),token:z.string().optional()});
io.on('connection',socket=>{
 const emitError=(message)=>socket.emit('error',{message});
 socket.on('create-room',raw=>{const v=schema.safeParse(raw);if(!v.success)return emitError('Enter a valid display name.');let c;do{c=code()}while(rooms.has(c));const token=randomBytes(24).toString('hex'),pool=passages[v.data.category]||passages['General English'];const r={code:c,hostId:socket.id,settings:{category:v.data.category||'General English',difficulty:v.data.difficulty||'Medium'},passage:pool[Math.floor(Math.random()*pool.length)],status:'lobby',players:new Map(),timer:null};r.players.set(socket.id,{id:socket.id,name:v.data.name,ready:false,connected:true,progress:0,wpm:0,accuracy:100,tokenHash:createHash('sha256').update(token).digest('hex')});rooms.set(c,r);socket.join(c);socket.data={room:c,token};socket.emit('room-created',{room:safe(r),token});});
 socket.on('join-room',raw=>{const v=schema.safeParse(raw);if(!v.success)return emitError('Enter your name and a six-character room code.');const r=rooms.get(v.data.roomCode.toUpperCase());if(!r)return emitError('Room not found.');if(r.status!=='lobby')return emitError('This race has already started.');if(r.players.size>=8)return emitError('Room is full.');const token=randomBytes(24).toString('hex');r.players.set(socket.id,{id:socket.id,name:v.data.name,ready:false,connected:true,progress:0,wpm:0,accuracy:100,tokenHash:createHash('sha256').update(token).digest('hex')});socket.join(r.code);socket.data={room:r.code,token};socket.emit('room-joined',{room:safe(r),token});io.to(r.code).emit('room-updated',safe(r));});
 socket.on('player-ready',ready=>{const r=rooms.get(socket.data.room),p=r?.players.get(socket.id);if(!p||r.status!=='lobby')return;p.ready=!!ready;io.to(r.code).emit('room-updated',safe(r));});
 socket.on('start-race',()=>{const r=rooms.get(socket.data.room);if(!r||r.hostId!==socket.id||r.status!=='lobby'||r.players.size<2||[...r.players.values()].some(p=>!p.ready||!p.connected))return emitError('At least two connected, ready players are required.');r.status='countdown';r.countdownAt=Date.now()+3000;io.to(r.code).emit('countdown-started',{startsAt:r.countdownAt});setTimeout(()=>{if(r.status!=='countdown')return;r.status='racing';r.startedAt=Date.now();io.to(r.code).emit('race-started',{startedAt:r.startedAt,passage:r.passage});},3000);});
 socket.on('race-again',()=>{const r=rooms.get(socket.data.room);if(!r||r.hostId!==socket.id||r.status!=='completed')return emitError('Only the host can restart a completed race.');r.status='lobby';r.startedAt=null;r.countdownAt=null;for(const p of r.players.values()){p.ready=false;p.finished=false;p.progress=0;p.wpm=0;p.accuracy=100;p.finishTime=null;}io.to(r.code).emit('race-again',{room:safe(r)});});
 socket.on('typing-progress',({typed=''}={})=>{const r=rooms.get(socket.data.room),p=r?.players.get(socket.id);if(!p||r.status!=='racing'||p.finished)return;let correct=0;for(let i=0;i<Math.min(typed.length,r.passage.length);i++)if(typed[i]===r.passage[i])correct++;p.progress=Math.min(100,typed.length/r.passage.length*100);p.accuracy=typed.length?Math.round(correct/typed.length*100):100;p.wpm=Math.round((correct/5)/Math.max((Date.now()-r.startedAt)/60000,1/60));if(typed===r.passage){p.finished=true;p.finishTime=Date.now()-r.startedAt;io.to(r.code).emit('player-finished',{playerId:p.id,name:p.name,finishTime:p.finishTime});}io.to(r.code).emit('progress-updated',{playerId:p.id,progress:p.progress,wpm:p.wpm,accuracy:p.accuracy,finished:!!p.finished});if([...r.players.values()].every(x=>x.finished)){r.status='completed';const leaderboard=[...r.players.values()].sort((a,b)=>a.finishTime-b.finishTime).map(({id,name,finishTime,wpm,accuracy})=>({id,name,finishTime,wpm,accuracy}));io.to(r.code).emit('race-completed',{leaderboard});}});
 socket.on('disconnect',()=>{const r=rooms.get(socket.data.room),p=r?.players.get(socket.id);if(p){p.connected=false;io.to(r.code).emit('room-updated',safe(r));}});
});
const port=process.env.PORT||5000;server.listen(port,()=>console.log(`Typing Arena server on ${port}`));
