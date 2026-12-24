'use strict';
function presenterPanel(api,notify) {
  let current;
  function start(room) {
    const tab=crypto.randomUUID(), path='/rooms/'+room.id+'/cues';
    const peer=room.access==='host'?room.participants.find(p=>p.state==='approved')?.name:room.hostName;
    const root=document.createElement('section');
    root.className='cues';
    root.innerHTML=`
      <div class="cue-row"><strong>Presenter prompts</strong>
        <button class="secondary" data-op="request">Request to send prompts</button>
        <button class="secondary" data-focus hidden>Focus view</button>
        <button class="danger" data-op="stop" hidden>Stop prompts</button></div>
      <div class="cue-status" role="status"></div>
      <div class="cue-row" data-view="incoming" hidden>
        <button class="primary" data-op="accept">Allow prompts</button>
        <button class="secondary" data-op="decline">Decline prompts</button></div>
      <div data-view="controller" hidden>
        <div class="studio-head"><strong>Prompt control</strong><span>Connected</span></div>
        <div class="studio-card"><label><input type="checkbox" class="live"> Live typing · share edits immediately</label>
        <textarea rows="3" maxlength="500" aria-label="Prompt draft" placeholder="Type or use your keyboard microphone"></textarea>
        <div class="cue-row"><button class="secondary" type="button" data-mic>Dictate</button><small class="counter"></small></div>
        <small class="voice-note">Dictation may use your browser’s speech service. Review before sending.</small>
        <div class="cue-row"><button class="primary" data-op="send">Send prompt</button>
        <button class="secondary" data-op="clear">Clear display</button></div></div>
        <div class="studio-card">
          <label>Font size <output class="px">36 px</output><input type="range" class="sz" min="18" max="80" value="36"></label>
          <label>Text opacity <output class="pct">100%</output><input type="range" class="op" min="70" max="100" value="100"></label>
          <label>Text colour <output class="hex">#FFFFFF</output><input type="color" class="ink" value="#ffffff"></label>
          <div class="sample">Sample prompt</div>
        </div>
        <div class="studio-card">Text position
          <div class="pad"><button data-move="up" aria-label="Move up">↑</button><button data-move="left" aria-label="Move left">←</button><button data-move="center" aria-label="Center text">◎</button><button data-move="right" aria-label="Move right">→</button><button data-move="down" aria-label="Move down">↓</button></div>
          <small>The receiver chooses whether to follow formatting. Arrows position text inside the display.</small>
        </div></div>
      <div data-view="display" hidden>
        <label class="follow-label"><input class="follow" type="checkbox"> Follow sender formatting</label>
        <div class="cue-output" aria-live="polite" dir="auto" tabindex="0"></div>
        <div class="cue-row local-style"><label>Size <select class="cue-size"><option>24</option><option selected>36</option><option>48</option><option>64</option></select></label>
        <label>Align <select class="cue-align"><option>Left</option><option selected>Center</option><option>Right</option></select></label>
        <label>Theme <select class="cue-theme"><option>Dark</option><option>Light</option></select></label></div></div>`;
    const find=q=>root.querySelector(q), draft=find('textarea'), output=find('.cue-output');
    let last={role:'idle'}, closed=false, timer, sequence=0, pending=false, watchdog;
    let delay,queued,recognition,x=0,y=0;
    const live=find('.live'),follow=find('.follow'),mic=find('[data-mic]');
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Speech){
      mic.textContent='Dictation help';
      find('.voice-note').textContent='Use your keyboard microphone for dictation on this device.';
    }
    function settings(){
      return {size:+find('.sz').value,opacity:+find('.op').value,color:find('.ink').value,x,y};
    }
    function preview(){
      const f=settings();
      find('.px').textContent=f.size+' px';
      find('.pct').textContent=f.opacity+'%';
      find('.hex').textContent=f.color.toUpperCase();
      find('.counter').textContent=draft.value.length+' / 500';
      const sample=find('.sample');
      sample.style.color=f.color;
      sample.style.background=background(f.color);
      sample.style.fontSize=Math.min(32,f.size)+'px';
      sample.style.textAlign=['left','center','right'][x+1];
      sample.style.alignContent=['start','center','end'][y+1];
      sample.style.opacity=f.opacity/100;
    }
    function background(color){
      const [r,g,b]=color.slice(1).match(/../g).map(n=>parseInt(n,16));
      return r*.299+g*.587+b*.114>145?'#0d1932':'#ffffff';
    }
    function apply(s){
      const f=follow.checked && s.style;
      const data=f?JSON.stringify(f):'';
      if(output.dataset.format!==data)output.dataset.format=data;
      find('.local-style').hidden=!!f;
      output.style.fontSize=(f?f.size:find('.cue-size').value)+'px';
      output.style.textAlign=f?['left','center','right'][f.x+1]:find('.cue-align').value.toLowerCase();
      output.style.alignContent=f?['safe start','safe center','safe end'][f.y+1]:'';
      output.style.opacity=f?f.opacity/100:1;
      output.style.color=f?f.color:'';
      output.style.background=f?background(f.color):'';
      output.classList.toggle('light',!f && find('.cue-theme').value==='Light');
    }
    function schedule(op){
      clearTimeout(delay);
      delay=setTimeout(()=>{if(last.role==='controller')act(op)},410);
    }
    function cancelVoice(){
      const active=recognition;
      recognition=null;
      if(active)active.abort();
      mic.textContent='Dictate';
      live.disabled=false;
    }
    mic.onclick=()=>{
      if(recognition)return cancelVoice();
      if(!Speech){draft.focus();notify('Tap the microphone on your keyboard to dictate.');return}
      clearTimeout(delay);queued=null;live.checked=false;live.disabled=true;
      try{
        const r=recognition=new Speech();
        r.lang=navigator.language;
        r.onresult=e=>{
          if(recognition!==r || last.role!=='controller')return;
          draft.value=(draft.value+' '+e.results[0][0].transcript).trim().slice(0,500);
          preview();
        };
        r.onerror=()=>{if(recognition===r)notify('Dictation unavailable. Use your keyboard microphone.')};
        r.onend=()=>{if(recognition===r)cancelVoice()};
        r.start();mic.textContent='Stop dictation';
      }catch{cancelVoice();notify('Dictation unavailable. Use your keyboard microphone.')}
    };
    preview();
    function paint(s) {
      const role=s.role;
      const messages={
        idle:'To receive prompts, wait here for '+peer+' to request access.',
        busy:'Prompts are open in another window.',
        incoming:peer+' wants to show text in this window. You can stop at any time.',
        waiting:'Waiting for '+peer+' to allow prompts…',
        controller:'Sending to '+peer+' · '+(!s.revision?'Ready':s.ack===s.revision?'Rendered by receiver':'Waiting for receiver…'),
        display:'Live prompts from '+peer
      };
      const status=find('.cue-status');
      if(status.textContent!==messages[role]) status.textContent=messages[role];
      root.querySelectorAll('[data-view]').forEach(el=>el.hidden=el.dataset.view!==role);
      const focus=find('[data-focus]');
      focus.hidden=!['controller','display'].includes(role);
      if(role!==last.role){
        root.classList.toggle('focused',role==='controller');
        focus.textContent=role==='controller'?'Exit focus':'Focus view';
      }
      find('[data-op=request]').hidden=role!=='idle';
      find('[data-op=stop]').hidden=!['display','controller','waiting'].includes(role);
      if(role!=='controller' && last.role==='controller'){
        clearTimeout(delay);queued=null;cancelVoice();draft.value='';live.checked=false;
        find('.sz').value=36;find('.op').value=100;find('.ink').value='#ffffff';x=y=0;preview();
      }
      if(role!=='display')follow.checked=false;
      if(role==='display')apply(s);
      if(role!==last.role && ['controller','display'].includes(role))root.scrollIntoView({block:'start'});
      const content=role==='display'?(s.body || 'Waiting for a prompt…'):'';
      if(output.textContent!==content){output.textContent=content;output.scrollTop=0}
      last=s;
    }
    async function act(op) {
      if(closed)return;
      if(pending && op!=='stop'){if(['live','style','send','clear'].includes(op))queued=op;return}
      const body=['send','live'].includes(op)?draft.value:'';
      if(op==='send' && !body.trim())return notify('Enter a prompt first.');
      const n=++sequence, request=last.request;
      clearTimeout(timer);
      pending=op!=='poll';
      if(op==='stop')paint({role:'idle'});
      try {
        const ack=last.role==='display' && !document.hidden && output.isConnected?last.revision:undefined;
        const style=['live','send','clear','style'].includes(op)?settings():undefined;
        const s=await api(path,'POST',{tab,op:['clear','live'].includes(op)?'send':op,body,request,ack,style});
        if(closed || n!==sequence)return;
        clearTimeout(watchdog);
        watchdog=setTimeout(()=>{if(!closed){sequence++;pending=false;paint({role:'idle'});act('poll')}},15000);
        if(op==='send' && !live.checked && draft.value===body){draft.value='';preview()}
        if(op==='poll' && last.request && !s.request)notify('Prompt session ended.');
        paint(s);
      } catch(e) {
        if(!closed && n===sequence){
          if(op!=='poll'||last.request)notify(e.message);
          if(e.status!==400)paint({role:'idle'});
        }
      } finally {
        if(!closed && n===sequence){
          pending=false;
          const next=queued;queued=null;
          if(next && last.role==='controller')act(next);
          else timer=setTimeout(()=>act('poll'),last.role==='display'?500:last.request?1000:2000);
        }
      }
    }
    root.onclick=e=>{
      if(e.target.matches('[data-focus]')){
        e.target.textContent=root.classList.toggle('focused')?'Exit focus':'Focus view';
        root.scrollIntoView({block:'start'});return;
      }
      const {op,move}=e.target.dataset;
      if(op){
        if(['send','clear','stop'].includes(op)){clearTimeout(delay);cancelVoice()}
        if(op==='clear'){draft.value='';preview()}
        act(op);
      }
      if(move){
        if(move==='center')x=y=0;
        x=Math.min(1,Math.max(-1,x+(move==='right')-(move==='left')));
        y=Math.min(1,Math.max(-1,y+(move==='down')-(move==='up')));
        preview();schedule(live.checked?'live':'style');
      }
    };
    root.oninput=e=>{
      preview();
      if(e.target===draft){
        if(live.checked && !e.isComposing)schedule('live');
      }else if(e.target===live){
        clearTimeout(delay);queued=null;
        if(live.checked && draft.value)schedule('live');
      }else if(e.target.matches('.sz,.op,.ink'))schedule(live.checked?'live':'style');
    };
    root.onchange=()=>{if(last.role==='display')apply(last)};
    paint(last);
    act('poll');
    return {root,id:room.id,close(){
      closed=true;
      clearTimeout(timer);clearTimeout(watchdog);
      if(['display','controller','waiting'].includes(last.role))
        api(path,'POST',{tab,op:'stop',request:last.request}).catch(()=>{});
      paint({role:'idle'});
      root.remove();
    }};
  }
  return room=>{
    const slot=document.querySelector('#cue-slot');
    if(current && (!slot || current.id!==room?.id || room.status!=='active')){
      current.close();current=null;
    }
    if(slot && room?.status==='active'){
      current??=start(room);
      if(current.root.parentNode!==slot)slot.append(current.root);
    }
  };
}
