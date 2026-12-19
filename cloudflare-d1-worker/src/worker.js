const TTL=2592e6,ITER=1e5,ROLES=new Set(['head','co_head','editor','viewer']),ASSIGN=new Set(['co_head','editor','viewer']),WRITE=new Set(['head','co_head','editor']),ADMIN=new Set(['head','co_head']),te=new TextEncoder(),td=new TextDecoder(),cs=crypto.subtle;
let sInit=null;
const getDb=e=>e&&(e.DB||e['filmsammlung-db']),prep=(d,s,a)=>d.prepare(s).bind(...a),one=(d,s,...a)=>prep(d,s,a).first(),all=(d,s,...a)=>prep(d,s,a).all(),run=(d,s,...a)=>prep(d,s,a).run();
class E extends Error{constructor(m,s){super(m);this.s=s;}}
const H=(m,s=400)=>{throw new E(m,s);};
const E_DUP='Benutzername bereits vergeben.',E_RK='Ungültiger oder fehlender Recovery-Key.',E_PW='Passwort muss mind. 8 Zeichen lang sein.',E_UN='Benutzername: 3-24 Zeichen (A-Z, 0-9, _ . -).';
const SQL=[
"CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,display_name TEXT NOT NULL DEFAULT 'Film-Fan',username TEXT,username_lookup TEXT UNIQUE,password_hash TEXT,passphrase_hash TEXT,recovery_lookup TEXT NOT NULL UNIQUE,recovery_hash TEXT NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)",
"CREATE TABLE IF NOT EXISTS groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,head_user_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL)",
"CREATE TABLE IF NOT EXISTS group_members(group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL,joined_at INTEGER NOT NULL,PRIMARY KEY(group_id,user_id))",
"CREATE TABLE IF NOT EXISTS group_invites(id TEXT PRIMARY KEY,code_hash TEXT NOT NULL UNIQUE,group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,default_role TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,expires_at INTEGER,max_uses INTEGER,uses INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE IF NOT EXISTS group_movies(group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,movie_key TEXT NOT NULL,payload_json TEXT NOT NULL,updated_by TEXT NOT NULL REFERENCES users(id),updated_at INTEGER NOT NULL,PRIMARY KEY(group_id,movie_key))",
"CREATE TABLE IF NOT EXISTS user_movies(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,movie_key TEXT NOT NULL,payload_json TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(user_id,movie_key))",
"CREATE INDEX IF NOT EXISTS idx_user_movies_user_updated ON user_movies(user_id,updated_at)",
"CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id)",
"CREATE INDEX IF NOT EXISTS idx_group_invites_group ON group_invites(group_id)",
"CREATE INDEX IF NOT EXISTS idx_group_movies_group_updated ON group_movies(group_id,updated_at)",
"CREATE TABLE IF NOT EXISTS group_shares(token_hash TEXT PRIMARY KEY,group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,label TEXT NOT NULL DEFAULT 'Geteilte Filmliste',created_by TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,expires_at INTEGER,revoked_at INTEGER)",
"CREATE INDEX IF NOT EXISTS idx_group_shares_group ON group_shares(group_id)",
"CREATE TABLE IF NOT EXISTS api_cache(cache_key TEXT PRIMARY KEY,payload_json TEXT NOT NULL,expires_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)",
"CREATE INDEX IF NOT EXISTS idx_api_cache_expires ON api_cache(expires_at)",
"CREATE TABLE IF NOT EXISTS rate_limits(bucket_key TEXT PRIMARY KEY,count INTEGER NOT NULL,window_start INTEGER NOT NULL)"
];
function init(d,k){
if(!sInit)sInit=(async()=>{
await d.batch(SQL.map(s=>d.prepare(s)));
const{results}=await d.prepare('PRAGMA table_info(users)').all(),c=new Set((results||[]).map(r=>r.name));
if(!c.has('username_lookup'))try{await d.prepare('ALTER TABLE users ADD COLUMN username_lookup TEXT').run();}catch(e){if(!String(e).includes('duplicate column'))throw e;}
if(!c.has('password_hash'))try{await d.prepare('ALTER TABLE users ADD COLUMN password_hash TEXT').run();}catch(e){if(!String(e).includes('duplicate column'))throw e;}
await d.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lookup ON users(username_lookup)').run();
const ddls=await d.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name IN('group_members','group_invites')").all();
for(const t of ddls.results||[]){
if(t.name==='group_members'&&String(t.sql||'').includes('CHECK')){
await d.prepare('DROP TABLE IF EXISTS group_members_new').run();
await d.prepare('CREATE TABLE group_members_new(group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL,joined_at INTEGER NOT NULL,PRIMARY KEY(group_id,user_id))').run();
await d.prepare('INSERT OR IGNORE INTO group_members_new(group_id,user_id,role,joined_at)SELECT group_id,user_id,role,joined_at FROM group_members').run();
await d.prepare('DROP TABLE group_members').run();
await d.prepare('ALTER TABLE group_members_new RENAME TO group_members').run();
await d.prepare('CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id)').run();
}
if(t.name==='group_invites'&&String(t.sql||'').includes('CHECK')){
await d.prepare('DROP TABLE IF EXISTS group_invites_new').run();
await d.prepare('CREATE TABLE group_invites_new(id TEXT PRIMARY KEY,code_hash TEXT NOT NULL UNIQUE,group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,default_role TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,expires_at INTEGER,max_uses INTEGER,uses INTEGER NOT NULL DEFAULT 0)').run();
await d.prepare('INSERT OR IGNORE INTO group_invites_new(id,code_hash,group_id,default_role,created_by,created_at,expires_at,max_uses,uses)SELECT id,code_hash,group_id,default_role,created_by,created_at,expires_at,max_uses,uses FROM group_invites').run();
await d.prepare('DROP TABLE group_invites').run();
await d.prepare('ALTER TABLE group_invites_new RENAME TO group_invites').run();
await d.prepare('CREATE INDEX IF NOT EXISTS idx_group_invites_group ON group_invites(group_id)').run();
}
}
await migEnc(d,k);
})().catch(e=>{sInit=null;throw e;});
return sInit;
}
async function migEnc(d,k){
const us=await d.prepare("SELECT id,display_name,username,username_lookup FROM users WHERE display_name NOT LIKE 'enc:v1:%' OR(username IS NOT NULL AND(username NOT LIKE 'enc:v1:%' OR username_lookup IS NULL))").all();
for(const r of us.results||[]){
const dn=await dec(r.display_name,k),un=r.username!=null?await dec(r.username,k):null;
await run(d,'UPDATE users SET display_name=?,username=?,username_lookup=? WHERE id=?',await enc(dn,k),un!=null?await enc(un,k):null,un?await hLook(un,k):r.username_lookup,r.id);
}
const gs=await d.prepare("SELECT id,name FROM groups WHERE name NOT LIKE 'enc:v1:%'").all();
for(const r of gs.results||[])await run(d,'UPDATE groups SET name=? WHERE id=?',await enc(r.name,k),r.id);
const gms=await d.prepare("SELECT group_id,user_id,role FROM group_members WHERE role NOT LIKE 'enc:v1:%'").all();
for(const r of gms.results||[])await run(d,'UPDATE group_members SET role=? WHERE group_id=? AND user_id=?',await enc(r.role,k),r.group_id,r.user_id);
const gis=await d.prepare("SELECT id,default_role FROM group_invites WHERE default_role NOT LIKE 'enc:v1:%'").all();
for(const r of gis.results||[])await run(d,'UPDATE group_invites SET default_role=? WHERE id=?',await enc(r.default_role,k),r.id);
const gmvs=await d.prepare("SELECT group_id,movie_key,payload_json FROM group_movies WHERE payload_json NOT LIKE 'enc:v1:%'").all();
for(const r of gmvs.results||[]){
let o;try{o=JSON.parse(r.payload_json);}catch{continue;}
const rk=o._syncKey||r.movie_key;o._syncKey=rk;const hk=await hLook(rk,k),ep=await enc(JSON.stringify(o),k);
try{await run(d,'UPDATE group_movies SET movie_key=?,payload_json=? WHERE group_id=? AND movie_key=?',hk,ep,r.group_id,r.movie_key);}catch{await run(d,'DELETE FROM group_movies WHERE group_id=? AND movie_key=?',r.group_id,r.movie_key);}
}
const umvs=await d.prepare("SELECT user_id,movie_key,payload_json FROM user_movies WHERE payload_json NOT LIKE 'enc:v1:%'").all();
for(const r of umvs.results||[]){
let o;try{o=JSON.parse(r.payload_json);}catch{continue;}
const rk=o._syncKey||r.movie_key;o._syncKey=rk;const hk=await hLook(rk,k),ep=await enc(JSON.stringify(o),k);
try{await run(d,'UPDATE user_movies SET movie_key=?,payload_json=? WHERE user_id=? AND movie_key=?',hk,ep,r.user_id,r.movie_key);}catch{await run(d,'DELETE FROM user_movies WHERE user_id=? AND movie_key=?',r.user_id,r.movie_key);}
}
}
const APP_PACKAGE_NAME='com.filmsammlung.chvklm';
const DEFAULT_PLAY_SIGNING_SHA256='REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT';
export default{async fetch(req,env){
const reqUrl=new URL(req.url),rawPath=reqUrl.pathname;
if((rawPath==='/.well-known/assetlinks.json'||rawPath==='/.well-known/assetlinks.json/')&&(req.method==='GET'||req.method==='HEAD')){
return serveAssetLinks(req,env);
}
if((rawPath==='/invite'||rawPath.startsWith('/invite/'))&&(req.method==='GET'||req.method==='HEAD')){
return serveInviteLanding(req,reqUrl,env);
}
const isPubShare=/^\/public\/share\/[^/]+\/?$/.test(rawPath);
const pubC={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,OPTIONS','Access-Control-Allow-Headers':'Content-Type'};
const o=req.headers.get('Origin')||'',c=mkC(o,env);
if(req.method==='OPTIONS')return isPubShare?new Response(null,{status:204,headers:pubC}):(okO(o,env)?new Response(null,{status:204,headers:c}):new Response('Origin nicht erlaubt',{status:403}));
if(!isPubShare&&o&&!okO(o,env))return err('Origin nicht erlaubt',403,c);
if(!env.AUTH_SECRET||env.AUTH_SECRET.length<32)return err('AUTH_SECRET fehlt',500,c);
if(!env.DATA_ENC_KEY||env.DATA_ENC_KEY.length<32)return err('DATA_ENC_KEY fehlt',500,c);
const d=getDb(env);if(!d)return err('D1_MISSING: Binding "DB" oder "filmsammlung-db" fehlt',500,c);
try{
const sec=env.AUTH_SECRET,k=await gEnc(env.DATA_ENC_KEY);
await init(d,k);
const p=new URL(req.url).pathname.replace(/\/+$/,'')||'/',m=req.method;
if((p==='/'||p==='/health')&&m==='GET'){await d.prepare('SELECT 1 AS ok').first();return res({ok:true,service:'filmsammlung-db',dbBound:true,tablesReady:true,encryptionReady:true},200,c);}
const psm=p.match(/^\/public\/share\/([^/]+)$/);
if(psm&&m==='GET')return await handleGetPublicShare(d,dUrl(psm[1]),ct=>dec(ct,k),pubC);
if(p==='/auth/register'&&m==='POST'){const rl=await enforceLimit(d,req,'auth',20,60,c);if(rl)return rl;return await reg(req,d,sec,k,c);}
if(p==='/auth/recover'&&m==='POST'){const rl=await enforceLimit(d,req,'auth',20,60,c);if(rl)return rl;return await rec(req,d,sec,k,c);}
if(p==='/auth/login'&&m==='POST'){const rl=await enforceLimit(d,req,'auth',20,60,c);if(rl)return rl;return await login(req,d,sec,k,c);}
if(p==='/api/account/update-with-recovery'&&m==='POST'){const rl=await enforceLimit(d,req,'auth',20,60,c);if(rl)return rl;return await updRec(req,d,k,c);}
const u=await auth(req,d,sec,k);
if(p==='/auth/me'&&m==='GET')return res({userId:u.id,displayName:u.display_name,username:u.username||null},200,c);
if(p==='/auth/me'&&m==='DELETE')return await delAcc(d,u,c);
if(p==='/auth/credentials'&&m==='PATCH')return await updCreds(req,d,u,k,c);
if(p==='/auth/refresh'&&m==='POST')return res({token:await sTok(u.id,sec),expiresInMs:TTL},200,c);
if(p==='/me/movies'&&m==='GET'){const{results}=await all(d,'SELECT movie_key AS movieKey,payload_json AS payloadJson,updated_at AS updatedAt FROM user_movies WHERE user_id=?',u.id);return res({movies:await Promise.all(results.map(r=>decMv(r,k)))},200,c);}
if(p==='/me/movies'&&m==='PUT')return await putMeM(req,d,u,k,c);
const mmdel=p.match(/^\/me\/movies\/([^/]+)$/);
if(mmdel&&m==='DELETE'){const dk=dUrl(mmdel[1]);await run(d,'DELETE FROM user_movies WHERE user_id=? AND movie_key IN(?,?)',u.id,await hLook(dk,k),dk);return res({ok:true},200,c);}
if(p==='/groups'&&m==='GET')return await lGrps(d,u,k,c);
if(p==='/groups'&&m==='POST')return await mkG(req,d,u,k,c);
if(p==='/groups/join'&&m==='POST'){const rl=await enforceLimit(d,req,'invite',20,60,c);if(rl)return rl;return await joinG(req,d,u,k,c);}
const gm=p.match(/^\/groups\/([A-Za-z0-9-]+)(?:\/(.*))?$/);if(!gm)return err('Nicht gefunden',404,c);
const g=gm[1],s=gm[2]||'';
if(!s&&m==='PATCH')return await renG(req,d,u,g,k,c);
if(!s&&m==='DELETE'){await reqR(d,g,u.id,new Set(['head']),k);await run(d,'DELETE FROM groups WHERE id=?',g);return res({ok:true},200,c);}
if(s==='version'&&m==='GET'){await reqR(d,g,u.id,ROLES,k);return await handleGroupVersion(req,d,g,c);}
if(s==='shares'&&m==='GET'){await reqR(d,g,u.id,ADMIN,k);return await handleListShares(d,g,c);}
if(s==='shares'&&m==='POST'){await reqR(d,g,u.id,ADMIN,k);return await handleCreateShare(req,d,g,u.id,c);}
const sdel=s.match(/^shares\/([A-Za-z0-9]+)$/);
if(sdel&&m==='DELETE'){await reqR(d,g,u.id,ADMIN,k);return await handleRevokeShare(d,g,sdel[1],c);}
if(s==='invites'&&m==='GET'){await reqR(d,g,u.id,ADMIN,k);return await lInvs(d,g,k,c);}
if(s==='invites'&&m==='POST')return await mkInv(req,d,u,g,k,c);
const idel=s.match(/^invites\/([A-Za-z0-9-]+)$/);
if(idel&&m==='DELETE'){await reqR(d,g,u.id,ADMIN,k);await run(d,'DELETE FROM group_invites WHERE id=? AND group_id=?',idel[1],g);return res({ok:true},200,c);}
if(s==='members'&&m==='GET')return await lMem(d,u,g,k,c);
const mem=s.match(/^members\/([A-Za-z0-9-]+)$/);
if(mem&&m==='PATCH')return await chgR(req,d,u,g,mem[1],k,c);
if(mem&&m==='DELETE')return await rmM(d,u,g,mem[1],k,c);
if(s==='movies'&&m==='GET'){const role=await reqR(d,g,u.id,ROLES,k),{results}=await all(d,'SELECT movie_key AS movieKey,payload_json AS payloadJson,updated_at AS updatedAt FROM group_movies WHERE group_id=?',g);return res({role,movies:await Promise.all(results.map(r=>decMv(r,k)))},200,c);}
if(s==='movies'&&m==='PUT')return await putM(req,d,u,g,k,c);
const mdel=s.match(/^movies\/([^/]+)$/);
if(mdel&&m==='DELETE'){await reqR(d,g,u.id,WRITE,k);const dk=dUrl(mdel[1]);await run(d,'DELETE FROM group_movies WHERE group_id=? AND movie_key IN(?,?)',g,await hLook(dk,k),dk);return res({ok:true},200,c);}
return err('Nicht gefunden',404,c);
}catch(e){return e instanceof E?err(e.message,e.s,c):err('DB_ERROR: '+String(e&&e.message||e||'Serverfehler').slice(0,180),500,c);}
}};
async function reg(req,d,sec,k,c){
const b=await rj(req,4096),nm=clean(b.displayName||'Film-Fan',40),uid=crypto.randomUUID(),rc=gCode(),n=nSec(rc),now=Date.now();
await run(d,'INSERT INTO users(id,display_name,recovery_lookup,recovery_hash,created_at,updated_at)VALUES(?,?,?,?,?,?)',uid,await enc(nm,k),await s256(n),await hPw(n),now,now);
return res({userId:uid,displayName:nm,token:await sTok(uid,sec),recoveryCode:rc,expiresInMs:TTL},201,c);
}
async function recRaw(raw,d,sec,k,c){
const n=nSec(raw||'');if(n.length<16)H(E_RK,401);
const u=await one(d,'SELECT id,display_name,username,recovery_hash FROM users WHERE recovery_lookup=?',await s256(n));
if(!u||!(await vPw(n,u.recovery_hash)))H(E_RK,401);
return res({userId:u.id,displayName:await dec(u.display_name,k),username:await dec(u.username,k),token:await sTok(u.id,sec),expiresInMs:TTL},200,c);
}
async function rec(req,d,sec,k,c){const b=await rj(req,4096);return await recRaw(b.recoveryCode??b.recovery_key??'',d,sec,k,c);}
async function chkUn(d,un,uid,k){
if(!/^[A-Za-z0-9_.-]{3,24}$/.test(un))H(E_UN);
const ul=await hLook(un,k);
if(await one(d,'SELECT id FROM users WHERE(username_lookup=? OR(username_lookup IS NULL AND username=? COLLATE NOCASE))AND id<>?',ul,un,uid))H(E_DUP,409);
return ul;
}
async function updRec(req,d,k,c){
const b=await rj(req,4096),n=nSec(b.recovery_key??b.recoveryCode??'');if(n.length<16)H(E_RK,401);
const u=await one(d,'SELECT id,display_name,username,recovery_hash FROM users WHERE recovery_lookup=?',await s256(n));
if(!u||!(await vPw(n,u.recovery_hash)))H(E_RK,401);
const up=[],pr=[];let dn=null,un=null;
if(typeof b.new_display_name==='string'&&b.new_display_name.trim()){dn=clean(b.new_display_name,40);up.push('display_name=?');pr.push(await enc(dn,k));}
if(typeof b.new_username==='string'&&b.new_username.trim()){const x=b.new_username.trim(),ul=await chkUn(d,x,u.id,k);un=x;up.push('username=?','username_lookup=?');pr.push(await enc(x,k),ul);}
if(typeof b.new_password==='string'&&b.new_password.length>0){if(b.new_password.length<8)H(E_PW);if(b.new_password.length>256)H('Passwort max. 256 Zeichen.');up.push('password_hash=?');pr.push(await hPw(b.new_password));}
if(!up.length)H('Mindestens ein Feld angeben.');
const now=Date.now();up.push('updated_at=?');pr.push(now,u.id);
try{await d.prepare(`UPDATE users SET ${up.join(',')} WHERE id=?`).bind(...pr).run();}catch(e){if(String(e.message||'').includes('UNIQUE'))H(E_DUP,409);throw e;}
return res({ok:true,message:'Kontodaten aktualisiert.',userId:u.id,displayName:dn??await dec(u.display_name,k),username:un??await dec(u.username,k),updatedAt:now},200,c);
}
async function updCreds(req,d,u,k,c){
const b=await rj(req,4096),up=[],pr=[];
if(typeof b.displayName==='string'&&b.displayName.trim()){up.push('display_name=?');pr.push(await enc(clean(b.displayName,40),k));}
const pw=typeof b.password==='string'?b.password:(typeof b.passphrase==='string'?b.passphrase:null);
if(typeof b.username==='string'&&b.username.trim()){const x=b.username.trim(),ul=await chkUn(d,x,u.id,k);if(!u.password_hash&&!u.passphrase_hash&&(!pw||pw.length<8))H(E_PW);up.push('username=?','username_lookup=?');pr.push(await enc(x,k),ul);}
if(pw!==null&&pw.length>0){if(pw.length<8)H(E_PW);up.push(typeof b.password==='string'?'password_hash=?':'passphrase_hash=?');pr.push(await hPw(pw));}
if(!up.length)H('Keine Änderungen.');up.push('updated_at=?');pr.push(Date.now(),u.id);
try{await d.prepare(`UPDATE users SET ${up.join(',')} WHERE id=?`).bind(...pr).run();}catch(e){if(String(e.message||'').includes('UNIQUE'))H(E_DUP,409);throw e;}
return res({ok:true},200,c);
}
async function login(req,d,sec,k,c){
const b=await rj(req,4096),rk=String(b.recovery_key||b.recoveryCode||'').trim();if(rk)return await recRaw(rk,d,sec,k,c);
const un=String(b.username||'').trim(),pw=String(b.password??b.passphrase??'');if(!un||!pw)H('Benutzername und Passwort erforderlich.');
const ul=await hLook(un,k);
let u=await one(d,'SELECT id,display_name,username,username_lookup,password_hash,passphrase_hash,recovery_hash FROM users WHERE username_lookup=?',ul);
if(!u)u=await one(d,'SELECT id,display_name,username,username_lookup,password_hash,passphrase_hash,recovery_hash FROM users WHERE username_lookup IS NULL AND username=? COLLATE NOCASE',un);
if(!u)H('Ungültiger Benutzername oder Passwort.',401);
const ok=(u.password_hash&&await vPw(pw,u.password_hash))||(u.passphrase_hash&&await vPw(pw,u.passphrase_hash))||(nSec(pw).length>=16&&await vPw(nSec(pw),u.recovery_hash));
if(!ok)H('Ungültiger Benutzername oder Passwort.',401);
const dn=await dec(u.display_name,k),dun=await dec(u.username,k)||un;
if(!u.username_lookup||(u.username&&!String(u.username).startsWith('enc:v1:')))await run(d,'UPDATE users SET display_name=?,username=?,username_lookup=?,updated_at=? WHERE id=?',await enc(dn,k),await enc(dun,k),ul,Date.now(),u.id);
return res({userId:u.id,displayName:dn,username:dun,token:await sTok(u.id,sec),expiresInMs:TTL},200,c);
}
async function delAcc(d,u,c){
await d.batch([prep(d,'DELETE FROM group_shares WHERE created_by=?',[u.id]),prep(d,'DELETE FROM group_invites WHERE created_by=?',[u.id]),prep(d,'DELETE FROM user_movies WHERE user_id=?',[u.id]),prep(d,'UPDATE group_movies SET updated_by=(SELECT head_user_id FROM groups WHERE groups.id=group_movies.group_id) WHERE updated_by=? AND group_id IN(SELECT id FROM groups WHERE head_user_id<>?)',[u.id,u.id]),prep(d,'DELETE FROM groups WHERE head_user_id=?',[u.id]),prep(d,'DELETE FROM users WHERE id=?',[u.id])]);
return res({ok:true},200,c);
}
async function lGrps(d,u,k,c){
const{results}=await all(d,'SELECT g.id,g.name,g.head_user_id AS headUserId,gm.role,g.created_at AS createdAt FROM group_members gm JOIN groups g ON g.id=gm.group_id WHERE gm.user_id=? ORDER BY g.created_at DESC',u.id);
return res({groups:await Promise.all(results.map(async r=>({...r,name:await dec(r.name,k),role:await dec(r.role,k)})))},200,c);
}
async function mkG(req,d,u,k,c){
const nm=clean((await rj(req,4096)).name||'Unsere Filmsammlung',60),g=crypto.randomUUID(),now=Date.now();
await d.batch([prep(d,'INSERT INTO groups(id,name,head_user_id,created_at)VALUES(?,?,?,?)',[g,await enc(nm,k),u.id,now]),prep(d,'INSERT INTO group_members(group_id,user_id,role,joined_at)VALUES(?,?,?,?)',[g,u.id,await enc('head',k),now])]);
return res({id:g,name:nm,role:'head'},201,c);
}
async function renG(req,d,u,g,k,c){await reqR(d,g,u.id,new Set(['head']),k);const nm=clean((await rj(req,2048)).name||'',60);if(!nm)H('Gruppenname erforderlich.');await run(d,'UPDATE groups SET name=? WHERE id=?',await enc(nm,k),g);return res({ok:true,name:nm},200,c);}
async function lInvs(d,g,k,c){
const{results}=await all(d,'SELECT id,default_role AS defaultRole,created_at AS createdAt,expires_at AS expiresAt,max_uses AS maxUses,uses FROM group_invites WHERE group_id=? ORDER BY created_at DESC',g);
return res({invites:await Promise.all(results.map(async r=>({...r,defaultRole:await dec(r.defaultRole,k)})))},200,c);
}
async function mkInv(req,d,u,g,k,c){
const ar=await reqR(d,g,u.id,ADMIN,k),b=await rj(req,2048),dr=ASSIGN.has(b.defaultRole)?b.defaultRole:'viewer';
if(dr==='co_head'&&ar!=='head')H('Nur Group Head darf Co-Head-Einladungen erstellen.',403);
const hrs=Math.min(Math.max(Number(b.expiresHours||168),1),2160),max=b.maxUses?Math.min(Math.max(parseInt(b.maxUses,10),1),100):null;
const id=crypto.randomUUID(),cd=gCode(8,0),now=Date.now(),exp=now+hrs*36e5;
await run(d,'INSERT INTO group_invites(id,code_hash,group_id,default_role,created_by,created_at,expires_at,max_uses,uses)VALUES(?,?,?,?,?,?,?,?,0)',id,await hLook('inv:'+cd,k),g,await enc(dr,k),u.id,now,exp,max);
return res({inviteId:id,inviteCode:cd,defaultRole:dr,expiresAt:exp,maxUses:max},201,c);
}
async function joinG(req,d,u,k,c){
let raw=String((await rj(req,2048)).inviteCode||'').trim();
const m=raw.match(/[?&](?:invite|code)=([^&#\s]+)/i);if(m){try{raw=decodeURIComponent(m[1]);}catch{raw=m[1];}}
const cleanCd=raw.replace(/[^A-Za-z0-9]/g,'');
const cd=/^[a-f0-9]{32}$/i.test(cleanCd)?cleanCd.toLowerCase():(/^[A-Z0-9]{8}$/i.test(cleanCd)?cleanCd.toUpperCase():'');
if(!cd)H('Ungültiger Einladungscode (8 Zeichen oder Link).');
const inv=await one(d,'SELECT id,group_id,default_role,expires_at,max_uses,uses FROM group_invites WHERE code_hash IN(?,?)',await hLook('inv:'+cd,k),await s256(cd)),now=Date.now();
if(!inv||(inv.expires_at&&inv.expires_at<=now))H('Einladungscode ungültig oder abgelaufen.',404);
if(inv.max_uses&&inv.uses>=inv.max_uses)H('Nutzungslimit erreicht.',410);
const ex=await getR(d,inv.group_id,u.id,k);if(ex)return res({groupId:inv.group_id,role:ex,alreadyMember:true},200,c);
const upd=await run(d,'UPDATE group_invites SET uses=uses+1 WHERE id=? AND(max_uses IS NULL OR uses<max_uses)',inv.id);
if(!upd.meta||upd.meta.changes===0)H('Nutzungslimit erreicht.',410);
const dr=await dec(inv.default_role,k);
await run(d,'INSERT INTO group_members(group_id,user_id,role,joined_at)VALUES(?,?,?,?)',inv.group_id,u.id,await enc(dr,k),now);
return res({groupId:inv.group_id,role:dr},200,c);
}
const R_ORD={head:0,co_head:1,editor:2,viewer:3};
async function lMem(d,u,g,k,c){
await reqR(d,g,u.id,ROLES,k);
const{results}=await all(d,'SELECT gm.user_id AS userId,u.display_name AS displayName,u.username,gm.role,gm.joined_at AS joinedAt FROM group_members gm JOIN users u ON u.id=gm.user_id WHERE gm.group_id=? ORDER BY gm.joined_at ASC',g);
const out=await Promise.all(results.map(async r=>({...r,displayName:await dec(r.displayName,k),username:await dec(r.username,k),role:await dec(r.role,k)})));
out.sort((a,b)=>(R_ORD[a.role]??9)-(R_ORD[b.role]??9)||a.joinedAt-b.joinedAt);
return res({members:out},200,c);
}
async function chgR(req,d,u,g,t,k,c){
const ar=await reqR(d,g,u.id,ADMIN,k);if(t===u.id)H('Eigene Rolle nicht änderbar.');
const tr=await getR(d,g,t,k);if(!tr)H('Mitglied nicht gefunden.',404);
const nr=String((await rj(req,1024)).role||'');
if(nr==='head'){
if(ar!=='head')H('Nur der aktuelle Group Head kann die Inhaberschaft übertragen.',403);
if(tr==='head')H('Mitglied ist bereits Group Head.');
await d.batch([
prep(d,'UPDATE groups SET head_user_id=? WHERE id=?',[t,g]),
prep(d,'UPDATE group_members SET role=? WHERE group_id=? AND user_id=?',[await enc('head',k),g,t]),
prep(d,'UPDATE group_members SET role=? WHERE group_id=? AND user_id=?',[await enc('co_head',k),g,u.id])
]);
return res({ok:true,userId:t,role:'head',transferred:true},200,c);
}
if(tr==='head')H('Group Head nicht änderbar.',403);if(ar==='co_head'&&tr==='co_head')H('Nur Group Head darf Co-Heads ändern.',403);
if(!ASSIGN.has(nr))H('Ungültige Rolle.');if(nr==='co_head'&&ar!=='head')H('Nur Group Head darf Co-Head zuweisen.',403);
await run(d,'UPDATE group_members SET role=? WHERE group_id=? AND user_id=?',await enc(nr,k),g,t);return res({ok:true,userId:t,role:nr},200,c);
}
async function rmM(d,u,g,t,k,c){
const cr=await reqR(d,g,u.id,ROLES,k);
if(t===u.id){if(cr==='head')H('Group Head muss die Gruppe löschen.');}
else{if(!ADMIN.has(cr))H('Keine Admin-Berechtigung.',403);const tr=await getR(d,g,t,k);if(!tr)H('Mitglied nicht gefunden.',404);if(tr==='head'||(cr==='co_head'&&tr==='co_head'))H('Mitglied nicht entfernbar.',403);}
await run(d,'DELETE FROM group_members WHERE group_id=? AND user_id=?',g,t);return res({ok:true},200,c);
}
function mKey(mv){return mv.id!=null?`tmdb:${mv.id}`:`manual:${String(mv.title).trim().toLowerCase()}:${mv.year||''}`;}
function mPay(mv,rk){if(!mv||typeof mv!=='object'||!String(mv.title||'').trim())H('Ungültiges Filmobjekt.');const o={...mv};delete o._updatedAt;delete o._localUpdatedAt;o._syncKey=rk;return JSON.stringify(o);}
async function decMv(r,k){const o=JSON.parse(await dec(r.payloadJson,k)),sk=o._syncKey||r.movieKey;return{...o,_syncKey:sk,_updatedAt:r.updatedAt};}
async function putMeM(req,d,u,k,c){
const b=await rj(req,2*1024*1024),list=Array.isArray(b.movies)?b.movies:(b.movie?[b.movie]:[]);if(!list.length||list.length>500)H('Bitte 1-500 Filme senden.');
const now=Date.now(),st=await Promise.all(list.map(async mv=>{const rk=mKey(mv),hk=await hLook(rk,k),ep=await enc(mPay(mv,rk),k);return prep(d,'INSERT INTO user_movies(user_id,movie_key,payload_json,updated_at)VALUES(?,?,?,?)ON CONFLICT(user_id,movie_key)DO UPDATE SET payload_json=excluded.payload_json,updated_at=excluded.updated_at',[u.id,hk,ep,now]);}));
await d.batch(st);return res({ok:true,count:st.length,updatedAt:now},200,c);
}
async function putM(req,d,u,g,k,c){
await reqR(d,g,u.id,WRITE,k);const b=await rj(req,2*1024*1024),list=Array.isArray(b.movies)?b.movies:(b.movie?[b.movie]:[]);if(!list.length||list.length>500)H('Bitte 1-500 Filme senden.');
const now=Date.now(),st=await Promise.all(list.map(async mv=>{const rk=mKey(mv),hk=await hLook(rk,k),ep=await enc(mPay(mv,rk),k);return prep(d,'INSERT INTO group_movies(group_id,movie_key,payload_json,updated_by,updated_at)VALUES(?,?,?,?,?)ON CONFLICT(group_id,movie_key)DO UPDATE SET payload_json=excluded.payload_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at',[g,hk,ep,u.id,now]);}));
await d.batch(st);return res({ok:true,count:st.length,updatedAt:now},200,c);
}
async function auth(req,d,sec,k){
const m=(req.headers.get('Authorization')||'').match(/^Bearer\s+(.+)$/i);if(!m)H('Bearer-Token fehlt.',401);
const uid=await vTok(m[1],sec);if(!uid)H('Token ungültig oder abgelaufen.',401);
const u=await one(d,'SELECT id,display_name,username,password_hash,passphrase_hash FROM users WHERE id=?',uid);if(!u)H('Konto nicht gefunden.',401);
return{...u,display_name:await dec(u.display_name,k),username:await dec(u.username,k)};
}
async function getR(d,g,u,k){const r=await one(d,'SELECT role FROM group_members WHERE group_id=? AND user_id=?',g,u);return r?await dec(r.role,k):null;}
async function reqR(d,g,u,s,k){const r=await getR(d,g,u,k);if(!r||!s.has(r))H('Keine ausreichende Gruppenberechtigung.',403);return r;}
async function gEnc(s){const x=p=>cs.digest('SHA-256',te.encode(p+':'+s));const[ek,lk]=await Promise.all([cs.importKey('raw',await x('aes-gcm'),{name:'AES-GCM'},false,['encrypt','decrypt']),cs.importKey('raw',await x('hmac-lookup'),{name:'HMAC',hash:'SHA-256'},false,['sign'])]);return{ek,lk};}
async function hLook(v,k){return hex(new Uint8Array(await cs.sign('HMAC',k.lk,te.encode(String(v||'').trim().toLowerCase()))));}
async function enc(v,k){if(v==null)return null;const iv=crypto.getRandomValues(new Uint8Array(12));return`enc:v1:${b64e(iv)}:${b64e(new Uint8Array(await cs.encrypt({name:'AES-GCM',iv},k.ek,te.encode(String(v)))))}`;}
async function dec(v,k){if(v==null)return null;const s=String(v);if(!s.startsWith('enc:v1:'))return s;const p=s.split(':');if(p.length!==4)H('Entschlüsselungsfehler.',500);try{return td.decode(await cs.decrypt({name:'AES-GCM',iv:b64d(p[2])},k.ek,b64d(p[3])));}catch{H('Entschlüsselungsfehler (DATA_ENC_KEY prüfen).',500);}}
function gCode(n=20,sep=4){const a='23456789ABCDEFGHJKMNPQRSTUVWXYZ',b=crypto.getRandomValues(new Uint8Array(n));let o='';for(let i=0;i<n;i++){if(sep&&i>0&&i%sep===0)o+='-';o+=a[b[i]%a.length];}return o;}
const nSec=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,''),clean=(s,n)=>String(s||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,n)||'Unbenannt',s256=async t=>hex(new Uint8Array(await cs.digest('SHA-256',te.encode(t))));
async function hPw(s){const st=crypto.getRandomValues(new Uint8Array(16)),k=await cs.importKey('raw',te.encode(s),'PBKDF2',false,['deriveBits']);return`pbkdf2$${hex(st)}$${hex(new Uint8Array(await cs.deriveBits({name:'PBKDF2',salt:st,iterations:ITER,hash:'SHA-256'},k,256)))}`;}
async function vPw(s,v){const p=String(v||'').split('$');if(p.length!==3||p[0]!=='pbkdf2')return false;const k=await cs.importKey('raw',te.encode(s),'PBKDF2',false,['deriveBits']);return tsEq(new Uint8Array(await cs.deriveBits({name:'PBKDF2',salt:unhex(p[1]),iterations:ITER,hash:'SHA-256'},k,256)),unhex(p[2]));}
async function sTok(u,s){const pb=b64e(te.encode(JSON.stringify({sub:u,exp:Date.now()+TTL}))),k=await cs.importKey('raw',te.encode(s),{name:'HMAC',hash:'SHA-256'},false,['sign']);return`${pb}.${b64e(new Uint8Array(await cs.sign('HMAC',k,te.encode(pb))))}`;}
async function vTok(t,s){const p=String(t||'').split('.');if(p.length!==2)return null;const k=await cs.importKey('raw',te.encode(s),{name:'HMAC',hash:'SHA-256'},false,['verify']);if(!(await cs.verify('HMAC',k,b64d(p[1]),te.encode(p[0]))))return null;try{const o=JSON.parse(td.decode(b64d(p[0])));return o.sub&&o.exp&&Date.now()<=o.exp?o.sub:null;}catch{return null;}}
const okO=(o,e)=>!o||String(e.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean).includes(o);
function mkC(o,e){const h={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization','Vary':'Origin'};if(o&&okO(o,e))h['Access-Control-Allow-Origin']=o;return h;}
async function rj(r,m){const raw=await r.text();if(raw.length>m)H('Anfrage zu gross.',413);if(!raw)return{};try{return JSON.parse(raw);}catch{H('Ungültiges JSON.');}}
const dUrl=x=>{try{return decodeURIComponent(x);}catch{return x;}};
const res=(d,s,c)=>new Response(JSON.stringify(d),{status:s,headers:{'Content-Type':'application/json; charset=utf-8',...c}}),err=(m,s,c)=>res({error:m},s,c);
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''),unhex=h=>{const o=new Uint8Array(h.length/2);for(let i=0;i<o.length;i++)o[i]=parseInt(h.slice(i*2,i*2+2),16);return o;};
const b64e=b=>{let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');},b64d=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),o=new Uint8Array(b.length);for(let i=0;i<b.length;i++)o[i]=b.charCodeAt(i);return o;};
const tsEq=(a,b)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0;};
const escHtml=s=>String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
function parsePublicInviteCode(reqUrl){
let raw=(reqUrl.searchParams.get('code')??reqUrl.searchParams.get('invite')??'').trim();
if(!raw&&reqUrl.pathname.startsWith('/invite/')){
const seg=reqUrl.pathname.slice('/invite/'.length).split('/')[0]||'';
try{raw=decodeURIComponent(seg).trim();}catch{raw=seg.trim();}
}
if(!raw){
raw=(reqUrl.searchParams.get('group')??'').trim();
}
if(!raw)return{code:'',reason:'missing'};
const clean=raw.replace(/[\s-]+/g,'');
if(!/^[A-Za-z0-9]+$/.test(clean))return{code:'',reason:'malformed'};
if(/^[a-f0-9]{32}$/i.test(clean))return{code:clean.toLowerCase(),reason:null};
if(/^[A-Za-z0-9]{8}$/.test(clean))return{code:clean.toUpperCase(),reason:null};
return{code:'',reason:'malformed'};
}
function serveAssetLinks(req,env){
const rawFp=String(env.ANDROID_SHA256_FINGERPRINTS||DEFAULT_PLAY_SIGNING_SHA256);
const fps=rawFp.split(',').map(s=>s.trim()).filter(Boolean);
const pkg=String(env.ANDROID_PACKAGE_NAME||APP_PACKAGE_NAME).trim()||APP_PACKAGE_NAME;
const payload=JSON.stringify([{
relation:['delegate_permission/common.handle_all_urls'],
target:{namespace:'android_app',package_name:pkg,sha256_cert_fingerprints:fps.length?fps:[DEFAULT_PLAY_SIGNING_SHA256]}
}],null,2);
return new Response(req.method==='HEAD'?null:payload,{
status:200,
headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*'}
});
}
function serveInviteLanding(req,reqUrl,env){
const parsed=parsePublicInviteCode(reqUrl),code=parsed.code;
const webBase=String(env.WEB_APP_URL||'').trim();
const hasWebApp=Boolean(webBase&&/^https:\/\//i.test(webBase)&&!webBase.includes('YOUR_DOMAIN.com'));
const webUrl=hasWebApp&&code?`${webBase}${webBase.includes('?')?'&':'?'}code=${encodeURIComponent(code)}`:'';
const appUrl=code?`filmsammlung://join?code=${encodeURIComponent(code)}`:'filmsammlung://join';
const statusMsg=code?'Mit diesem Einladungscode kannst du der geteilten Filmsammlung-Gruppe beitreten.':(parsed.reason==='malformed'?'Der Einladungscode in diesem Link ist ungültig formatiert. Öffne die App und gib den Code manuell ein.':'In diesem Einladungs-Link fehlt der Code. Öffne die App und gib den 8-stelligen Code manuell ein.');
const codeBlock=code?`<div class="code-box"><code id="invite-code">${escHtml(code)}</code><button type="button" id="copy-btn" onclick="copyInviteCode()">📋 Code kopieren</button></div>`:'';
const webBtn=webUrl?`<a class="btn btn-secondary" href="${escHtml(webUrl)}">🌐 Im Browser öffnen</a>`:'';
const html=`<!DOCTYPE html>
<html lang="de-CH">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>Filmsammlung – Gruppeneinladung</title>
<style>
body{margin:0;padding:24px;font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;display:flex;min-height:100vh;align-items:center;justify-content:center;box-sizing:border-box}
.card{max-width:460px;width:100%;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:24px;box-shadow:0 16px 40px rgba(0,0,0,.35)}
h1{margin:0 0 8px;font-size:1.4rem}
p{margin:0 0 16px;color:#cbd5e1;line-height:1.5}
.code-box{display:flex;gap:8px;align-items:center;background:#0f172a;border:1px solid #334155;border-radius:10px;padding:10px 12px;margin-bottom:16px}
.code-box code{flex:1;font-size:1.15rem;font-weight:700;letter-spacing:.08em;word-break:break-all}
.actions{display:flex;flex-direction:column;gap:10px}
button,.btn{display:inline-flex;justify-content:center;align-items:center;padding:12px 16px;border-radius:10px;font-weight:600;text-decoration:none;border:0;cursor:pointer;font-size:0.95rem}
.btn-primary{background:#2563eb;color:#fff}
.btn-secondary{background:#334155;color:#f8fafc}
#copy-btn{background:#334155;color:#f8fafc;padding:8px 12px;font-size:.85rem}
.hint{margin-top:14px;font-size:.82rem;color:#94a3b8}
</style>
</head>
<body>
<main class="card">
<h1>🎬 Filmsammlung-Einladung</h1>
<p>${escHtml(statusMsg)}</p>
${codeBlock}
<div class="actions">
<a class="btn btn-primary" href="${escHtml(appUrl)}">📱 In der Filmsammlung-App öffnen</a>
${webBtn}
</div>
<p class="hint">Falls sich die App nicht automatisch öffnet, kopiere den Code und füge ihn in der App unter «Konto &amp; Cloud-Sync → Gruppen &amp; Rechte» ein.</p>
</main>
<script>
function copyInviteCode(){var el=document.getElementById('invite-code'),b=document.getElementById('copy-btn');if(!el)return;var txt=el.textContent||'';function done(){if(b)b.textContent='✓ Kopiert';}if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(done).catch(fallback);}else{fallback();}function fallback(){try{var t=document.createElement('textarea');t.value=txt;t.style.position='fixed';t.style.top='-9999px';document.body.appendChild(t);t.select();if(document.execCommand('copy'))done();document.body.removeChild(t);}catch(e){}}}
</script>
</body>
</html>`;
return new Response(req.method==='HEAD'?null:html,{
status:200,
headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}
});
}


/* === Filmsammlung Add-On Helpers === */
const _featEnc = new TextEncoder();

async function _featSha256Hex(input) {
    const digest = await crypto.subtle.digest('SHA-256', _featEnc.encode(String(input || '')));
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

function _featRandomToken(bytes = 24) {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    return btoa(String.fromCharCode(...arr))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

function _featJsonResp(payload, status, headers = {}) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            ...headers
        }
    });
}

async function checkRateLimit(db, request, bucketName, limit = 12, windowSec = 60) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const ipHash = (await _featSha256Hex(ip)).slice(0, 24);
    const key = `${bucketName}:${ipHash}`;
    const now = Date.now();
    const windowMs = windowSec * 1000;

    const existing = await db
        .prepare('SELECT count, window_start FROM rate_limits WHERE bucket_key = ?')
        .bind(key)
        .first();

    if (!existing || now - Number(existing.window_start) >= windowMs) {
        await db
            .prepare('INSERT INTO rate_limits (bucket_key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(bucket_key) DO UPDATE SET count = 1, window_start = excluded.window_start')
            .bind(key, now)
            .run();
        return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSec: 0 };
    }

    const nextCount = Number(existing.count) + 1;
    if (nextCount > limit) {
        const retryAfterSec = Math.max(1, Math.ceil((Number(existing.window_start) + windowMs - now) / 1000));
        return { allowed: false, remaining: 0, retryAfterSec };
    }

    await db
        .prepare('UPDATE rate_limits SET count = ? WHERE bucket_key = ?')
        .bind(nextCount, key)
        .run();

    return { allowed: true, remaining: Math.max(0, limit - nextCount), retryAfterSec: 0 };
}

