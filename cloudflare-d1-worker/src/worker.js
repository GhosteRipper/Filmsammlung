const TTL=2592e6,ITER=1e5,ROLES=new Set(['head','co_head','editor','viewer']),ASSIGN=new Set(['co_head','editor','viewer']),WRITE=new Set(['head','co_head','editor']),ADMIN=new Set(['head','co_head']);
const te=new TextEncoder(),td=new TextDecoder();

export default{
async fetch(req,env){
  const orig=req.headers.get('Origin')||'',cors=mkCors(orig,env);
  if(req.method==='OPTIONS')return okOrig(orig,env)?new Response(null,{status:204,headers:cors}):new Response('Forbidden Origin',{status:403});
  if(orig&&!okOrig(orig,env))return err('Origin not allowed',403,cors);
  if(!env.AUTH_SECRET||env.AUTH_SECRET.length<32)return err('Server misconfigured: AUTH_SECRET missing',500,cors);
  try{
    const p=new URL(req.url).pathname.replace(/\/+$/,'')||'/',m=req.method;
    if((p==='/'||p==='/health')&&m==='GET')return res({ok:true,service:'filmsammlung-db'},200,cors);
    if(p==='/auth/register'&&m==='POST')return await reg(req,env,cors);
    if(p==='/auth/recover'&&m==='POST')return await rec(req,env,cors);
    if(p==='/auth/login'&&m==='POST')return await login(req,env,cors);
    const u=await auth(req,env);
    if(p==='/auth/me'&&m==='GET')return res({userId:u.id,displayName:u.display_name,username:u.username||null},200,cors);
    if(p==='/auth/credentials'&&m==='PATCH')return await updCreds(req,env,u,cors);
    if(p==='/auth/refresh'&&m==='POST')return res({token:await signTok(u.id,env.AUTH_SECRET),expiresInMs:TTL},200,cors);
    if(p==='/groups'&&m==='GET')return await listGroups(env,u,cors);
    if(p==='/groups'&&m==='POST')return await mkGroup(req,env,u,cors);
    if(p==='/groups/join'&&m==='POST')return await joinGroup(req,env,u,cors);
    const gm=p.match(/^\/groups\/([A-Za-z0-9-]+)(?:\/(.*))?$/);
    if(!gm)return err('Not Found',404,cors);
    const gid=gm[1],sub=gm[2]||'';
    if(!sub&&m==='PATCH')return await renGroup(req,env,u,gid,cors);
    if(!sub&&m==='DELETE')return await delGroup(env,u,gid,cors);
    if(sub==='invites'&&m==='GET')return await listInv(env,u,gid,cors);
    if(sub==='invites'&&m==='POST')return await mkInv(req,env,u,gid,cors);
    const idel=sub.match(/^invites\/([A-Za-z0-9-]+)$/);
    if(idel&&m==='DELETE')return await delInv(env,u,gid,idel[1],cors);
    if(sub==='members'&&m==='GET')return await listMem(env,u,gid,cors);
    const mem=sub.match(/^members\/([A-Za-z0-9-]+)$/);
    if(mem&&m==='PATCH')return await chgRole(req,env,u,gid,mem[1],cors);
    if(mem&&m==='DELETE')return await rmMem(env,u,gid,mem[1],cors);
    if(sub==='movies'&&m==='GET')return await getMov(env,u,gid,cors);
    if(sub==='movies'&&m==='PUT')return await putMov(req,env,u,gid,cors);
    const mdel=sub.match(/^movies\/([^/]+)$/);
    if(mdel&&m==='DELETE')return await delMov(env,u,gid,decodeURIComponent(mdel[1]),cors);
    return err('Not Found',404,cors);
  }catch(e){return e instanceof HttpErr?err(e.message,e.status,cors):err('Internal Server Error',500,cors);}
}};

