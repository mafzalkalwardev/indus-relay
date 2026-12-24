import {randomUUID} from 'node:crypto';
import {digest,secret,email,HttpError,requireText} from './security.mjs';

function check(ok,status,message){if(!ok)throw new HttpError(status,message)}
export function devices(store,secure){
  store.db.exec(`CREATE TABLE IF NOT EXISTS receivers(
    id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES users(id), label TEXT NOT NULL,
    activation TEXT UNIQUE, credential TEXT UNIQUE, expires INTEGER NOT NULL,
    revoked INTEGER, seen INTEGER);
    CREATE INDEX IF NOT EXISTS receiver_accounts ON receivers(account);`);
  const name=user=>'relay_device_'+user.id;
  function current(user,header=''){
    const prefix=name(user)+'=';
    const value=header.split(';').map(x=>x.trim()).find(x=>x.startsWith(prefix))?.slice(prefix.length);
    if(!value)return;
    return store.get('SELECT id,label,expires FROM receivers WHERE account=? AND credential=? AND revoked IS NULL AND expires>?',user.id,digest(value),Date.now());
  }
  function requireReceiver(user,header){
    if(!store.get('SELECT 1 FROM receivers WHERE account=? LIMIT 1',user.id))return;
    const row=current(user,header);
    check(row,403,'This account requires activation. Open Devices on the receiving PC.');
    const t=Date.now();
    store.run('UPDATE receivers SET seen=? WHERE id=? AND (seen IS NULL OR seen<?)',t,row.id,t-5000);
  }
  function list(user,header){
    const active=current(user,header);
    const managed=!!store.get('SELECT 1 FROM receivers WHERE account=?',user.id);
    if(user.role!=='admin')return {active,managed};
    return {active,managed,rows:store.all(`SELECT r.id,r.label,r.expires,r.revoked,r.seen,r.credential IS NOT NULL AS registered,u.email
      FROM receivers r JOIN users u ON u.id=r.account ORDER BY r.rowid DESC`),
      rooms:store.all("SELECT r.id,r.title,r.status,u.name FROM rooms r JOIN users u ON u.id=r.host_id WHERE r.status!='closed' ORDER BY r.created DESC")};
  }
  function change(user,b){
    const now=Date.now();
    if(b.op==='activate'){
      const code=requireText(b.key,'Activation code',16,100);
      const value=secret(32);
      const row=store.get('SELECT id,expires FROM receivers WHERE account=? AND activation=? AND revoked IS NULL AND expires>?',user.id,digest(code),now);
      check(row,403,'Code expired, already used or assigned to another account.');
      store.run('UPDATE receivers SET credential=?,activation=NULL WHERE id=?',digest(value),row.id);
      store.audit('receiver_activated',user.id,row.id);
      return {cookie:name(user)+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+Math.ceil((row.expires-now)/1000)+(secure?'; Secure':'')};
    }
    store.admin(user);
    if(b.op==='issue'){
      const account=store.get('SELECT * FROM users WHERE email=?',email(b.email));
      check(account && store.userEnabled(account),400,'Enter an active workspace account.');
      const days=Number(b.days),label=requireText(b.label,'Device name',2,60);
      check(Number.isInteger(days)&&days>=1&&days<=365,400,'Choose 1 to 365 days.');
      const key='RD-'+secret(24), id=randomUUID();
      store.run('INSERT INTO receivers(id,account,label,activation,expires) VALUES(?,?,?,?,?)',id,account.id,label,digest(key),now+days*86400000);
      store.audit('receiver_assigned',user.id,id);
      return {key};
    }
    const id=requireText(b.id,'ID',36,36);
    if(b.op==='end'){
      check(store.get("SELECT 1 FROM rooms WHERE id=? AND status!='closed'",id),404,'Session already ended.');
      store.tx(()=>store.closeRoom(id,user.id,'admin_ended'));
      return {};
    }
    check(['revoke','rotate'].includes(b.op),400,'Unknown action.');
    check(store.get('SELECT 1 FROM receivers WHERE id=? AND revoked IS NULL AND expires>?',id,now),409,'Device is inactive.');
    const key=b.op==='rotate'?'RD-'+secret(24):null;
    store.run('UPDATE receivers SET credential=NULL,seen=NULL,activation=?,revoked=? WHERE id=?',key?digest(key):null,key?null:now,id);
    store.audit(key?'receiver_rotated':'receiver_revoked',user.id,id);
    return key?{key}:{};
  }
  return {list,change,requireReceiver};
}
