import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';import {DatabaseSync} from 'node:sqlite';
const PORT=+process.env.PORT||3000,HOST='127.0.0.1',DIR=path.dirname(fileURLToPath(import.meta.url)),DD=path.join(DIR,'data'),BK=path.join(DD,'backups');
fs.mkdirSync(BK,{recursive:true,mode:0o700});try{fs.chmodSync(DD,0o700)}catch{}
const db=new DatabaseSync(path.join(DD,'bidsutra.db'));
db.exec('pragma journal_mode=WAL;pragma synchronous=FULL;pragma foreign_keys=ON;pragma secure_delete=ON;pragma busy_timeout=5000');
const ic=db.prepare('pragma integrity_check').all();
if(ic.length!==1||ic[0].integrity_check!=='ok'){console.error('DATABASE INTEGRITY CHECK FAILED. Server stopped. Copy the newest file from data/backups/ over data/bidsutra.db, then start again.');process.exit(1)}
if(db.prepare('pragma user_version').get().user_version===0){
 if(db.prepare("select 1 from sqlite_master where name='users'").get()){console.error('Data from the first edition was found. Move the data folder aside and start again.');process.exit(1)}
 db.exec(`create table users(id integer primary key check(id=1),salt text not null,hash text not null,ksalt text not null,totp_enc text,totp_on integer not null default 0,last_step integer not null default 0,recovery text not null default '[]');
 create table state(id integer primary key check(id=1),blob text not null,version integer not null,updated_at text not null);
 create table audit(id integer primary key autoincrement,at text not null,event text not null);pragma user_version=1`)}