async function reg(req,env,cors){
  const b=await rjson(req,4096),name=clean(b.displayName||'Film-Fan',40),uid=crypto.randomUUID(),rc=genCode(),norm=normSec(rc),now=Date.now();
  await env.DB.prepare('INSERT INTO users (id,display_name,recovery_lookup,recovery_hash,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .bind(uid,name,await sha256(norm),await hashPw(norm),now,now).run();
  return res({userId:uid,displayName:name,token:await signTok(uid,env.AUTH_SECRET),recoveryCode:rc,expiresInMs:TTL},201,cors);
}

async function rec(req,env,cors){
  const norm=normSec((await rjson(req,4096)).recoveryCode||'');
  if(norm.length<16)throw new HttpErr('Invalid recovery code',400);
  const u=await env.DB.prepare('SELECT id,display_name,username,recovery_hash FROM users WHERE recovery_lookup=?').bind(await sha256(norm)).first();
  if(!u||!(await verPw(norm,u.recovery_hash)))throw new HttpErr('Invalid recovery code',401);
  return res({userId:u.id,displayName:u.display_name,username:u.username||null,token:await signTok(u.id,env.AUTH_SECRET),expiresInMs:TTL},200,cors);
}

async function updCreds(req,env,u,cors){
  const b=await rjson(req,4096),up=[],pr=[];
  if(typeof b.displayName==='string'){up.push('display_name=?');pr.push(clean(b.displayName,40));}
  if(typeof b.username==='string'&&b.username.trim()){
    const un=b.username.trim();
    if(!/^[A-Za-z0-9_.-]{3,24}$/.test(un))throw new HttpErr('Username must be 3-24 chars (letters, numbers, _ . -)',400);
    if(typeof b.passphrase!=='string'||b.passphrase.length<8)throw new HttpErr('Passphrase must be at least 8 characters',400);
    up.push('username=?','passphrase_hash=?');pr.push(un,await hashPw(b.passphrase));
  }
  if(!up.length)throw new HttpErr('Nothing to update',400);
  up.push('updated_at=?');pr.push(Date.now(),u.id);
  try{await env.DB.prepare(`UPDATE users SET ${up.join(',')} WHERE id=?`).bind(...pr).run();}
  catch(e){if(String(e.message||'').includes('UNIQUE'))throw new HttpErr('Username already taken',409);throw e;}
  return res({ok:true},200,cors);
}

async function login(req,env,cors){
  const b=await rjson(req,4096),un=String(b.username||'').trim(),pw=String(b.passphrase||'');
  if(!un||!pw)throw new HttpErr('Username and passphrase required',400);
  const u=await env.DB.prepare('SELECT id,display_name,username,passphrase_hash FROM users WHERE username=? COLLATE NOCASE').bind(un).first();
  if(!u||!u.passphrase_hash||!(await verPw(pw,u.passphrase_hash)))throw new HttpErr('Invalid username or passphrase',401);
  return res({userId:u.id,displayName:u.display_name,username:u.username,token:await signTok(u.id,env.AUTH_SECRET),expiresInMs:TTL},200,cors);
}

async function listGroups(env,u,cors){
  const{results}=await env.DB.prepare(
    'SELECT g.id,g.name,g.head_user_id AS headUserId,gm.role,g.created_at AS createdAt FROM group_members gm JOIN groups g ON g.id=gm.group_id WHERE gm.user_id=? ORDER BY g.created_at DESC'
  ).bind(u.id).all();
  return res({groups:results},200,cors);
}

async function mkGroup(req,env,u,cors){
  const name=clean((await rjson(req,4096)).name||'Unsere Filmsammlung',60),gid=crypto.randomUUID(),now=Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO groups (id,name,head_user_id,created_at) VALUES (?,?,?,?)').bind(gid,name,u.id,now),
    env.DB.prepare('INSERT INTO group_members (group_id,user_id,role,joined_at) VALUES (?,?,?,?)').bind(gid,u.id,'head',now)
  ]);
  return res({id:gid,name,role:'head'},201,cors);
}

async function renGroup(req,env,u,gid,cors){
  await reqRole(env,gid,u.id,new Set(['head']));
  const name=clean((await rjson(req,2048)).name||'',60);
  if(!name)throw new HttpErr('Group name required',400);
  await env.DB.prepare('UPDATE groups SET name=? WHERE id=?').bind(name,gid).run();
  return res({ok:true,name},200,cors);
}