async function enforceLimit(db, request, bucketName, limit, windowSec, corsHeaders) {
    const rl = await checkRateLimit(db, request, bucketName, limit, windowSec);
    if (!rl.allowed) {
        return _featJsonResp(
            { error: 'Zu viele Anfragen. Bitte warte kurz.' },
            429,
            { ...corsHeaders, 'Retry-After': String(rl.retryAfterSec) }
        );
    }
    return null;
}

async function verifyTurnstile(env, token, remoteIp) {
    if (!env.TURNSTILE_SECRET_KEY) return true;
    if (!token) return false;
    const form = new URLSearchParams();
    form.set('secret', env.TURNSTILE_SECRET_KEY);
    form.set('response', token);
    if (remoteIp) form.set('remoteip', remoteIp);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: form
    });
    const data = await res.json().catch(() => ({}));
    return Boolean(data.success);
}

async function getCached(db, cacheKey) {
    const now = Date.now();
    const row = await db
        .prepare('SELECT payload_json, expires_at FROM api_cache WHERE cache_key = ?')
        .bind(cacheKey)
        .first();
    if (!row) return null;
    if (Number(row.expires_at) <= now) {
        await db.prepare('DELETE FROM api_cache WHERE cache_key = ?').bind(cacheKey).run();
        return null;
    }
    try {
        return JSON.parse(row.payload_json);
    } catch {
        return null;
    }
}

