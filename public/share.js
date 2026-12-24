// One tab, one explicit share. Keep the video element alive across chat refreshes.
function screenPanel(api, notify) {
  const tab = crypto.randomUUID();
  const panel = document.createElement('section');
  panel.className = 'screen-panel';
  panel.setAttribute('aria-label', 'Screen sharing');
  const controls = document.createElement('div');
  const video = document.createElement('video');
  video.muted = video.autoplay = video.playsInline = true;
  video.hidden = true;
  video.disablePictureInPicture = true;
  panel.append(controls, video);
  let room, peer, current, revision = 0, action = 0, lastSeen = 0;
  const stopTracks = stream => stream?.getTracks().forEach(track => track.stop());
  const send = (op, data = {}) => api('/rooms/' + room + '/share', 'POST', { op, tab, ...data });
  function reset(signal = true) {
    revision++;
    const old = current;
    current = null;
    if (old) {
      clearTimeout(old.timeout);
      stopTracks(old.stream);
      old.pc?.close();
      video.srcObject = null;
      video.hidden = true;
      if (signal && old.share && (old.role === 'sender' || old.accepted)) {
        send('stop', { share: old.share }).catch(() => {});
      }
    }
    controls.replaceChildren();
    panel.classList.remove('on-air');
  }
  function stop(message) {
    reset();
    if (message) notify(message);
    if (room) render({ role: 'idle' });
  }
  function paint(label, buttons) {
    if (controls.dataset.label === label && controls.childElementCount) return;
    controls.dataset.label = label;
    const text = document.createElement('strong');
    text.setAttribute('role', 'status');
    text.textContent = label;
    controls.replaceChildren(text);
    for (const [title, fn, danger] of buttons) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = danger ? 'danger' : 'outline';
      button.textContent = title;
      button.onclick = fn;
      controls.append(button);
    }
  }
  function render(data) {
    if (current?.share !== data.share || current?.role !== data.role) {
      reset(false);
      current = { ...data };
    }
    const s = current;
    s.accepted = data.accepted;
    if (s.role === 'busy') return paint('Sharing in another tab', []);
    if (s.role === 'idle') {
      if (!window.RTCPeerConnection) return paint('Screen sharing unavailable in this browser', []);
      return paint('Screen sharing · Video only', navigator.mediaDevices?.getDisplayMedia ?
        [['Share screen', () => update('request')]] : []);
    }
    const sender = s.role === 'sender';
    if (!s.accepted && !sender) {
      return paint(peer + ' wants to share their screen. A direct connection can reveal network addresses.',
        [['Accept screen', () => update('accept')], ['Decline', () => update('stop'), true]]);
    }
    const cancel = ['Stop sharing', () => stop(), true];
    if (!s.accepted) return paint('Waiting for ' + peer + ' to accept', [cancel]);
    if (sender && !s.starting) {
      return paint(peer + ' accepted. Choose only content intended for them. A direct connection can reveal network addresses.',
        [['Choose screen', () => connect(s)], cancel]);
    }
    if (!sender && data.sdp && !s.starting) connect(s, data.sdp);
    if (sender && data.sdp && s.pc && !s.answered) {
      s.answered = true;
      s.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp }).catch(() => fail(s));
    }
    const live = s.pc?.connectionState === 'connected';
    const label = sender ? (live ? 'Sharing your screen with ' : 'Preparing to share with ') + peer :
      (live ? 'Viewing the screen of ' + peer : 'Waiting for video from ' + peer);
    panel.classList.add('on-air');
    paint(label, [cancel]);
  }
  function fail(s) {
    if (current === s) stop('Screen connection failed. Check your network and try again.');
  }
  async function connect(s, offer) {
    if (current !== s || s.starting) return;
    s.starting = true;
    const sender = s.role === 'sender';
    try {
      if (sender) {
        paint('Choose a source in the browser', [['Stop sharing', () => stop(), true]]);
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        if (current !== s) return stopTracks(stream);
        s.stream = stream;
        const track = stream.getVideoTracks()[0];
        track.onended = () => { if (current === s) stop(); };
        video.srcObject = stream;
        video.hidden = false;
      }
      const pc = s.pc = new RTCPeerConnection({ iceServers: [] });
      s.timeout = setTimeout(() => fail(s), 25000);
      pc.onconnectionstatechange = () => {
        if (s !== current) return;
        if (pc.connectionState === 'connected') clearTimeout(s.timeout);
        if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) fail(s);
      };
      if (sender) {
        pc.addTransceiver(s.stream.getVideoTracks()[0], { direction: 'sendonly' });
      } else {
        pc.ontrack = e => {
          if (s !== current || e.track.kind !== 'video') return;
          video.srcObject = new MediaStream([e.track]);
          video.hidden = false;
          e.track.onended = () => { if (s === current) stop(); };
        };
        await pc.setRemoteDescription({ type: 'offer', sdp: offer });
      }
      if (current !== s) return;
      await pc.setLocalDescription(sender ? await pc.createOffer() : await pc.createAnswer());
      // Send one complete description, including direct ICE candidates.
      if (pc.iceGatheringState !== 'complete') await new Promise(resolve => {
        const timer = setTimeout(resolve, 4500);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); }
        };
      });
      if (current === s) await update(sender ? 'offer' : 'answer', pc.localDescription.sdp);
    } catch (error) {
      if (s !== current) return;
      if (error.name === 'NotAllowedError' || error.name === 'AbortError') stop('Screen selection cancelled.');
      else fail(s);
    }
  }
  async function update(op = 'poll', sdp) {
    if (!room || (op === 'poll' && action)) return;
    const version = ++revision;
    const id = room;
    action = version;
    try {
      const next = await send(op, { share: current?.share, sdp });
      if (version !== revision || id !== room) return;
      lastSeen = Date.now();
      render(next);
    } catch (error) {
      if (version === revision) stop(error.message);
    } finally {
      if (action === version) action = 0;
    }
  }
  function mount(r) {
    const slot = document.querySelector('#share-slot');
    if (!slot || room !== r?.id) {
      reset();
      room = null;
      action = 0;
    }
    if (!slot || !r) return;
    slot.append(panel);
    if (room) return;
    room = r.id;
    peer = r.access === 'host' ? r.participants.find(p => p.state === 'approved')?.name : r.hostName;
    lastSeen = Date.now();
    update();
  }
  setInterval(() => {
    if (!room) return;
    if (current?.share && Date.now() - lastSeen >= 10000) {
      stop('Screen sharing stopped. Connection lost.');
      action = 0;
      lastSeen = Date.now();
    }
    if (!document.hidden || current?.accepted || current?.role === 'sender') update();
    else lastSeen = Date.now();
  }, 1500);
  window.addEventListener('pagehide', () => mount(null));
  return mount;
}