async function delGroup(env,u,gid,cors){
  await reqRole(env,gid,u.id,new Set(['head']));
  await env.DB.prepare('DELETE FROM groups WHERE id=?').bind(gid).run();
  return res({ok:true},200,cors);
}

async function mkInv(req,env,u,gid,cors){
  const ar=await reqRole(env,gid,u.id,ADMIN),b=await rjson(req,2048);
  const dr=ASSIGN.has(b.defaultRole)?b.defaultRole:'viewer';
  if(dr==='co_head'&&ar!=='head')throw new HttpErr('Only Group Head can create Co-Head invites',403);
  const hrs=Math.min(Math.max(Number(b.expiresHours||168),1),2160),max=b.maxUses?Math.min(Math.max(parseInt(b.maxUses,10),1),100):null;
  const iid=crypto.randomUUID(),code=hex(crypto.getRandomValues(new Uint8Array(16))),now=Date.now(),exp=now+hrs*36e5;
  await env.DB.prepare('INSERT INTO group_invites (id,code_hash,group_id,default_role,created_by,created_at,expires_at,max_uses,uses) VALUES (?,?,?,?,?,?,?,?,0)')
    .bind(iid,await sha256(code),gid,dr,u.id,now,exp,max).run();
  return res({inviteId:iid,inviteCode:code,defaultRole:dr,expiresAt:exp,maxUses:max},201,cors);
}

async function listInv(env,u,gid,cors){
  await reqRole(env,gid,u.id,ADMIN);
  const{results}=await env.DB.prepare('SELECT id,default_role AS defaultRole,created_at AS createdAt,expires_at AS expiresAt,max_uses AS maxUses,uses FROM group_invites WHERE group_id=? ORDER BY created_at DESC').bind(gid).all();
  return res({invites:results},200,cors);
}

async function delInv(env,u,gid,iid,cors){
  await reqRole(env,gid,u.id,ADMIN);
  await env.DB.prepare('DELETE FROM group_invites WHERE id=? AND group_id=?').bind(iid,gid).run();
  return res({ok:true},200,cors);
}

async function joinGroup(req,env,u,cors){
  const code=String((await rjson(req,2048)).inviteCode||'').trim().toLowerCase();
  if(!/^[a-f0-9]{32}$/.test(code))throw new HttpErr('Invalid invite code format',400);
  const inv=await env.DB.prepare('SELECT id,group_id,default_role,expires_at,max_uses,uses FROM group_invites WHERE code_hash=?').bind(await sha256(code)).first(),now=Date.now();
  if(!inv||(inv.expires_at&&inv.expires_at<=now))throw new HttpErr('Invite code is invalid or expired',404);
  if(inv.max_uses&&inv.uses>=inv.max_uses)throw new HttpErr('Invite code usage limit reached',410);
  const ex=await getRole(env,inv.group_id,u.id);
  if(ex)return res({groupId:inv.group_id,role:ex,alreadyMember:true},200,cors);
  const upd=await env.DB.prepare('UPDATE group_invites SET uses=uses+1 WHERE id=? AND (max_uses IS NULL OR uses<max_uses)').bind(inv.id).run();
  if(!upd.meta||upd.meta.changes===0)throw new HttpErr('Invite code usage limit reached',410);
  await env.DB.prepare('INSERT INTO group_members (group_id,user_id,role,joined_at) VALUES (?,?,?,?)').bind(inv.group_id,u.id,inv.default_role,now).run();
  return res({groupId:inv.group_id,role:inv.default_role},200,cors);
}

async function listMem(env,u,gid,cors){
  await reqRole(env,gid,u.id,ROLES);
  const{results}=await env.DB.prepare(
    "SELECT gm.user_id AS userId,u.display_name AS displayName,u.username,gm.role,gm.joined_at AS joinedAt FROM group_members gm JOIN users u ON u.id=gm.user_id WHERE gm.group_id=? ORDER BY CASE gm.role WHEN 'head' THEN 0 WHEN 'co_head' THEN 1 WHEN 'editor' THEN 2 ELSE 3 END,gm.joined_at ASC"
  ).bind(gid).all();
  return res({members:results},200,cors);
}