async function putCached(db, cacheKey, payload, ttlSeconds = 86400) {
    const now = Date.now();
    const expiresAt = now + ttlSeconds * 1000;
    await db
        .prepare('INSERT INTO api_cache (cache_key, payload_json, expires_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET payload_json = excluded.payload_json, expires_at = excluded.expires_at, updated_at = excluded.updated_at')
        .bind(cacheKey, JSON.stringify(payload), expiresAt, now)
        .run();
}

async function handleGroupVersion(request, db, groupId, corsHeaders = {}) {
    const row = await db
        .prepare('SELECT COUNT(*) AS movie_count, COALESCE(MAX(updated_at), 0) AS last_updated FROM group_movies WHERE group_id = ?')
        .bind(groupId)
        .first();

    const count = Number(row?.movie_count || 0);
    const updatedAt = Number(row?.last_updated || 0);
    const version = `${updatedAt}-${count}`;
    const etag = `"${version}"`;

    if (request.headers.get('If-None-Match') === etag) {
        return new Response(null, {
            status: 304,
            headers: { ...corsHeaders, ETag: etag, 'Cache-Control': 'no-cache' }
        });
    }

    return _featJsonResp(
        { groupId, version, updatedAt, count },
        200,
        { ...corsHeaders, ETag: etag, 'Cache-Control': 'no-cache' }
    );
}

