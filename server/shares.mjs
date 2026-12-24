import { randomUUID } from 'node:crypto';
import { HttpError, digest } from './security.mjs';

function requireState(ok, status = 409) {
  if (!ok) throw new HttpError(status, 'Screen share unavailable. Request a new share.');
}

function videoOnly(sdp, direction) {
  requireState(typeof sdp === 'string' && sdp.length <= 14000, 400);
  const lines = sdp.split(/\r?\n/);
  const media = lines.filter(line => line.startsWith('m='));
  const directions = lines.filter(line => /^a=(sendonly|recvonly|inactive|sendrecv)$/.test(line));
  requireState(lines[0] === 'v=0' && media.length === 1 && media[0].startsWith('m=video ')
    && directions.length === 1 && directions[0] === 'a=' + direction, 400);
  return sdp;
}

export function createShares(store, now = Date.now) {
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
  function exchange(user, token, id, { op, tab, share, sdp }) {
    requireState(typeof tab === 'string' && /^[a-f0-9-]{36}$/.test(tab), 400);
    const room = store.room(user, id);
    requireState(room.status === 'active' && room.expires > now() &&
      ['host', 'approved'].includes(room.access), 403);
    sweep();
    const key = digest(token + ':' + tab);
    let s = sessions.get(id);
    const time = now();
    if (op === 'request') {
      requireState(!s);
      s = { id: randomUUID(), sender: user.id, senderKey: key,
        senderUntil: time + 12000, viewerUntil: Infinity, deadline: time + 60000 };
      sessions.set(id, s);
    }
    if (!s && op === 'poll') return { role: 'idle' };
    requireState(s && (op === 'poll' || op === 'request' || share === s.id));
    const sender = user.id === s.sender;
    const bound = sender ? s.senderKey : s.viewerKey;
    if (bound && bound !== key) {
      requireState(op === 'poll');
      return { role: 'busy' };
    }
    if (op === 'stop') {
      sessions.delete(id);
      return { role: 'idle' };
    }
    if (op === 'accept') {
      requireState(!sender && !s.viewerKey);
      s.viewerKey = key;
      s.deadline = time + 90000;
    } else if (op === 'offer') {
      requireState(sender && s.viewerKey && !s.offer);
      s.offer = videoOnly(sdp, 'sendonly');
    } else if (op === 'answer') {
      requireState(!sender && s.viewerKey && s.offer && !s.answer);
      s.answer = videoOnly(sdp, 'recvonly');
      s.deadline = room.expires;
    } else requireState(op === 'poll' || op === 'request', 400);
    if (sender) s.senderUntil = time + 12000;
    else if (s.viewerKey) s.viewerUntil = time + 12000;
    return { role: sender ? 'sender' : 'viewer', share: s.id,
      accepted: Boolean(s.viewerKey), sdp: sender ? s.answer : s.offer };
  }
  return { exchange, sweep };
}