async function chgRole(req,env,u,gid,tid,cors){
  const ar=await reqRole(env,gid,u.id,ADMIN);
  if(tid===u.id)throw new HttpErr('Cannot change your own role',400);
  const tr=await getRole(env,gid,tid);
  if(!tr)throw new HttpErr('Member not found',404);
  if(tr==='head')throw new HttpErr('Cannot modify Group Head',403);
  if(ar==='co_head'&&tr==='co_head')throw new HttpErr('Only Group Head can modify Co-Heads',403);
  const nr=String((await rjson(req,1024)).role||'');
  if(!ASSIGN.has(nr))throw new HttpErr('Role must be co_head, editor, or viewer',400);
  if(nr==='co_head'&&ar!=='head')throw new HttpErr('Only Group Head can assign Co-Head',403);
  await env.DB.prepare('UPDATE group_members SET role=? WHERE group_id=? AND user_id=?').bind(nr,gid,tid).run();
  return res({ok:true,userId:tid,role:nr},200,cors);
}

async function rmMem(env,u,gid,tid,cors){
  const cr=await reqRole(env,gid,u.id,ROLES);
  if(tid===u.id){if(cr==='head')throw new HttpErr('Group Head must delete the group instead of leaving',400);}
  else{
    if(!ADMIN.has(cr))throw new HttpErr('Forbidden: Admin role required',403);
    const tr=await getRole(env,gid,tid);
    if(!tr)throw new HttpErr('Member not found',404);
    if(tr==='head'||(cr==='co_head'&&tr==='co_head'))throw new HttpErr('Cannot remove this member',403);
  }
  await env.DB.prepare('DELETE FROM group_members WHERE group_id=? AND user_id=?').bind(gid,tid).run();
  return res({ok:true},200,cors);
}

async function getMov(env,u,gid,cors){
  const role=await reqRole(env,gid,u.id,ROLES);
  const{results}=await env.DB.prepare('SELECT movie_key AS movieKey,payload_json AS payloadJson,updated_at AS updatedAt FROM group_movies WHERE group_id=?').bind(gid).all();
  return res({role,movies:results.map(r=>({...JSON.parse(r.payloadJson),_syncKey:r.movieKey,_updatedAt:r.updatedAt}))},200,cors);
}

async function putMov(req,env,u,gid,cors){
  await reqRole(env,gid,u.id,WRITE);
  const b=await rjson(req,2*1024*1024),list=Array.isArray(b.movies)?b.movies:(b.movie?[b.movie]:[]);
  if(!list.length||list.length>500)throw new HttpErr('Provide 1 to 500 movies per request',400);
  const now=Date.now(),stmts=list.map(mv=>{
    if(!mv||typeof mv!=='object'||!String(mv.title||'').trim())throw new HttpErr('Invalid movie object',400);
    const c={...mv};delete c._syncKey;delete c._updatedAt;
    const k=mv.id!=null?`tmdb:${mv.id}`:`manual:${String(mv.title).trim().toLowerCase()}:${mv.year||''}`;
    return env.DB.prepare('INSERT INTO group_movies (group_id,movie_key,payload_json,updated_by,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(group_id,movie_key) DO UPDATE SET payload_json=excluded.payload_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at')
      .bind(gid,k,JSON.stringify(c),u.id,now);
  });
  await env.DB.batch(stmts);
  return res({ok:true,count:stmts.length,updatedAt:now},200,cors);
}

async function delMov(env,u,gid,key,cors){
  await reqRole(env,gid,u.id,WRITE);
  await env.DB.prepare('DELETE FROM group_movies WHERE group_id=? AND movie_key=?').bind(gid,key).run();
  return res({ok:true},200,cors);
}

