// Optional local drill: Node 24, Playwright and Chromium. No real display data.
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
const { store, server } = createApp();
try {
  const host = store.setup({ email:'host@example.test', password:randomUUID(), name:'Host' });
  const license = store.createLicense(host.user, { label:'test', capacity:1, days:1 });
  const guest = store.register({ email:'guest@example.test', password:randomUUID(), name:'Guest', license:license.key });
  const { room, invite } = store.createRoom(host.user, { title:'Video drill' });
  store.join(guest.user,{invite});
  store.decision(host.user,room.id,{action:'approve',userId:guest.user.id});
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const errors = [];
  async function open(session, width) {
    const context = await browser.newContext({ viewport:{ width,height:800 } });
    await context.addCookies([{ name:'relay_session', value:session.token, url }]);
    const p = await context.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => {
      navigator.mediaDevices.getDisplayMedia = async options => {
        if (options.audio !== false) throw Error('No audio permitted');
        if (window.cancelNext) throw new DOMException('Cancelled','NotAllowedError');
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 180;
        const ctx = canvas.getContext('2d');
        const stream = canvas.captureStream(12);
        const timer = setInterval(() => {
          ctx.fillStyle = 'teal';
          ctx.fillRect(0,0,320,180);
          ctx.fillStyle = 'white';
          ctx.fillText(String(Date.now()),10,50);
          if (!stream.active) clearInterval(timer);
        },80);
        window.track = stream.getVideoTracks()[0];
        return stream;
      };
    });
    await p.goto(url);
    return p;
  }
  const [a,b] = await Promise.all([open(host,1280),open(guest,360)]);
  const click = (p,name) => p.getByRole('button',{name,exact:true}).click();
  const ready = p => p.getByRole('button',{name:'Share screen',exact:true}).waitFor();
  const accept = async () => {
    await click(a,'Share screen');
    await click(b,'Accept screen');
    await click(a,'Choose screen');
  };
  await click(a,'Share screen');
  await click(b,'Decline');
  await ready(a);
  assert.equal(await a.evaluate(() => !!window.track),false);
  await a.evaluate(() => window.cancelNext = true);
  await accept();
  await ready(a);
  await ready(b);
  await a.evaluate(() => window.cancelNext = false);
  await accept();
  await b.waitForFunction(() => document.querySelector('video')?.videoWidth === 320);
  assert.equal(await b.evaluate(() => document.querySelector('video').srcObject.getAudioTracks().length),0);
  assert.equal(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
  store.send(host.user,room.id,{ nonce:randomUUID(),body:'Chat remains available' });
  await b.getByText('Chat remains available').waitFor();
  await b.waitForFunction(() => document.querySelector('video')?.videoWidth === 320);
  await click(b,'Stop sharing');
  await a.waitForFunction(() => window.track.readyState === 'ended');
  await ready(a);
  await accept();
  await b.waitForFunction(() => document.querySelector('video')?.videoWidth === 320);
  store.end(guest.user,room.id);
  await a.waitForFunction(() => window.track.readyState === 'ended');
  await b.locator('video').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('PASS decline, cancel, real WebRTC with synthetic video, chat, mobile width, stop and room closure');
} finally {
  await browser.close();
  server.close();
}