async function handleCreateShare(request, db, groupId, userId, corsHeaders = {}) {
    const body = await request.json().catch(() => ({}));
    const rawLabel = String(body?.label || 'Geteilte Filmliste').trim().slice(0, 80);
    const expiresInDays = Number(body?.expiresInDays || 0);
    const now = Date.now();
    const expiresAt = expiresInDays > 0 && expiresInDays <= 365
        ? now + expiresInDays * 86400 * 1000
        : null;

    const token = _featRandomToken(24);
    const tokenHash = await _featSha256Hex(token);

    await db
        .prepare('INSERT INTO group_shares (token_hash, group_id, label, created_by, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, NULL)')
        .bind(tokenHash, groupId, rawLabel, userId, now, expiresAt)
        .run();

    return _featJsonResp(
        {
            token,
            id: tokenHash.slice(0, 16),
            label: rawLabel,
            shareUrl: `https://filmsammlung.github.io/share/?token=${encodeURIComponent(token)}`,
            createdAt: now,
            expiresAt
        },
        201,
        corsHeaders
    );
}

async function handleListShares(db, groupId, corsHeaders = {}) {
    const { results } = await db
        .prepare('SELECT token_hash, label, created_at, expires_at, revoked_at FROM group_shares WHERE group_id = ? AND revoked_at IS NULL ORDER BY created_at DESC')
        .bind(groupId)
        .all();

    const shares = (results || []).map((row) => ({
        id: String(row.token_hash).slice(0, 16),
        label: row.label,
        createdAt: Number(row.created_at),
        expiresAt: row.expires_at ? Number(row.expires_at) : null
    }));

    return _featJsonResp({ shares }, 200, corsHeaders);
}

