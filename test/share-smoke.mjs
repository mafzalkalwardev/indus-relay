// Optional local drill: Node 24, Playwright and Chromium. No real display data.
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({ args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'], executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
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
    p.on('pageerror', e => {console.error(e.message); errors.push(e.message);});
    p.on('response',r=>{if(r.status()>=400 && r.url().includes('/share')) console.log('signaling status',r.status());});
    await p.addInitScript(() => {
      const acquire = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async options => {
        const stream = await acquire(options);
        window.devices = stream.getTracks();
        return stream;
      };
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
  if (process.env.RELAY_TURN_ONLY === 'true') console.log('Running forced TURN media drill');
  const [a,b] = await Promise.all([open(host,1280),open(guest,360)]);
  const click = (p,name) => p.getByRole('button',{name,exact:true}).click();
  const ready = p => p.getByRole('button',{name:'Share screen',exact:true}).waitFor();
  const accept = async () => {
    await click(a,'Share screen');
    await click(b,'Accept screen');
    await click(a,'Choose screen');
  };
  await ready(a);
  await click(b,'Request to send prompts');
  await click(a,'Allow prompts');
  await b.getByLabel('Prompt draft').fill('Welcome <first> & second');
  await click(b,'Send prompt');
  await a.getByText('Welcome <first> & second',{exact:true}).waitFor();
  await b.getByText(/Rendered by receiver/).waitFor();
  await a.locator('.cue-size').selectOption('48');
  assert.equal(await a.locator('.cue-output').evaluate(el=>getComputedStyle(el).fontSize),'48px');
  await b.locator('.live').check();
  await b.getByLabel('Prompt draft').fill('Updated while typing');
  await a.getByText('Updated while typing',{exact:true}).waitFor();
  await click(b,'Move right');
  await a.locator('.follow').check();
  await a.waitForFunction(()=>document.querySelector('.cue-output').style.textAlign==='right');
  assert.equal(await b.evaluate(()=>document.querySelector('.cues').scrollWidth<=document.querySelector('.cues').clientWidth),true);
  await a.locator('.follow').uncheck();
  assert.equal(await a.locator('.cue-output').evaluate(el=>getComputedStyle(el).fontSize),'48px');
  console.log('PASS live edits, mobile layout and receiver formatting controls');
  await click(b,'Clear display');
  await a.getByText('Waiting for a prompt…').waitFor();
  await click(a,'Stop prompts');
  await b.getByRole('button',{name:'Request to send prompts'}).waitFor();
  console.log('PASS mobile prompts, receipt, clear and receiver stop');
  const payload = Buffer.alloc(512 * 1024 + 97, 67);
  async function sendFile() {
    const picker = a.waitForEvent('filechooser');
    await click(a,'Send file');
    await (await picker).setFiles({name:'demo.txt',mimeType:'text/plain',buffer:payload});
  }
  await sendFile();
  await click(b,'Decline');
  await ready(a);
  await sendFile();
  await click(b,'Accept file');
  const pending = b.waitForEvent('download');
  await click(b,'Save file');
  const download = await pending;
  assert.equal(download.suggestedFilename(),'demo.txt');
  const { readFile } = await import('node:fs/promises');
  assert.ok((await readFile(await download.path())).equals(payload));
  await click(b,'Done');
  await ready(a);
  console.log('PASS file rejection and byte-exact multi-chunk download');
  for (const mode of ['Voice','Video']) {
    await click(a,mode+' call');
    await click(b,'Accept call');
    const enable = mode === 'Voice' ? 'Enable microphone' : 'Enable camera and mic';
    await click(a,enable);
    await click(b,enable);
    for (const page of [a,b]) {
      await page.waitForFunction(want => {
        const v = document.querySelector('video');
        const sound = document.querySelector('audio');
        return sound.srcObject?.getAudioTracks().length === 1 && sound.currentTime > 0 &&
          (!want || (v.srcObject?.getVideoTracks().length === 1 && v.videoWidth > 0));
      },mode === 'Voice' ? 0 : 1).catch(async e => {
        for(const p of [a,b]) console.log(await p.evaluate(()=>[document.querySelector('.screen-panel')?.innerText,
          document.querySelector('#toast')?.innerText,document.querySelector('audio')?.currentTime,document.querySelector('video')?.videoWidth]));
        throw e;
      });
    }
    const expected = process.env.RELAY_TURN_ONLY === 'true' ? 'Relayed connection' : 'Direct connection';
    await b.locator('[data-lane=call] .connection-route').waitFor({state:'visible'});
    assert.equal(await b.locator('[data-lane=call] .connection-route').innerText(),expected);
    console.log('PASS selected ICE route: '+expected);
    if(mode === 'Video') {
      await accept();
      await b.waitForFunction(() => document.querySelector('[data-lane=screen] video')?.videoWidth === 320);
      await sendFile();
      await click(b,'Accept file');
      const another = b.waitForEvent('download');
      await click(b,'Save file');
      assert.ok((await readFile(await (await another).path())).equals(payload));
      await click(b,'Done');
      await click(a,'Stop sharing');
      await ready(b);
      for(const p of [a,b]) {
        assert.equal(await p.evaluate(()=>document.querySelector('[data-lane=call] video').videoWidth>0 &&
          window.devices.every(t=>t.readyState==='live')),true);
      }
      console.log('PASS simultaneous call, independent screen stop and verified file exchange');
    }
    await click(a,'Mute');
    await click(a,'Unmute');
    if (mode === 'Video') {
      await click(b,'Pause camera');
      await click(b,'Resume camera');
    }
    await click(a,'Hang up');
    await b.getByRole('button',{name:'Voice call',exact:true}).waitFor();
    for (const page of [a,b]) assert.equal(await page.evaluate(() => window.devices.every(t=>t.readyState === 'ended')),true);
    console.log('PASS '+mode+' call, media playback and device shutdown');
  }
  await click(a,'Share screen');
  await click(b,'Decline');
  await ready(a);
  assert.equal(await a.evaluate(() => window.track?.readyState),'ended');
  await a.evaluate(() => window.cancelNext = true);
  await accept();
  await ready(a);
  await ready(b);
  await a.evaluate(() => window.cancelNext = false);
  await accept();
  await b.waitForFunction(() => document.querySelector('[data-lane=screen] video')?.videoWidth === 320);
  assert.equal(await b.evaluate(() => document.querySelector('[data-lane=screen] video').srcObject.getAudioTracks().length),0);
  assert.equal(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
  store.send(host.user,room.id,{ nonce:randomUUID(),body:'Chat remains available' });
  await b.getByText('Chat remains available').waitFor();
  await b.waitForFunction(() => document.querySelector('[data-lane=screen] video')?.videoWidth === 320);
  await click(b,'Stop sharing');
  await a.waitForFunction(() => window.track.readyState === 'ended');
  await ready(a);
  await accept();
  await b.waitForFunction(() => document.querySelector('[data-lane=screen] video')?.videoWidth === 320);
  await click(a,'Stop sharing');
  await ready(b);
  await click(a,'Request screen');
  await click(b,'Decline');
  await ready(a);
  await click(a,'Request screen');
  await click(b,'Allow request');
  await b.getByRole('button',{name:'Choose screen',exact:true}).waitFor();
  assert.equal(await b.evaluate(()=>!!window.track),false);
  await click(b,'Choose screen');
  await a.waitForFunction(()=>document.querySelector('[data-lane=screen] video')?.videoWidth===320);
  await click(a,'Stop sharing');
  await b.waitForFunction(()=>window.track.readyState==='ended');
  console.log('PASS request other screen, decline, explicit source choice, decoded frames and viewer stop');
  await ready(b);
  await accept();
  await b.waitForFunction(() => document.querySelector('[data-lane=screen] video')?.videoWidth === 320);
  store.end(guest.user,room.id);
  await a.waitForFunction(() => window.track.readyState === 'ended');
  await b.locator('video').first().waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('PASS decline, cancel, real WebRTC with synthetic video, chat, mobile width, stop and room closure');
} finally {
  await browser.close();
  server.close();
}
