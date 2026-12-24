// Each activity has independent consent, device lifetime and stop controls.
function screenPanel(api,notify) {
  const tab = crypto.randomUUID();
  let pending;
  function poll(room) {
    if (!pending || pending.room !== room) {
      const request = api('/rooms/' + room + '/share','POST',{ op:'sync',tab });
      pending = {room, request};
      request.finally(() => {
        if (pending?.request === request) pending = null;
      }).catch(()=>{});
    }
    return pending.request;
  }
  const activities = ['call','screen','file'].map(lane => activityPanel(api,notify,tab,lane,poll));
  setInterval(() => activities.forEach(item=>item.tick()),1500);
  return r => activities.forEach(item=>item.mount(r));
}

function activityPanel(api,notify,tab,lane,poll) {
  const panel = document.createElement('section');
  panel.className = 'screen-panel';
  panel.dataset.lane = lane;
  panel.setAttribute('aria-label', {call:'Calls',screen:'Screen sharing',file:'File transfer'}[lane]);
  const controls = document.createElement('div');
  const video = document.createElement('video');
  video.muted = video.autoplay = video.playsInline = true;
  video.hidden = true;
  video.disablePictureInPicture = true;
  const sound = document.createElement('audio');
  sound.autoplay = true;
  const route = document.createElement('small');
  route.className = 'connection-route';
  route.hidden = true;
  const notice = document.createElement('p');
  notice.className = 'screen-result';
  notice.setAttribute('role','status');
  notice.hidden = true;
  panel.append(controls, notice, route, video, sound);
  function feedback(message) {
    notice.textContent = message;
    notice.hidden = !message;
  }
  function attention(message) {
    notify(message);
    panel.scrollIntoView({block:'nearest'});
  }
  async function showRoute(s) {
    try {
      const stats = await s.pc.getStats();
      if (s !== current) return;
      const transport = [...stats.values()].find(item=>item.type==='transport' && item.selectedCandidatePairId);
      const pair = transport && stats.get(transport.selectedCandidatePairId);
      const local = pair && stats.get(pair.localCandidateId);
      const remote = pair && stats.get(pair.remoteCandidateId);
      if (!local || !remote) return;
      route.textContent = [local,remote].some(c=>c.candidateType==='relay') ? 'Relayed connection' : 'Direct connection';
      route.hidden = false;
    } catch { /* Connection details are optional on older browsers. */ }
  }
  let room, peer, current, revision = 0, action = 0, lastSeen = 0;
  const stopTracks = stream => stream?.getTracks().forEach(track => track.stop());
  const send = (op, data = {}) => op === 'poll' ? poll(room).then(result=>result[lane]) : api('/rooms/' + room + '/share', 'POST', { op, tab, lane, ...data });
  const preview = document.createElement('video');
  preview.playsInline = preview.autoplay = preview.muted = preview.hidden = true;
  preview.className = 'local-camera';
  panel.append(preview);
  const hash = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    n => n.toString(16).padStart(2,'0')).join('');
  let outbound;
  function chooseFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,.csv,.png,.jpg,.jpeg,.pdf,.webp,.docx,.xlsx,.pptx';
    const before = current;
    input.onchange = async () => {
      const f = input.files[0];
      if (!f || current !== before) return;
      if (!f.size || f.size > 10485760 || f.name.length > 120 || f.name.startsWith('.') ||
          !/^[a-z0-9 _().-]+\.(txt|csv|pdf|png|jpe?g|webp|docx|xlsx|pptx)$/i.test(f.name)) {
        return notify('Use a supported file up to 10 MiB with a simple English filename.');
      }
      try {
        const bytes = await f.arrayBuffer();
        const file = { name:f.name, size:f.size, hash:await hash(bytes) };
        if (current !== before || action) return notify('Please select your file again.');
        outbound = { file, bytes };
        await update('request', undefined, {kind:'file',file});
      } catch { notify('Could not read the selected file.'); }
    };
    input.click();
  }
  function transfer(s, channel, sender) {
    if (current !== s || s.channel || channel.label !== 'file') return channel.close();
    s.channel = channel;
    channel.binaryType = 'arraybuffer';
    const chunks = [];
    let total = 0;
    channel.onerror = () => fail(s);
    channel.onclose = () => { if (current === s && !s.done) fail(s); };
    if (sender) {
      channel.bufferedAmountLowThreshold = 65536;
      channel.onopen = channel.onbufferedamountlow = () => {
        if (current !== s || channel.readyState !== 'open') return;
        try {
          while (total < s.file.size && channel.bufferedAmount < 262144) {
            const end = Math.min(total + 16384, s.file.size);
            channel.send(s.bytes.slice(total,end));
            total = end;
          }
          s.progress = total;
          render(s);
        } catch { fail(s); }
      };
      channel.onmessage = e => {
        if (current !== s || e.data !== 'verified' || total !== s.file.size) return;
        s.done = true;
        render(s);
      };
    } else {
      channel.onmessage = async e => {
        if (current !== s) return;
        if (!(e.data instanceof ArrayBuffer) || !e.data.byteLength || e.data.byteLength > 16384 ||
            total + e.data.byteLength > s.file.size || chunks.length >= 640) return fail(s);
        chunks.push(e.data);
        total += e.data.byteLength;
        s.progress = total;
        render(s);
        if (total !== s.file.size) return;
        try {
          const blob = new Blob(chunks,{type:'application/octet-stream'});
          if (await hash(await blob.arrayBuffer()) !== s.file.hash) return fail(s);
          if (current !== s) return;
          s.url = URL.createObjectURL(blob);
          s.done = true;
          channel.send('verified');
          render(s);
        } catch { fail(s); }
      };
    }
  }
  function activity(s, sender, data) {
    const file = s.kind === 'file';
    const label = file ? s.file.name + ' (' + s.file.size + ' bytes)' :
      s.kind === 'voice' ? 'Voice call' : 'Video call';
    const cancel = [file ? 'Cancel transfer' : 'Hang up', () => stop(), true];
    if (!s.accepted) {
      if (sender) return paint('Waiting for ' + peer + ' · ' + label, [cancel]);
      return paint(peer + ' · ' + label + '. Direct connections can reveal network addresses.',
        [[file ? 'Accept file' : 'Accept call', () => update('accept')], ['Decline', () => update('stop'), true]]);
    }
    if (file) {
      if (!s.starting && (sender || data.sdp)) connect(s, data.sdp);
      if (s.done) {
        const save = () => {
          const a = document.createElement('a');
          a.href = s.url;
          a.download = s.file.name;
          a.click();
        };
        return paint((sender ? 'Delivered · Keep open until saved · ' : 'Verified · ') + label,
          [...(sender ? [] : [['Save file',save]]), ['Done', () => stop()]]);
      }
      return paint(label + ' · ' + Math.floor(100*(s.progress || 0)/s.file.size) + '%', [cancel]);
    }
    if (!s.starting) {
      if (!sender && !data.sdp) return paint('Waiting for ' + peer + ' to start the call', [cancel]);
      return paint(label + ' with ' + peer, [[s.kind === 'video' ? 'Enable camera and mic' : 'Enable microphone',
        () => connect(s,data.sdp)], cancel]);
    }
    const buttons = [cancel];
    for (const track of s.stream?.getTracks() || []) {
      const names = track.kind === 'video' ? ['Pause camera','Resume camera'] : ['Mute','Unmute'];
      buttons.unshift([names[track.enabled ? 0 : 1], () => {
        track.enabled = !track.enabled;
        controls.dataset.label = '';
        render(s);
      }]);
    }
    if (s.blocked) buttons.unshift(['Play audio',async () => {
      try { await sound.play(); s.blocked = false; controls.dataset.label = ''; render(s); }
      catch { notify('Allow media playback and retry.'); }
    }]);
    panel.classList.add('on-air');
    paint(label + ' · ' + (s.pc?.connectionState === 'connected' ? 'Connected to ' : 'Connecting to ') +
      peer + (s.stream ? ' · Devices enabled' : ' · Waiting for permission') + (s.blocked ? ' · Audio paused' : ''),buttons);
  }
  function reset(signal = true) {
    revision++;
    const old = current;
    current = null;
    if (old) {
      clearTimeout(old.timeout);
      route.hidden = true;
      route.textContent = '';
      stopTracks(old.stream);
      old.pc?.close();
      if (old.url) URL.revokeObjectURL(old.url);
      preview.srcObject = null;
      preview.hidden = true;
      video.muted = true;
      sound.srcObject = null;
      video.srcObject = null;
      video.hidden = true;
      if (signal && old.share && (old.role === 'sender' || old.role === 'asking' || old.accepted)) {
        send('stop', { share: old.share }).catch(() => {});
      }
    }
    controls.replaceChildren();
    panel.classList.remove('on-air');
  }
  function stop(message) {
    reset();
    if (message) { notify(message); if (lane === 'screen') feedback(message); }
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
      const previous = current;
      reset(false);
      current = { ...data };
      if (lane === 'screen' && data.share) {
        feedback('');
        if (data.role === 'asked' || (data.role === 'viewer' && !data.accepted)) {
          attention('Screen request from ' + peer + '. Review it in the session.');
        }
      }
      if (lane === 'screen' && previous?.share && data.role === 'idle') {
        feedback(previous.accepted ? 'Sharing ended or the other device disconnected.' :
          'Request declined, cancelled or expired. Keep this room open on both devices and try again.');
      }
      if (data.role === 'sender' && data.kind === 'file') {
        if (!outbound || outbound.file.hash !== data.file.hash) return stop('Select the file again.');
        current.bytes = outbound.bytes;
      }
      outbound = null;
    }
    const s = current;
    if (lane === 'screen' && data.role === 'sender' && data.accepted && !s.accepted)
      attention('Accepted. Select Choose screen to start sharing.');
    s.accepted = data.accepted;
    if (s.role === 'busy') return paint('Sharing in another tab', []);
    if (s.role === 'idle') {
      if (!window.RTCPeerConnection) return paint('Screen sharing unavailable in this browser', []);
      const actions = lane === 'file' ? [['Send file', chooseFile]] : [];
      if (lane === 'call' && navigator.mediaDevices?.getUserMedia) {
        actions.push(['Voice call', () => update('request',undefined,{kind:'voice'})],
          ['Video call', () => update('request',undefined,{kind:'video'})]);
      }
      if (lane === 'screen' && navigator.mediaDevices?.getDisplayMedia) actions.push(['Share screen', () => update('request')]);
      if (lane === 'screen') actions.push(['Request screen', () => update('ask')]);
      return paint({call:'Calls · Your peer may see your network address',screen:navigator.mediaDevices?.getDisplayMedia ? 'Share your own window or ask to see the other screen' : 'Ask to see the other screen',file:'File transfer · Up to 10 MiB'}[lane],actions);
    }
    const sender = s.role === 'sender';
    if (sender && data.sdp && s.pc && !s.answered) {
      s.answered = true;
      s.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp }).catch(() => fail(s));
    }
    if (s.kind !== 'screen') return activity(s,sender,data);
    if (s.role === 'asking') return paint(data.seen ?
      peer + ' received your request. Waiting for approval.' :
      'Waiting for ' + peer + ' to open this room. Requests expire after one minute.',
      [['Cancel request', () => stop(), true]]);
    if (s.role === 'asked') {
      const buttons = [['Decline', () => update('stop'), true]];
      if (navigator.mediaDevices?.getDisplayMedia) buttons.unshift(['Allow request', () => update('allow')]);
      return paint(peer + ' wants to see your screen. ' + (buttons.length === 2 ?
        'Allow, then choose a window. Your network address may be visible.' :
        'To present, open this room in desktop Chrome or Edge.'),buttons);
    }
    if (!s.accepted && !sender) {
      return paint(peer + ' wants to share their screen. A direct connection can reveal network addresses.',
        [['Accept screen', () => update('accept')], ['Decline', () => update('stop'), true]]);
    }
    const cancel = ['Stop sharing', () => stop(), true];
    if (!s.accepted) return paint(data.seen ? peer + ' received your offer. Waiting for acceptance.' : 'Waiting for ' + peer + ' to open this room. Keep both windows visible.', [cancel]);
    if (sender && !s.starting) {
      return paint('Choose a window to show ' + peer + '. Nothing is shared until you select it.',
        [['Choose screen', () => connect(s)], cancel]);
    }
    if (!sender && !data.sdp && !s.starting) return paint('Waiting for ' + peer + ' to choose a window.',[cancel]);
    if (!sender && data.sdp && !s.starting) connect(s, data.sdp);
    const live = s.pc?.connectionState === 'connected';
    const label = sender ? (live ? 'Sharing your screen with ' : 'Preparing to share with ') + peer :
      (live ? 'Viewing the screen of ' + peer : 'Waiting for video from ' + peer);
    panel.classList.add('on-air');
    paint(label, [cancel]);
  }
  function fail(s) {
    if (current === s) stop(s.kind === 'screen' ?
      'Video could not connect. Try the same Wi-Fi on both PCs. Separate networks may require a TURN relay.' :
      'Direct connection failed. Check your network and try again.');
  }
  async function connect(s, offer) {
    if (current !== s || s.starting) return;
    s.starting = true;
    const sender = s.role === 'sender';
    try {
      const call = s.kind === 'voice' || s.kind === 'video';
      if (call) {
        render(s);
        const stream = await navigator.mediaDevices.getUserMedia({audio:true,video:s.kind === 'video'});
        if (current !== s) return stopTracks(stream);
        s.stream = stream;
        for (const t of stream.getTracks()) t.onended = () => { if (current === s) stop(); };
        if (s.kind === 'video') {
          preview.srcObject = stream;
          preview.hidden = false;
        }
        render(s);
      } else if (sender && s.kind === 'screen') {
        paint('Choose a source in the browser', [['Stop sharing', () => stop(), true]]);
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        if (current !== s) return stopTracks(stream);
        s.stream = stream;
        const track = stream.getVideoTracks()[0];
        track.onended = () => { if (current === s) stop(); };
        video.srcObject = stream;
        video.hidden = false;
      }
      const config = await send('setup',{ share:s.share });
      if (s !== current) return;
      const pc = s.pc = new RTCPeerConnection(config);
      s.timeout = setTimeout(() => fail(s), 25000);
      pc.onconnectionstatechange = () => {
        if (s !== current) return;
        if (pc.connectionState === 'connected') { clearTimeout(s.timeout); showRoute(s); }
        if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) fail(s);
      };
      if (s.kind === 'file') {
        if (sender) transfer(s,pc.createDataChannel('file'),true);
        else pc.ondatachannel = e => transfer(s,e.channel,false);
        if (!sender) await pc.setRemoteDescription({type:'offer',sdp:offer});
      } else if (call) {
        video.muted = true;
        video.hidden = s.kind !== 'video';
        pc.ontrack = e => {
          if (current !== s) return;
          const output = e.track.kind === 'audio' ? sound : video;
          output.srcObject = new MediaStream([e.track]);
          e.track.onended = () => { if (s === current) stop(); };
          output.play().catch(() => { if (s === current) { s.blocked = true; render(s); } });
        };
        for (const track of s.stream.getTracks()) pc.addTrack(track,s.stream);
        if (!sender) await pc.setRemoteDescription({type:'offer',sdp:offer});
      } else if (sender) {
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
      if (error.name === 'NotAllowedError' || error.name === 'AbortError') stop(s.kind === 'screen' ? 'Window selection cancelled or denied. Check screen recording permission and retry.' : 'Device permission declined.');
      else fail(s);
    }
  }
  async function update(op = 'poll', sdp, extra = {}) {
    if (!room || (op === 'poll' && action)) return;
    if (op === 'request' || op === 'ask') feedback('');
    const version = ++revision;
    const id = room;
    action = version;
    try {
      const next = await send(op, { share: current?.share, sdp, ...extra });
      if (version !== revision || id !== room) return;
      lastSeen = Date.now();
      render(next);
    } catch (error) {
      if (version === revision) { outbound = null; stop(error.message); }
    } finally {
      if (action === version) action = 0;
    }
  }
  function mount(r) {
    const slot = document.querySelector('#share-slot');
    if (!slot || room !== r?.id) {
      reset();
      feedback('');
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
  function tick() {
    if (!room) return;
    if (current?.share && Date.now() - lastSeen >= 10000) {
      stop('Activity stopped. Connection lost.');
      action = 0;
      lastSeen = Date.now();
    }
    if (!document.hidden || current?.accepted || current?.role === 'sender' || current?.role === 'asking') update();
    else lastSeen = Date.now();
  }
  window.addEventListener('pagehide', () => mount(null));
  return {mount,tick};
}