async function handleRevokeShare(db, groupId, shareIdPrefix, corsHeaders = {}) {
    const prefix = String(shareIdPrefix || '').replace(/[^a-f0-9]/gi, '').slice(0, 64);
    if (prefix.length < 8) {
        return _featJsonResp({ error: 'Ungültige Share-ID' }, 400, corsHeaders);
    }
    const now = Date.now();
    await db
        .prepare('UPDATE group_shares SET revoked_at = ? WHERE group_id = ? AND token_hash LIKE ?')
        .bind(now, groupId, `${prefix}%`)
        .run();

    return _featJsonResp({ ok: true, revokedId: prefix }, 200, corsHeaders);
}

async function handleGetPublicShare(db, rawToken, decryptFn, corsHeaders = {}) {
    const token = String(rawToken || '').trim();
    if (token.length < 16 || token.length > 128) {
        return _featJsonResp({ error: 'Ungültiger Freigabelink' }, 404, corsHeaders);
    }

    const tokenHash = await _featSha256Hex(token);
    const share = await db
        .prepare('SELECT group_id, label, expires_at, revoked_at FROM group_shares WHERE token_hash = ?')
        .bind(tokenHash)
        .first();

    if (!share || share.revoked_at) {
        return _featJsonResp({ error: 'Freigabelink nicht gefunden oder widerrufen' }, 404, corsHeaders);
    }
    if (share.expires_at && Number(share.expires_at) <= Date.now()) {
        return _featJsonResp({ error: 'Freigabelink ist abgelaufen' }, 410, corsHeaders);
    }

    const { results } = await db
        .prepare('SELECT payload_json, updated_at FROM group_movies WHERE group_id = ? ORDER BY updated_at DESC')
        .bind(share.group_id)
        .all();

    const movies = [];
    for (const row of results || []) {
        try {
            const plain = decryptFn ? await decryptFn(row.payload_json) : row.payload_json;
            const m = typeof plain === 'string' ? JSON.parse(plain) : plain;
            movies.push({
                title: m.title || '',
                year: m.year || null,
                fsk: m.fsk ?? 'unknown',
                genres: Array.isArray(m.genres) ? m.genres : [],
                director: m.director || '',
                runtime: m.runtime || null,
                voteAverage: m.voteAverage || 0,
                shelfCategory: m.shelfCategory || null,
                posterUrl: typeof m.posterUrl === 'string' && m.posterUrl.startsWith('https://') ? m.posterUrl : null,
                updatedAt: Number(row.updated_at)
            });
        } catch {
            // Skip unreadable rows safely
        }
    }

    return _featJsonResp(
        {
            label: share.label,
            count: movies.length,
            expiresAt: share.expires_at ? Number(share.expires_at) : null,
            movies
        },
        200,
        corsHeaders
    );
}
