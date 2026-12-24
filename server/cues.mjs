import { randomUUID } from 'node:crypto';
import { digest, HttpError } from './security.mjs';

function check(ok, code=409) {
  if (!ok) throw new HttpError(code,'Prompt session unavailable. Check the room and try again.');
}

export function createCues(store, now=Date.now) {
  const sessions = new Map();
  function sweep() {
    for (const [id,s] of sessions) {
      if (s.until <= now() || s.sender.until <= now() || s.display?.until <= now() ||
          !store.auth(s.sender.token) || (s.display && !store.auth(s.display.token)) ||
          !store.get("SELECT 1 FROM rooms WHERE id=? AND status='active' AND expires>?", id, now())) {
        sessions.delete(id);
      }
    }
  }
  function exchange(user,token,id,{op,tab,request,body,ack}) {
    sweep();
    const room = store.room(user,id);
    check(room.status==='active' && room.expires>now() && ['host','approved'].includes(room.access),403);
    check(typeof tab==='string' && /^[a-f0-9-]{36}$/.test(tab),400);
    const key=digest(token+':'+tab);
    const participant={key,token,user:user.id,until:now()+15000};
    let s=sessions.get(id);
    if (op==='request') {
      check(!s);
      s={sender:participant,id:randomUUID(),until:now()+60000,revision:0,ack:0,body:''};
      sessions.set(id,s);
    }
    if (!s && op==='poll') return {role:'idle'};
    check(s && (op==='poll' || op==='request' || request===s.id));
    const sender=s.sender.key===key;
    if (op==='accept' || op==='decline') {
      check(!s.display && user.id!==s.sender.user);
      if (op==='decline') {
        sessions.delete(id);
        return {role:'idle'};
      }
      s.display=participant;
      s.until=room.expires;
    }
    const display=s.display?.key===key;
    if (!sender && !display) {
      check(op==='poll');
      return !s.display && user.id!==s.sender.user ? {role:'incoming',request:s.id} : {role:'busy'};
    }
    if (op==='stop') {
      sessions.delete(id);
      return {role:'idle'};
    }
    if (op==='send') {
      check(sender && s.display);
      check(typeof body==='string' && body.length<=500,400);
      s.body=body.trim();
      s.revision++;
    } else check(['request','accept','poll'].includes(op),400);
    if (display && ack===s.revision) s.ack=ack;
    (sender?s.sender:s.display).until=participant.until;
    return {request:s.id,role:display?'display':s.display?'controller':'waiting',
      revision:s.revision,ack:s.ack,...(display?{body:s.body}:{})};
  }
  return {exchange,sweep};
}
