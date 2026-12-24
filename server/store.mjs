import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {secret,digest,passwordHash,passwordVerify,HttpError,requireText,requirePassword,email} from './security.mjs';
const HOUR=3600000, MINUTE=60000;
const now=()=>Date.now();
const publicUser=u=>({id:u.id,name:u.name,email:u.email,role:u.role});
const error=(status,msg)=>{throw new HttpError(status,msg)};
const check=(condition,status,msg)=>{if(!condition)error(status,msg)};
export class Store {
 constructor(path=':memory:') {
  this.db=new DatabaseSync(path);
  this.db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS licenses(id TEXT PRIMARY KEY,label TEXT NOT NULL,key_hash TEXT UNIQUE NOT NULL,capacity INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,expires INTEGER NOT NULL,revoked INTEGER);
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','member')),license_id TEXT REFERENCES licenses(id),created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS auth_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,title TEXT NOT NULL,host_id TEXT NOT NULL REFERENCES users(id),status TEXT NOT NULL CHECK(status IN ('waiting','active','closed')),invite_hash TEXT UNIQUE,invite_expires INTEGER,created INTEGER NOT NULL,expires INTEGER NOT NULL,closed INTEGER);
 CREATE TABLE IF NOT EXISTS participants(room_id TEXT NOT NULL REFERENCES rooms(id),user_id TEXT NOT NULL REFERENCES users(id),state TEXT NOT NULL CHECK(state IN ('pending','approved','rejected')),created INTEGER NOT NULL,PRIMARY KEY(room_id,user_id));
 CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,room_id TEXT NOT NULL REFERENCES rooms(id),user_id TEXT NOT NULL REFERENCES users(id),body TEXT NOT NULL,created INTEGER NOT NULL,nonce TEXT NOT NULL,UNIQUE(room_id,user_id,nonce));
 CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,action TEXT NOT NULL,actor TEXT,subject TEXT,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS room_messages ON messages(room_id,id); CREATE INDEX IF NOT EXISTS room_participants ON participants(user_id); CREATE INDEX IF NOT EXISTS auth_expiry ON auth_sessions(expires);
 `);
 }
 run(sql,...args){return this.db.prepare(sql).run(...args);}
 get(sql,...args){return this.db.prepare(sql).get(...args);}
 all(sql,...args){return this.db.prepare(sql).all(...args);}
 tx(fn){this.db.exec('BEGIN IMMEDIATE');try{const out=fn();this.db.exec('COMMIT');return out}catch(e){this.db.exec('ROLLBACK');throw e}}
 audit(action,actor=null,subject=null){this.run('INSERT INTO audit(action,actor,subject,created) VALUES(?,?,?,?)',action,actor,subject,now());}
 initialized(){return Boolean(this.get("SELECT id FROM users WHERE role='admin' LIMIT 1"))}
 setup(input){
  const name=requireText(input.name,'Name',2,60), addr=email(input.email), pw=passwordHash(requirePassword(input.password));
  return this.tx(()=>{check(!this.initialized(),409,'Workspace is already initialized.');const id=randomUUID();this.run("INSERT INTO users VALUES(?,?,?,?, 'admin',NULL,?)",id,name,addr,pw,now());this.audit('owner_initialized',id);return this.loginUser(this.get('SELECT * FROM users WHERE id=?',id))})
 }
 loginUser(user){const token=secret(32);this.run('INSERT INTO auth_sessions VALUES(?,?,?)',digest(token),user.id,now()+12*HOUR);return {token,user:publicUser(user)}}
 login(input){
  const addr=email(input.email),pw=requirePassword(input.password);
  const user=this.get('SELECT * FROM users WHERE email=?',addr);
  const valid=passwordVerify(pw,user?.password_hash??'00000000000000000000000000000000:'+ '0'.repeat(128));
  check(user&&valid&&this.userEnabled(user),401,'Invalid credentials or inactive enrollment.');
  this.audit('signed_in',user.id);return this.loginUser(user)
 }
 userEnabled(u){if(u.role==='admin')return true;const l=this.get('SELECT * FROM licenses WHERE id=?',u.license_id);return l && !l.revoked && l.expires>now()}
 auth(token){if(!token||token.length>128)return null;const u=this.get('SELECT u.* FROM auth_sessions s JOIN users u ON s.user_id=u.id WHERE s.token_hash=? AND s.expires>?',digest(token),now());return u&&this.userEnabled(u)?publicUser(u):null}
 logout(token,user){this.run('DELETE FROM auth_sessions WHERE token_hash=?',digest(token));this.audit('signed_out',user.id)}
 admin(user){check(user.role==='admin',403,'Owner access required.')}
 createLicense(user,input){
  this.admin(user);const label=requireText(input.label,'Label',2,80),cap=Number(input.capacity),days=Number(input.days);
  check(Number.isInteger(cap)&&cap>=1&&cap<=100,400,'Enrollment limit must be 1–100.');
  check(Number.isInteger(days)&&days>=1&&days<=365,400,'Validity must be 1–365 days.');
  const id=randomUUID(),key='RL-'+secret(24);
  this.run('INSERT INTO licenses(id,label,key_hash,capacity,created,expires) VALUES(?,?,?,?,?,?)',id,label,digest(key),cap,now(),now()+days*24*HOUR);
  this.audit('license_created',user.id,id);return {id,key}
 }
 licenses(user){this.admin(user);return this.all('SELECT id,label,capacity,used,created,expires,revoked FROM licenses ORDER BY created DESC')}
 rotateLicense(user,id){this.admin(user);return this.tx(()=>{const l=this.get('SELECT * FROM licenses WHERE id=?',id);check(l,404,'License not found.');check(!l.revoked&&l.expires>now(),409,'License is inactive.');const key='RL-'+secret(24);this.run('UPDATE licenses SET key_hash=? WHERE id=?',digest(key),id);this.audit('license_rotated',user.id,id);return {id,key}})}
 revokeLicense(user,id){this.admin(user);return this.tx(()=>{const l=this.get('SELECT * FROM licenses WHERE id=?',id);check(l,404,'License not found.');if(l.revoked)return {ok:true};this.run('UPDATE licenses SET revoked=? WHERE id=?',now(),id);this.run('DELETE FROM auth_sessions WHERE user_id IN (SELECT id FROM users WHERE license_id=?)',id);
  for(const r of this.all("SELECT DISTINCT r.id FROM rooms r LEFT JOIN participants p ON p.room_id=r.id AND p.state='approved' WHERE r.status!='closed' AND (r.host_id IN (SELECT id FROM users WHERE license_id=?) OR p.user_id IN (SELECT id FROM users WHERE license_id=?))",id,id))this.closeRoom(r.id,user.id,'room_closed_license');
  this.audit('license_revoked',user.id,id);return {ok:true}})}
 register(input){
  const name=requireText(input.name,'Name',2,60),addr=email(input.email),pw=passwordHash(requirePassword(input.password)),key=requireText(input.license,'Enrollment license',12,128);
  return this.tx(()=>{check(this.initialized(),409,'Owner must initialize workspace first.');const l=this.get('SELECT * FROM licenses WHERE key_hash=?',digest(key));
   check(l&&!l.revoked&&l.expires>now()&&l.used<l.capacity,403,'Invalid, expired or exhausted enrollment license.');
   check(!this.get('SELECT id FROM users WHERE email=?',addr),409,'An account with that email already exists.');
   const id=randomUUID();this.run("INSERT INTO users VALUES(?,?,?,?, 'member',?,?)",id,name,addr,pw,l.id,now());
   this.run('UPDATE licenses SET used=used+1 WHERE id=?',l.id);this.audit('member_enrolled',id,l.id);return this.loginUser(this.get('SELECT * FROM users WHERE id=?',id))})
 }
 createRoom(user,input){
  const title=requireText(input.title,'Session name',2,80);return this.tx(()=>{check(this.get("SELECT COUNT(*) count FROM rooms WHERE host_id=? AND status!='closed'",user.id).count<5,409,'End an existing session first.');const id=randomUUID(),invite=secret(12),time=now();
   this.run("INSERT INTO rooms VALUES(?,?,?,'waiting',?,?,?,?,NULL)",id,title,user.id,digest(invite),time+10*MINUTE,time,time+8*HOUR);this.audit('room_opened',user.id,id);return {room:this.room(user,id),invite,inviteExpires:time+10*MINUTE}})
 }
 rotateInvite(user,id){return this.tx(()=>{const r=this.get('SELECT * FROM rooms WHERE id=?',id);check(r&&r.host_id===user.id,404,'Session not found.');check(r.status==='waiting',409,'Invitation is no longer available.');const invite=secret(12),exp=now()+10*MINUTE;this.run('UPDATE rooms SET invite_hash=?,invite_expires=? WHERE id=?',digest(invite),exp,id);this.run("UPDATE participants SET state='rejected' WHERE room_id=? AND state='pending'",id);this.audit('invite_rotated',user.id,id);return {invite,inviteExpires:exp}})}
 join(user,input){
  const code=requireText(input.invite,'Invitation',8,128);
  return this.tx(()=>{const r=this.get("SELECT * FROM rooms WHERE invite_hash=? AND invite_expires>? AND status='waiting' AND expires>?",digest(code),now(),now());
   check(r,404,'Invitation is invalid or expired.');check(r.host_id!==user.id,409,'You already host this session.');
   const p=this.get('SELECT * FROM participants WHERE room_id=? AND user_id=?',r.id,user.id);
   if(p?.state==='pending')return {room:this.room(user,r.id)};
   check(this.get("SELECT COUNT(*) count FROM participants WHERE room_id=? AND state='pending'",r.id).count<8,409,'Session has too many pending requests.');
   this.run("INSERT INTO participants VALUES(?,?,'pending',?) ON CONFLICT(room_id,user_id) DO UPDATE SET state='pending',created=excluded.created",r.id,user.id,now());
   this.audit('join_requested',user.id,r.id);return {room:this.room(user,r.id)}})
 }
 decision(user,id,input){
  const guest=requireText(input.userId,'Participant',1,100),action=input.action;
  check(action==='approve'||action==='reject',400,'Invalid decision.');
  return this.tx(()=>{const r=this.get('SELECT * FROM rooms WHERE id=?',id);check(r&&r.host_id===user.id,404,'Session not found.');check(r.status==='waiting'&&r.expires>now(),409,'Session no longer accepts requests.');
   const p=this.get("SELECT p.*,u.license_id,u.role FROM participants p JOIN users u ON u.id=p.user_id WHERE p.room_id=? AND p.user_id=? AND p.state='pending'",id,guest);check(p,404,'Request no longer pending.');check(this.userEnabled(p),409,'Participant enrollment is inactive.');
   this.run('UPDATE participants SET state=? WHERE room_id=? AND user_id=?',action==='approve'?'approved':'rejected',id,guest);
   if(action==='approve'){this.run("UPDATE rooms SET status='active',invite_hash=NULL,invite_expires=NULL WHERE id=?",id);this.run("UPDATE participants SET state='rejected' WHERE room_id=? AND state='pending'",id)}
   this.audit(action==='approve'?'join_approved':'join_rejected',user.id,id);return {room:this.room(user,id)}})
 }
 room(user,id){
  const r=this.get('SELECT r.*,u.name host_name FROM rooms r JOIN users u ON r.host_id=u.id WHERE r.id=?',id);
  check(r,404,'Session not found.');const host=r.host_id===user.id,p=host?null:this.get('SELECT * FROM participants WHERE room_id=? AND user_id=?',id,user.id);
  check(host||p,404,'Session not found.');
  const access=host?'host':p.state;
  const allowed=r.status==='active'&&(host||access==='approved');
  const participants=(host||allowed)?this.all("SELECT p.user_id id,u.name,p.state FROM participants p JOIN users u ON u.id=p.user_id WHERE p.room_id=? AND p.state IN ('pending','approved') ORDER BY p.created",id):[];
  const messages=allowed?this.all('SELECT m.id,m.user_id senderId,u.name sender,m.body,m.created,m.nonce FROM messages m JOIN users u ON u.id=m.user_id WHERE m.room_id=? ORDER BY m.id',id):[];
  return {id,title:r.title,hostId:r.host_id,hostName:r.host_name,status:r.status,access,created:r.created,expires:r.expires,inviteExpires:host?r.invite_expires:null,participants,messages}
 }
 rooms(user){
  const rs=this.all("SELECT DISTINCT r.id,r.created FROM rooms r LEFT JOIN participants p ON p.room_id=r.id WHERE (r.host_id=? OR p.user_id=?) AND r.created>? ORDER BY r.created DESC LIMIT 30",user.id,user.id,now()-7*24*HOUR);
  return rs.map(({id})=>{const {messages,participants,...rest}=this.room(user,id);return {...rest,participantCount:participants.filter(p=>p.state==='approved').length}})
 }
 send(user,id,input){
  const body=requireText(input.body,'Message',1,2000),nonce=requireText(input.nonce,'Message identifier',1,100);
  return this.tx(()=>{const r=this.room(user,id);check(r.status==='active'&&(r.access==='approved'||r.access==='host'),403,'Join must be approved before messaging.');
   const orig=this.get('SELECT id,created,body FROM messages WHERE room_id=? AND user_id=? AND nonce=?',id,user.id,nonce);
   if(orig){check(orig.body===body,409,'Message identifier already used.');return {id:orig.id,created:orig.created}}
   check(this.get('SELECT COUNT(*) count FROM messages WHERE room_id=?',id).count<200,409,'Session message limit reached. End the session to start another.');
   const created=now(),result=this.run('INSERT INTO messages(room_id,user_id,body,created,nonce) VALUES(?,?,?,?,?)',id,user.id,body,created,nonce);return {id:Number(result.lastInsertRowid),created}})
 }
 closeRoom(id,actor,action='room_ended'){
  this.run('DELETE FROM messages WHERE room_id=?',id);this.run("UPDATE rooms SET status='closed',closed=?,invite_hash=NULL,invite_expires=NULL WHERE id=? AND status!='closed'",now(),id);this.audit(action,actor,id)
 }
 end(user,id){return this.tx(()=>{const r=this.room(user,id);if(r.status==='closed')return {ok:true};
   if(r.access==='pending'||r.access==='rejected'){this.run("UPDATE participants SET state='rejected' WHERE room_id=? AND user_id=?",id,user.id);this.audit('join_cancelled',user.id,id);return {ok:true}}
   check(r.access==='host'||r.access==='approved',403,'Cannot end this session.');this.closeRoom(id,user.id);return {ok:true}})}
 maintenance(){
  this.tx(()=>{this.run('DELETE FROM auth_sessions WHERE expires<=?',now());
   for(const r of this.all("SELECT DISTINCT r.id FROM rooms r JOIN users h ON h.id=r.host_id LEFT JOIN licenses hl ON hl.id=h.license_id LEFT JOIN participants p ON p.room_id=r.id AND p.state='approved' LEFT JOIN users g ON g.id=p.user_id LEFT JOIN licenses gl ON gl.id=g.license_id WHERE r.status!='closed' AND (r.expires<=? OR (h.role='member' AND (hl.revoked IS NOT NULL OR hl.expires<=?)) OR (g.role='member' AND (gl.revoked IS NOT NULL OR gl.expires<=?)))",now(),now(),now())) this.closeRoom(r.id,null,'room_expired');
   this.run('DELETE FROM audit WHERE created<?',now()-30*24*HOUR);
  })
 }
 auditLog(user){this.admin(user);return this.all('SELECT a.id,a.action,u.name actor,a.subject,a.created FROM audit a LEFT JOIN users u ON a.actor=u.id ORDER BY a.id DESC LIMIT 150')}
 stats(user){this.admin(user);return {members:this.get("SELECT COUNT(*) count FROM users WHERE role='member'").count,activeRooms:this.get("SELECT COUNT(*) count FROM rooms WHERE status='active'").count,licenses:this.get('SELECT COUNT(*) count FROM licenses WHERE revoked IS NULL AND expires>?',now()).count}}
 close(){this.db.close()}
}
