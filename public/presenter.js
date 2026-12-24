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
        <button class="danger" data-op="stop" hidden>Stop prompts</button></div>
      <div class="cue-status" role="status"></div>
      <div class="cue-row" data-view="incoming" hidden>
        <button class="primary" data-op="accept">Allow prompts</button>
        <button class="secondary" data-op="decline">Decline prompts</button></div>
      <div data-view="controller" hidden>
        <textarea rows="3" maxlength="500" aria-label="Prompt draft" placeholder="Type or use your keyboard microphone"></textarea>
        <div class="cue-row"><button class="primary" data-op="send">Send prompt</button>
        <button class="secondary" data-op="clear">Clear display</button></div></div>
      <div data-view="display" hidden>
        <div class="cue-output" aria-live="polite" dir="auto" tabindex="0"></div>
        <div class="cue-row"><label>Size <select class="cue-size"><option>24</option><option selected>36</option><option>48</option><option>64</option></select></label>
        <label>Align <select class="cue-align"><option>Left</option><option selected>Center</option><option>Right</option></select></label>
        <label>Theme <select class="cue-theme"><option>Dark</option><option>Light</option></select></label></div></div>`;
    const find=q=>root.querySelector(q), draft=find('textarea'), output=find('.cue-output');
    let last={role:'idle'}, closed=false, timer, sequence=0, pending=false, watchdog;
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
      find('[data-op=request]').hidden=role!=='idle';
      find('[data-op=stop]').hidden=!['display','controller','waiting'].includes(role);
      if(role!=='controller') draft.value='';
      const content=role==='display'?(s.body || 'Waiting for a prompt…'):'';
      if(output.textContent!==content){output.textContent=content;output.scrollTop=0}
      last=s;
    }
    async function act(op) {
      if(closed || (pending && op!=='stop'))return;
      const body=op==='send'?draft.value:'';
      if(op==='send' && !body.trim())return notify('Enter a prompt first.');
      const n=++sequence, request=last.request;
      clearTimeout(timer);
      pending=op!=='poll';
      if(op==='stop')paint({role:'idle'});
      try {
        const ack=last.role==='display' && !document.hidden && output.isConnected?last.revision:undefined;
        const s=await api(path,'POST',{tab,op:op==='clear'?'send':op,body,request,ack});
        if(closed || n!==sequence)return;
        clearTimeout(watchdog);
        watchdog=setTimeout(()=>{if(!closed){sequence++;pending=false;paint({role:'idle'});act('poll')}},15000);
        if(op==='send' && draft.value===body)draft.value='';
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
          timer=setTimeout(()=>act('poll'),last.request?1000:2000);
        }
      }
    }
    root.onclick=e=>{if(e.target.dataset.op)act(e.target.dataset.op)};
    root.onchange=()=>{
      output.style.fontSize=find('.cue-size').value+'px';
      output.style.textAlign=find('.cue-align').value.toLowerCase();
      output.classList.toggle('light',find('.cue-theme').value==='Light');
    };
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
