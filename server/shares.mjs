import { randomUUID } from 'node:crypto';
import { HttpError, digest } from './security.mjs';

function requireState(ok, status = 409) {
  if (!ok) throw new HttpError(status, 'Activity unavailable. Start a new request.');
}

function description(sdp, direction, kind) {
  requireState(typeof sdp === 'string' && sdp.length <= 14000, 400);
  const lines = sdp.split(/\r?\n/);
  const media = lines.filter(line => line.startsWith('m='));
  const directions = lines.filter(line => /^a=(sendonly|recvonly|inactive|sendrecv)$/.test(line));
  const expected = {screen:['video'], voice:['audio'], video:['audio','video'], file:['application']}[kind];
  requireState(lines[0] === 'v=0' && media.length === expected.length &&
    expected.every((name,i) => media[i].startsWith('m=' + name + ' ')), 400);
  if (kind !== 'file') {
    requireState(directions.length === media.length &&
      directions.every(d => d === 'a=' + (kind === 'screen' ? direction : 'sendrecv')), 400);
  }
  return sdp;
}

const lanes = ['call','screen','file'];
const channel = kind => ['voice','video'].includes(kind) ? 'call' : kind;
export function createShares(store, now = Date.now) {
  const active = new Map(lanes.map(name => [name,createLane(store,now)]));
  function exchange(user,token,id,data) {
    const room = store.room(user,id);
    requireState(room.status === 'active' && room.expires > now() &&
      ['host','approved'].includes(room.access),403);
    if (data.op === 'sync') {
      return Object.fromEntries(lanes.map(name => [name,active.get(name).exchange(user,token,id,
        { op:'poll', tab:data.tab },room)]));
    }
    const name = data.lane ?? 'screen';
    requireState(active.has(name),400);
    if (data.op === 'ask') requireState(name === 'screen' && (data.kind ?? 'screen') === 'screen',400);
    if (data.op === 'request' && data.lane !== undefined) {
      requireState(channel(data.kind ?? 'screen') === name,400);
    }
    return active.get(name).exchange(user,token,id,data,room);
  }
  return { exchange, sweep:() => active.forEach(item=>item.sweep()) };
}

function createLane(store,now) {
  const sessions = new Map();
  function sweep() {
    const time = now();
    for (const [id, s] of sessions) {
      if (s.senderUntil <= time || s.viewerUntil <= time || s.deadline <= time ||
          !store.get("SELECT 1 FROM rooms WHERE id=? AND status='active' AND expires>?", id, time)) {
        sessions.delete(id);
      }
    }
  }
  function exchange(user, token, id, { op, tab, share, sdp, kind = 'screen', file },room) {
    requireState(typeof tab === 'string' && /^[a-f0-9-]{36}$/.test(tab), 400);
    sweep();
    const key = digest(token + ':' + tab);
    let s = sessions.get(id);
    const time = now();
    if (op === 'request' || op === 'ask') {
      requireState(!s);
      requireState(['screen','voice','video','file'].includes(kind),400);
      if (kind === 'file') {
        requireState(file && typeof file.name === 'string' && file.name.length <= 120 &&
          /^[a-z0-9 _().-]+\.(txt|csv|pdf|png|jpe?g|webp|docx|xlsx|pptx)$/i.test(file.name) &&
          !file.name.startsWith('.') && Number.isSafeInteger(file.size) && file.size > 0 &&
          file.size <= 10485760 && typeof file.hash === 'string' && /^[a-f0-9]{64}$/.test(file.hash),400);
      }
      s = { asking: op === 'ask', kind, file:kind === 'file' ? {name:file.name,size:file.size,hash:file.hash} : undefined, id: randomUUID(), sender: user.id, senderKey: key,
        senderUntil: time + 12000, viewerUntil: Infinity, deadline: time + 60000 };
      sessions.set(id, s);
    }
    if (!s && op === 'poll') return { role: 'idle' };
    requireState(s && (op === 'poll' || op === 'request' || op === 'ask' || share === s.id));
    let sender = user.id === s.sender;
    const bound = sender ? s.senderKey : s.viewerKey;
    if (bound && bound !== key) {
      requireState(op === 'poll');
      return { role: 'busy' };
    }
    if (op === 'setup') {
      requireState(Boolean(s.viewerKey) && !s.answer);
      return {};
    }
    if (op === 'stop') {
      sessions.delete(id);
      return { role: 'idle' };
    }
    if (!sender) s.seen = true;
    // During a reverse request only the requester is bound. The other
    // participant must explicitly take the presenter role in one tab.
    if (s.asking) {
      if (op === 'allow') {
        requireState(!sender);
        s.viewerKey = s.senderKey;
        s.viewerUntil = s.senderUntil;
        s.sender = user.id;
        s.senderKey = key;
        s.asking = false;
        s.deadline = time + 90000;
        sender = true;
      } else {
        requireState(op === 'poll' || op === 'ask');
        if (sender) s.senderUntil = time + 12000;
        return { role:sender ? 'asking' : 'asked', kind:'screen', share:s.id, seen:!!s.seen };
      }
    } else if (op === 'accept') {
      requireState(!sender && !s.viewerKey);
      s.viewerKey = key;
      s.deadline = time + 90000;
    } else if (op === 'offer') {
      requireState(sender && s.viewerKey && !s.offer);
      s.offer = description(sdp, 'sendonly', s.kind);
    } else if (op === 'answer') {
      requireState(!sender && s.viewerKey && s.offer && !s.answer);
      s.answer = description(sdp, 'recvonly', s.kind);
      s.deadline = room.expires;
    } else requireState(op === 'poll' || op === 'request', 400);
    if (sender) s.senderUntil = time + 12000;
    else if (s.viewerKey) s.viewerUntil = time + 12000;
    return { role: sender ? 'sender' : 'viewer', share: s.id, kind: s.kind, file: s.file,
      seen: !!s.seen, accepted: Boolean(s.viewerKey), sdp: sender ? s.answer : s.offer };
  }
  return { exchange, sweep };
}