class HttpErr extends Error{constructor(m,s){super(m);this.status=s;}}

async function auth(req,env){
  const m=(req.headers.get('Authorization')||'').match(/^Bearer\s+(.+)$/i);
  if(!m)throw new HttpErr('Missing Bearer token',401);
  const uid=await verTok(m[1],env.AUTH_SECRET);
  if(!uid)throw new HttpErr('Invalid or expired token',401);
  const u=await env.DB.prepare('SELECT id,display_name,username FROM users WHERE id=?').bind(uid).first();
  if(!u)throw new HttpErr('User not found',401);
  return u;
}

async function getRole(env,gid,uid){
  const r=await env.DB.prepare('SELECT role FROM group_members WHERE group_id=? AND user_id=?').bind(gid,uid).first();
  return r?r.role:null;
}

async function reqRole(env,gid,uid,set){
  const r=await getRole(env,gid,uid);
  if(!r||!set.has(r))throw new HttpErr('Forbidden: insufficient group permissions',403);
  return r;
}

function genCode(){
  const a='23456789ABCDEFGHJKMNPQRSTUVWXYZ',b=crypto.getRandomValues(new Uint8Array(20));
  let o='';for(let i=0;i<b.length;i++){if(i>0&&i%4===0)o+='-';o+=a[b[i]%a.length];}return o;
}

const normSec=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const clean=(s,n)=>String(s||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,n)||'Unbenannt';
const sha256=async t=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',te.encode(t))));

async function hashPw(s){
  const salt=crypto.getRandomValues(new Uint8Array(16)),k=await crypto.subtle.importKey('raw',te.encode(s),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:ITER,hash:'SHA-256'},k,256);
  return `pbkdf2$${hex(salt)}$${hex(new Uint8Array(bits))}`;
}

async function verPw(s,st){
  const p=String(st||'').split('$');if(p.length!==3||p[0]!=='pbkdf2')return false;
  const k=await crypto.subtle.importKey('raw',te.encode(s),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:unhex(p[1]),iterations:ITER,hash:'SHA-256'},k,256);
  return tsEq(new Uint8Array(bits),unhex(p[2]));
}

async function signTok(uid,sec){
  const pb=b64e(te.encode(JSON.stringify({sub:uid,exp:Date.now()+TTL}))),k=await crypto.subtle.importKey('raw',te.encode(sec),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return `${pb}.${b64e(new Uint8Array(await crypto.subtle.sign('HMAC',k,te.encode(pb))))}`;
}

async function verTok(tok,sec){
  const p=String(tok||'').split('.');if(p.length!==2)return null;
  const k=await crypto.subtle.importKey('raw',te.encode(sec),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if(!(await crypto.subtle.verify('HMAC',k,b64d(p[1]),te.encode(p[0]))))return null;
  try{const o=JSON.parse(td.decode(b64d(p[0])));return o.sub&&o.exp&&Date.now()<=o.exp?o.sub:null;}catch{return null;}
}

const okOrig=(o,env)=>!o||String(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean).includes(o);

function mkCors(o,env){
  const h={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization','Vary':'Origin'};
  if(o&&okOrig(o,env))h['Access-Control-Allow-Origin']=o;
  return h;
}

async function rjson(req,max){
  const raw=await req.text();if(raw.length>max)throw new HttpErr('Payload too large',413);
  if(!raw)return{};try{return JSON.parse(raw);}catch{throw new HttpErr('Invalid JSON',400);}
}

const res=(d,s,c)=>new Response(JSON.stringify(d),{status:s,headers:{'Content-Type':'application/json; charset=utf-8',...c}});
const err=(m,s,c)=>res({error:m},s,c);
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=h=>{const o=new Uint8Array(h.length/2);for(let i=0;i<o.length;i++)o[i]=parseInt(h.slice(i*2,i*2+2),16);return o;};
const b64e=b=>{let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const b64d=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),o=new Uint8Array(b.length);for(let i=0;i<b.length;i++)o[i]=b.charCodeAt(i);return o;};
const tsEq=(a,b)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0;};