const log=e=>db.prepare('insert into audit(at,event) values(?,?)').run(new Date().toISOString(),e);
let lastBk=0;function backup(){const f=path.join(BK,'bidsutra-'+new Date().toISOString().replace(/[:.]/g,'-')+'.db');db.exec(`vacuum into '${f.replace(/'/g,"''")}'`);try{fs.chmodSync(f,0o600)}catch{}lastBk=Date.now();const a=fs.readdirSync(BK).filter(n=>n.endsWith('.db')).sort();while(a.length>14)fs.unlinkSync(path.join(BK,a.shift()))}
backup();setInterval(backup,6*36e5).unref();
const enc=(k,t)=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',k,iv),ct=Buffer.concat([c.update(t,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),ct]).toString('base64')};
const dec=(k,b)=>{const x=Buffer.from(b,'base64'),d=crypto.createDecipheriv('aes-256-gcm',k,x.subarray(0,12));d.setAuthTag(x.subarray(12,28));return Buffer.concat([d.update(x.subarray(28)),d.final()]).toString('utf8')};
const scr=(pw,salt,n=64)=>crypto.scryptSync(pw,salt,n),sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const b32=b=>{const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='',o='';for(const x of b)bits+=x.toString(2).padStart(8,'0');for(let i=0;i<bits.length;i+=5)o+=A[parseInt(bits.slice(i,i+5).padEnd(5,'0'),2)];return o};
const unb32=s=>{const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';for(const c of s)bits+=A.indexOf(c).toString(2).padStart(5,'0');const o=[];for(let i=0;i+8<=bits.length;i+=8)o.push(parseInt(bits.slice(i,i+8),2));return Buffer.from(o)};
const hotp=(k,c)=>{const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(c));const h=crypto.createHmac('sha1',k).update(b).digest(),o=h[19]&15;return String((h.readUInt32BE(o)&0x7fffffff)%1e6).padStart(6,'0')};
const totpStep=(k,code,last)=>{const t=Math.floor(Date.now()/3e4);for(const d of [-1,0,1]){const s=t+d;if(s>last&&crypto.timingSafeEqual(Buffer.from(hotp(k,s)),Buffer.from(code)))return s}return 0};
const sess=new Map(),fails=new Map();
const send=(res,c,o,h={})=>{res.writeHead(c,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff',...h});res.end(JSON.stringify(o))};
const tok=r=>((r.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('bs='))||'').slice(3);
const sget=r=>{const t=tok(r),s=sess.get(t),n=Date.now();if(s&&n-s.born<8*36e5&&n-s.last<18e5){s.last=n;return s}sess.delete(t);return null};
const start=(r,res,key)=>{sess.delete(tok(r));const t=crypto.randomBytes(32).toString('hex');sess.set(t,{born:Date.now(),last:Date.now(),mfa:false,key});res.setHeader('set-cookie',`bs=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`)};
const throttled=(k)=>{const n=Date.now(),a=(fails.get(k)||[]).filter(t=>n-t<9e5);fails.set(k,a);return a.length>=5};const fail=k=>{fails.get(k).push(Date.now())};
const read=r=>new Promise((ok,no)=>{let b='',n=0;r.on('data',c=>{n+=c.length;if(n>30e6){no(Error('Body too large'));r.destroy();return}b+=c});r.on('end',()=>{try{ok(b?JSON.parse(b):{})}catch{no(Error('Invalid JSON'))}})});
const SEC={'content-security-policy':"default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; worker-src 'self' blob: https://cdnjs.cloudflare.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'x-frame-options':'DENY','referrer-policy':'no-referrer','x-content-type-options':'nosniff','cache-control':'no-store'};
http.createServer(async(req,res)=>{try{
 if(![`localhost:${PORT}`,`127.0.0.1:${PORT}`].includes(req.headers.host))return send(res,403,{error:'Forbidden host'});
 const p=new URL(req.url,'http://x').pathname,ip=req.socket.remoteAddress;
 if(!p.startsWith('/api/')){if(p==='/'&&req.method==='GET'){res.writeHead(200,{'content-type':'text/html; charset=utf-8',...SEC});return res.end(fs.readFileSync(path.join(DIR,'public','index.html')))}return send(res,404,{error:'Not found'})}
 if(req.method!=='GET'){if(req.headers['x-bs']!=='1')return send(res,403,{error:'Missing header'});const o=req.headers.origin;if(o&&new URL(o).host!==req.headers.host)return send(res,403,{error:'Bad origin'})}
 const user=db.prepare('select * from users where id=1').get(),s=sget(req);
 if(p==='/api/me')return send(res,200,{setup:!user,authed:!!s,mfa:!!(s&&s.mfa),totp:!!(user&&user.totp_on)});
 if(p==='/api/setup'&&req.method==='POST'){if(user)return send(res,409,{error:'Already set up'});const{password:pw}=await read(req);if(typeof pw!=='string'||pw.length<10||pw.length>200)return send(res,400,{error:'Password must be 10 to 200 characters'});
  const salt=crypto.randomBytes(16).toString('hex'),ks=crypto.randomBytes(16).toString('hex');db.prepare('insert into users(id,salt,hash,ksalt) values(1,?,?,?)').run(salt,scr(pw,salt).toString('hex'),ks);log('Account created');start(req,res,scr(pw,ks,32));return send(res,200,{ok:true,totp:false})}
 if(p==='/api/login'&&req.method==='POST'){const k='p'+ip;if(throttled(k))return send(res,429,{error:'Too many attempts. Wait 15 minutes.'});const{password:pw}=await read(req);
  if(!user||typeof pw!=='string'||pw.length>200||!crypto.timingSafeEqual(scr(pw,user.salt),Buffer.from(user.hash,'hex'))){fail(k);log('Failed login');return send(res,401,{error:'Incorrect password'})}
  fails.delete(k);log('Password accepted');start(req,res,scr(pw,user.ksalt,32));return send(res,200,{ok:true,totp:!!user.totp_on})}
 if(p==='/api/logout'&&req.method==='POST'){sess.delete(tok(req));res.setHeader('set-cookie','bs=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return send(res,200,{ok:true})}
 if(!s)return send(res,401,{error:'Not signed in'});
 if(p==='/api/2fa/begin'&&req.method==='POST'){if(user.totp_on)return send(res,409,{error:'Already enabled'});const sec=b32(crypto.randomBytes(20));db.prepare('update users set totp_enc=? where id=1').run(enc(s.key,sec));return send(res,200,{secret:sec,uri:`otpauth://totp/BidSutra?secret=${sec}&issuer=BidSutra`})}
 if(p==='/api/2fa/enable'&&req.method==='POST'){const{code}=await read(req);if(user.totp_on||!user.totp_enc)return send(res,409,{error:'Not available'});const st=/^\d{6}$/.test(code||'')?totpStep(unb32(dec(s.key,user.totp_enc)),code,0):0;
  if(!st)return send(res,401,{error:'That code is not correct. Check your phone clock and try again.'});const rec=Array.from({length:8},()=>{const h=crypto.randomBytes(5).toString('hex');return h.slice(0,5)+'-'+h.slice(5)});
  db.prepare('update users set totp_on=1,last_step=?,recovery=? where id=1').run(st,JSON.stringify(rec.map(r=>sha(r.replace('-','')))));s.mfa=true;log('Two-factor enabled');backup();return send(res,200,{ok:true,recovery:rec})}
 if(p==='/api/2fa/verify'&&req.method==='POST'){if(!user.totp_on)return send(res,409,{error:'Not enabled'});const k='m'+ip;if(throttled(k)){sess.delete(tok(req));return send(res,401,{error:'Too many attempts. Your session was closed. Wait 15 minutes.'})}
  const{code:c}=await read(req),code=String(c||'').trim().toLowerCase();let ok=false;
  if(/^\d{6}$/.test(code)){const st=totpStep(unb32(dec(s.key,user.totp_enc)),code,user.last_step);if(st){db.prepare('update users set last_step=? where id=1').run(st);ok=true}}
  else{const h=sha(code.replace('-','')),l=JSON.parse(user.recovery);if(l.includes(h)){db.prepare('update users set recovery=? where id=1').run(JSON.stringify(l.filter(x=>x!==h)));ok=true;log('Recovery code used')}}
  if(!ok){fail(k);log('Failed second factor');return send(res,401,{error:'Incorrect code'})}fails.delete(k);s.mfa=true;log('Login complete');return send(res,200,{ok:true})}
 if(!s.mfa||!user.totp_on)return send(res,401,{error:'Two-factor verification required'});
 const row=db.prepare('select * from state where id=1').get();
 if(p==='/api/state'&&req.method==='GET'){if(!row)return send(res,200,{state:null,version:0});try{return send(res,200,{state:JSON.parse(dec(s.key,row.blob)),version:row.version})}catch{return send(res,500,{error:'Could not decrypt stored data'})}}
 if(p==='/api/state'&&req.method==='PUT'){const{state,version}=await read(req);if(!state||typeof state!=='object'||!Array.isArray(state.tenders))return send(res,400,{error:'Invalid state'});
  db.exec('begin immediate');try{const cur=db.prepare('select version from state where id=1').get(),cv=cur?cur.version:0;if(version!==cv){db.exec('rollback');return send(res,409,{error:'Data changed elsewhere',version:cv})}
   db.prepare('insert into state(id,blob,version,updated_at) values(1,?,?,?) on conflict(id) do update set blob=excluded.blob,version=excluded.version,updated_at=excluded.updated_at').run(enc(s.key,JSON.stringify(state)),cv+1,new Date().toISOString());db.exec('commit');if(Date.now()-lastBk>18e5)backup();return send(res,200,{ok:true,version:cv+1})}catch(e){try{db.exec('rollback')}catch{}throw e}}
 if(p==='/api/state'&&req.method==='DELETE'){db.prepare('delete from state').run();log('All data deleted');return send(res,200,{ok:true})}
 return send(res,404,{error:'Not found'})}catch(e){send(res,400,{error:e.message})}}).listen(PORT,HOST,()=>console.log(`BidSutra running at http://localhost:${PORT} (local only)`));
