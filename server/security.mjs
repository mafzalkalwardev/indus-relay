import {randomBytes, scryptSync, timingSafeEqual, createHash} from 'node:crypto';
export const secret = (n=24) => randomBytes(n).toString('base64url');
export const digest = v => createHash('sha256').update(String(v)).digest('hex');
export const equal = (a,b) => timingSafeEqual(Buffer.from(digest(a),'hex'),Buffer.from(digest(b),'hex'));
export function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  return salt+':'+scryptSync(password,salt,64,{N:16384,r:8,p:1,maxmem:32*1024*1024}).toString('hex');
}
export function passwordVerify(password, hash) {
  if(typeof hash!=='string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash)) return false;
  const [salt,expected] = hash.split(':');
  return timingSafeEqual(Buffer.from(expected,'hex'),scryptSync(password,salt,64,{N:16384,r:8,p:1,maxmem:32*1024*1024}));
}
export function cookieToken(header='') {
  return header.split(';').map(x=>x.trim()).find(x=>x.startsWith('relay_session='))?.slice(14) || '';
}
export function sessionCookie(token, secure=false, clear=false) {
  return 'relay_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(clear?0:43200)+(secure?'; Secure':'');
}
export function requireText(value, label, min, max) {
  if (typeof value!=='string' || value.trim().length<min || value.length>max) throw new HttpError(400,label+' must be '+min+'–'+max+' characters.');
  return value.trim();
}
export function requirePassword(v) {
  if(typeof v!=='string'||v.length<12||v.length>128) throw new HttpError(400,'Passphrase must be 12–128 characters.');
  return v;
}
export function email(v) {
  const s=requireText(v,'Email',3,120).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new HttpError(400,'Enter a valid email.');
  return s;
}
export class HttpError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
