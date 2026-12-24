'use strict';
const app=document.querySelector('#app'),modal=document.querySelector('#modal'),modalInner=document.querySelector('#modal-inner'),toastEl=document.querySelector('#toast');
const state={devices:{},user:null,initialized:null,authMode:'login',tab:'sessions',rooms:[],room:null,roomId:null,invites:new Map(),licenses:[],audit:[],stats:null,draft:'',textSize:'normal',online:true,epoch:0};
const mediaPanel=screenPanel(api,notify), prompts=presenterPanel(api,notify);
function mountShare(room){mediaPanel(room);prompts(room)}
let toastTimer,polling=false;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=t=>t?new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'—';
const time=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const initials=n=>esc((n||'?').trim().charAt(0).toUpperCase());
const brand=()=>'<div class="brand"><span class="brand-mark" aria-hidden="true"></span><div><strong>INDUS RELAY</strong><small>TEAM WORKSPACE</small></div></div>';
const button=(label,action,klass='secondary',other='')=>'<button type="button" class="'+klass+'" data-action="'+action+'" '+other+'>'+label+'</button>';
const pill=(label,klass='')=>'<span class="pill '+klass+'">'+esc(label)+'</span>';
const status=r=>r.status==='closed'?'Ended':r.access==='rejected'?'Not approved':r.access==='pending'?'Awaiting approval':r.status==='active'?'Connected':'Waiting for participant';
const statusClass=r=>r.status==='closed'||r.access==='rejected'?'closed':r.status==='active'&&r.access!=='pending'?'online':'pending';
const field=(name,label,opts={})=>'<div class="field"><label for="'+name+'">'+esc(label)+'</label><input id="'+name+'" name="'+name+'" type="'+(opts.type||'text')+'" '+(opts.auto?'autocomplete="'+opts.auto+'" ':'')+(opts.min?'min="'+opts.min+'" ':'')+(opts.max?'max="'+opts.max+'" ':'')+(opts.length?'maxlength="'+opts.length+'" ':'')+(opts.value!==undefined?'value="'+esc(opts.value)+'" ':'')+(opts.placeholder?'placeholder="'+esc(opts.placeholder)+'" ':'')+'required>'+(opts.hint?'<small>'+esc(opts.hint)+'</small>':'')+'</div>';
function notify(msg){toastEl.textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.textContent='',4800)}
async function api(path,method='GET',data={}){
 const response=await fetch('/api'+path,{method,credentials:'same-origin',headers:method==='POST'?{'Content-Type':'application/json'}:{},body:method==='POST'?JSON.stringify(data):undefined,cache:'no-store'});
 const result=await response.json().catch(()=>({error:'Unexpected server response.'}));
 if(!response.ok){const e=new Error(result.error||'Request failed.');e.status=response.status;throw e}return result;
}
function formError(form,e){const error=form.querySelector('.err');if(error)error.textContent=e.message||String(e);else notify(e.message||String(e))}
function signOutLocal(message){mountShare(null);state.epoch++;state.devices={};state.user=null;state.authMode='login';state.room=null;state.roomId=null;state.rooms=[];state.invites.clear();state.draft='';state.licenses=[];state.audit=[];state.stats=null;if(modal.open)modal.close();renderAuth();if(message)notify(message)}
function renderAuth(){
 const mode=!state.initialized?'setup':state.authMode,setup=mode==='setup',enroll=mode==='register';
 const heading=setup?'Set up your workspace':enroll?'Join your workspace':'Sign in';
 app.innerHTML='<div class="auth"><section class="auth-intro">'+brand()+'<div class="auth-copy"><div class="label">Private team communication</div><h1>Every conversation, with consent.</h1><p>Connect a workstation and an authorized teammate in a clearly visible, two-way workspace. No unattended access.</p></div><div class="auth-steps"><div><b>1</b> Create a session</div><div><b>2</b> Approve your participant</div><div><b>3</b> Exchange messages and end anytime</div></div></section><section class="auth-panel"><div class="auth-card"><div class="label">'+(setup?'First-time configuration':'Account access')+'</div><div><h2>'+heading+'</h2><p>'+(setup?'Create the owner account using the one-time setup token from the server terminal.':enroll?'Ask your workspace owner for an enrollment license.':'Use the account issued for your INDUS RELAY workspace.')+'</p></div><form id="auth-form" class="auth-form" data-form="'+mode+'">'+(setup?field('token','Setup token',{type:'password',auto:'off',length:128}):'')+((setup||enroll)?field('name','Display name',{auto:'name',length:60,placeholder:'Your name'}):'')+field('email','Email address',{type:'email',auto:'email',length:120,placeholder:'you@example.com'})+field('password','Passphrase',{type:'password',auto:setup||enroll?'new-password':'current-password',length:128,hint:setup||enroll?'At least 12 characters. Use a unique passphrase.':undefined})+(enroll?field('license','Enrollment license',{auto:'off',length:128,placeholder:'RL-…'}):'')+'<div class="err" role="alert"></div><button class="primary full" type="submit">'+(setup?'Create owner account':enroll?'Enroll and sign in':'Sign in')+'</button></form>'+(!setup?'<div class="auth-switch">'+(enroll?'Already enrolled? '+button('Sign in','auth-login','text-button'):'Have an enrollment license? '+button('Enroll','auth-register','text-button'))+'</div>':'')+'<small>INDUS RELAY · Self-hosted workspace</small></div></section></div>';
}
function renderDevices(){
 const d=state.devices;
 const action=(name,key,id)=>button(name,key,'outline','data-id="'+esc(id)+'"');
 const rows=(d.rows||[]).map(r=>{
   const inactive=r.revoked||r.expires<=Date.now();
   const status=r.revoked?'Revoked':inactive?'Expired':!r.registered?'Awaiting activation':r.seen>Date.now()-15000?'Receiving recently':'Registered';
   return '<div class="license-row"><div><h3>'+esc(r.label)+'</h3><small>'+esc(r.email)+' · expires '+esc(fmt(r.expires))+'</small></div>'+pill(status,inactive?'closed':'online')+
     (inactive?'':'<div class="row">'+action('Rotate code','device-rotate',r.id)+action('Revoke device','device-revoke',r.id)+'</div>')+'</div>';
 }).join('');
 const rooms=(d.rooms||[]).map(r=>'<div class="license-row"><div><h3>'+esc(r.title)+'</h3><small>'+esc(r.name)+' · '+esc(r.status)+'</small></div>'+action('End session','device-end',r.id)+'</div>').join('');
 const admin=state.user.role==='admin';
 return '<div class="heading"><div><h1>Receiver devices</h1><p>'+esc(d.active?'Activated here · '+d.active.label:d.managed?'Enter your assigned code to receive prompts here.':'Standard access · no device code required.')+'</p></div><div class="actions">'+button('Activate here','device-activate','primary')+button('Refresh','refresh-audit','outline')+'</div></div>'+
 (admin?'<section class="panel"><div class="panel-head"><h2>Managed receivers</h2>'+button('Assign device','device-issue','primary')+'</div>'+(rows||'<p class="device-note">Assign a code only if you want to restrict an account to registered receivers.</p>')+'</section><section class="panel"><div class="panel-head"><h2>Open sessions</h2></div>'+(rooms||'<p class="device-note">No open sessions</p>')+'</section>':'')+
 '<p class="device-note">Activation belongs to this account and browser profile. It does not grant access to rooms. Refresh to check current status.</p>';
}
function renderNav(){
 const tabs=[['sessions','◫','Sessions'],['devices','▣','Devices'],...(state.user.role==='admin'?[['licenses','⌑','Licenses'],['audit','≡','Activity']]:[])];
 return '<aside class="rail">'+brand()+'<nav class="rail-nav" aria-label="Workspace navigation"><div class="label">Workspace</div>'+tabs.map(([id,icon,n])=>button('<span class="nav-icon" aria-hidden="true">'+icon+'</span>'+n,'nav-'+id,state.tab===id?'selected':'','aria-current="'+(state.tab===id?'page':'false')+'"')).join('')+'</nav><div class="rail-foot"><div class="profile"><div class="avatar">'+initials(state.user.name)+'</div><div><b>'+esc(state.user.name)+'</b><small class="muted">'+(state.user.role==='admin'?'Workspace owner':'Member')+'</small></div></div>'+button('Sign out','logout','secondary')+'</div></aside>';
}
function topbar(){return '<header class="topbar"><div><span class="crumb">Workspace / </span><span class="top-title">'+({sessions:'Sessions',devices:'Devices',licenses:'Licenses',audit:'Activity'}[state.tab])+'</span></div><div class="topbar-right"><span class="label local-label">Private workspace</span>'+pill(state.online?'Server online':'Reconnecting',state.online?'online':'pending')+'</div></header>'}
function renderWorkspace(opts={}){
 if(!state.user)return;
 const cueFocus=document.querySelector('#cue-slot :focus');
 const oldComposer=document.querySelector('#message-body'),focused=oldComposer===document.activeElement,selection=focused?[oldComposer.selectionStart,oldComposer.selectionEnd]:null;
 if(oldComposer&&oldComposer.dataset.room===state.roomId&&state.room?.status==='active')state.draft=oldComposer.value;
 const oldScroll=document.querySelector('.message-area'),wasBottom=!oldScroll||oldScroll.scrollHeight-oldScroll.scrollTop-oldScroll.clientHeight<60,savedScroll=oldScroll?.scrollTop||0;
 app.innerHTML='<div class="shell">'+renderNav()+'<section class="workspace">'+topbar()+'<div id="content">'+(state.tab==='sessions'?renderSessions():state.tab==='licenses'?renderLicenses():state.tab==='devices'?renderDevices():renderAudit())+'</div></section></div>';
 mountShare(state.online && state.tab==='sessions' ? state.room : null);
 if(cueFocus?.isConnected)cueFocus.focus({preventScroll:true});
 const newComposer=document.querySelector('#message-body');if(newComposer&&focused&&oldComposer.dataset.room===newComposer.dataset.room){newComposer.focus();newComposer.setSelectionRange(...selection)}
 const area=document.querySelector('.message-area');if(area)area.scrollTop=(wasBottom||opts.bottom)?area.scrollHeight:savedScroll;
}
function renderSessions(){
 const r=state.room;
 const list=state.rooms.length?'<div class="room-list" aria-label="Your sessions">'+state.rooms.map(x=>button('<span>'+esc(x.title)+'</span><small>'+esc(status(x))+'</small>','open-room','room-chip '+(x.id===state.roomId?'active':''),'data-id="'+esc(x.id)+'"')).join('')+'</div>':'';
 const main=!r?'<section class="panel empty"><div class="empty-mark" aria-hidden="true">⇄</div><h2>Start a shared session</h2><p>Create a session and invite a teammate, or join a session with an invitation code. Messages are available only once the host approves.</p><div class="row">'+button('＋ New session','create-room','primary')+button('Join a session','join-room','outline')+'</div></section>':renderRoom(r);
 return '<div class="heading"><div><h1>Sessions</h1><p>Visible, two-way communication with authorized teammates.</p></div><div class="actions">'+button('Join session','join-room','outline')+button('＋ New session','create-room','primary')+'</div></div><div class="section-title">Your sessions</div>'+list+'<div class="layout"><div>'+main+'</div><aside class="context">'+(r?renderDetails(r):'<section class="panel panel-pad stack"><h3>How sessions work</h3><div class="rule-note">Share an invitation only with an intended teammate. Approve their request before either of you can send messages.</div><div class="rule-note">Either connected participant can end the session. Messages are then removed from the workspace.</div></section>')+'</aside></div>';
}
function renderRoom(r){
 const active=r.status==='active'&&(r.access==='host'||r.access==='approved'),closed=r.status==='closed'||r.access==='rejected';
 const header='<div class="panel-head"><div class="wrap"><h2>'+esc(r.title)+'</h2><small>Hosted by '+esc(r.hostName)+'</small></div>'+pill(status(r),statusClass(r))+'</div>';
 const banner='<div class="status-banner '+(closed?'closed':active?'':'pending')+'"><b>'+(active?'Live shared session':closed?'Session unavailable':'Waiting for approval')+'</b><span>'+(active?'Messages are visible to both participants.':closed?'No message access.':r.access==='host'?'Approve a named teammate to begin.':'The host must approve your request.')+'</span></div>';
 if(!active){
 const message=closed?(r.access==='rejected'?'Your join request was not approved.':'This session has ended. Its message content has been removed.'):(r.access==='host'?'Share the invitation code with an intended teammate. Their request will appear in the session details.':'Stay on this page to see when your request is approved.');
 return '<section class="panel">'+header+banner+'<div class="empty"><div class="empty-mark" aria-hidden="true">'+(closed?'✓':'···')+'</div><h2>'+esc(status(r))+'</h2><p>'+esc(message)+'</p>'+(!closed?button(r.access==='host'?'End session':'Cancel request','end-room','danger'):'')+'</div></section>';
 }
 const msg=r.messages.map(m=>'<article class="message '+(m.senderId===state.user.id?'mine':'')+'"><span class="avatar">'+initials(m.sender)+'</span><div class="message-inner"><div class="meta"><b>'+esc(m.senderId===state.user.id?'You':m.sender)+'</b><span>'+esc(time(m.created))+'</span></div><div class="bubble">'+esc(m.body)+'</div></div></article>').join('');
 return '<section class="panel">'+header+banner+'<div id="cue-slot"></div><div id="share-slot"></div><div class="message-area '+state.textSize+'" role="log" aria-label="Shared messages"><div class="message-thread">'+(msg||'<div class="message-empty">Your approved session is ready. Send a message to begin.</div>')+'</div></div><form class="composer" data-form="message"><label for="message-body" class="sr-only">Message</label><textarea id="message-body" data-room="'+esc(r.id)+'" name="body" maxlength="2000" placeholder="Write a message to your teammate…" required>'+esc(state.draft)+'</textarea><div class="err" role="alert"></div><div class="between"><small>Visible to both participants</small><button type="submit" class="primary">Send message →</button></div></form></section>';
}
function renderDetails(r){
 const host=r.access==='host',waiting=r.status==='waiting',active=r.status==='active'&&(host||r.access==='approved');
 const identities='<div class="identity-row"><div class="avatar">'+initials(r.hostName)+'</div><div><b>'+esc(r.hostName)+'</b><small>Host'+(host?' · You':'')+'</small></div></div>'+r.participants.filter(p=>p.state==='approved').map(p=>'<div class="identity-row"><div class="avatar">'+initials(p.name)+'</div><div><b>'+esc(p.name)+'</b><small>Approved participant'+(p.id===state.user.id?' · You':'')+'</small></div></div>').join('');
 const invite=state.invites.get(r.id),valid=invite&&invite.expires>Date.now();
 const invitation=host&&waiting?'<section class="panel panel-pad stack"><h3>Invitation</h3><div class="invite-box">'+(valid?'<div class="label">Share with your teammate</div><div class="mono" id="invite-code">'+esc(invite.code)+'</div><p>Expires '+esc(fmt(invite.expires))+'</p>'+button('Copy invitation','copy-invite','primary'): '<p>Generate a new short-lived invitation code to invite a teammate.</p>')+button(valid?'Replace invitation':'Create invitation','rotate-invite','outline')+'</div><small>Only approve a participant you recognize.</small></section>':'';
 const requests=host&&waiting?r.participants.filter(p=>p.state==='pending').map(p=>'<div class="pending-request"><div class="identity-row"><div class="avatar">'+initials(p.name)+'</div><div><b>'+esc(p.name)+'</b><small>Requests to join</small></div></div><div class="row">'+button('Approve','approve','primary','data-id="'+esc(p.id)+'"')+button('Reject','reject','outline','data-id="'+esc(p.id)+'"')+'</div></div>').join(''):'';
 return '<section class="panel panel-pad stack"><div class="between"><h3>Participants</h3>'+pill(active?'Approved':'Consent required',active?'online':'pending')+'</div><div class="session-info">'+identities+'</div>'+requests+(active?'<div class="field"><label for="text-size">Message text size</label><select id="text-size"><option value="normal" '+(state.textSize==='normal'?'selected':'')+'>Standard</option><option value="large" '+(state.textSize==='large'?'selected':'')+'>Large</option><option value="xlarge" '+(state.textSize==='xlarge'?'selected':'')+'>Extra large</option></select></div>'+button('End shared session','end-room','danger full'):'')+'<div class="rule-note">Session expires '+esc(fmt(r.expires))+'. Closing the room clears message content.</div></section>'+invitation;
}
function renderLicenses(){
 const rows=state.licenses.map(l=>{const disabled=l.revoked||l.expires<=Date.now();return '<div class="license-row"><div><h3>'+esc(l.label)+'</h3><small>'+l.used+' / '+l.capacity+' enrollments · expires '+esc(fmt(l.expires))+'</small></div>'+pill(l.revoked?'Revoked':l.expires<=Date.now()?'Expired':l.used>=l.capacity?'Fully enrolled':'Available',disabled?'closed':'online')+(!disabled?'<div class="row">'+button('Rotate key','rotate-license','outline','data-id="'+esc(l.id)+'"')+button('Revoke','revoke-license','danger','data-id="'+esc(l.id)+'"')+'</div>':'')+'</div>'}).join('');
 return '<div class="heading"><div><h1>Enrollment licenses</h1><p>Issue and revoke access for authorized workspace members.</p></div><div class="actions">'+button('＋ Issue license','create-license','primary')+'</div></div><section class="panel"><div class="panel-head"><h2>Issued licenses</h2><small>'+state.licenses.length+' total</small></div>'+(rows||'<div class="empty"><div class="empty-mark" aria-hidden="true">⌑</div><h2>No licenses yet</h2><p>Issue an enrollment license to invite a new member. The secret is displayed once.</p>'+button('Issue first license','create-license','primary')+'</div>')+'</section>';
}
const actionLabels={owner_initialized:'Workspace initialized',signed_in:'Signed in',signed_out:'Signed out',license_created:'License issued',license_rotated:'License key rotated',license_revoked:'License revoked',member_enrolled:'Member enrolled',room_opened:'Session created',join_requested:'Join requested',join_approved:'Join approved',join_rejected:'Join rejected',join_cancelled:'Request cancelled',invite_rotated:'Invitation replaced',room_ended:'Session ended',room_expired:'Session expired',room_closed_license:'Session ended due to license'};
function renderAudit(){
 const stats=state.stats||{members:0,activeRooms:0,licenses:0};
 return '<div class="heading"><div><h1>Workspace activity</h1><p>Administrative events and counts. Message bodies are never shown here.</p></div><div class="actions">'+button('Refresh','refresh-audit','outline')+'</div></div><div class="stats">'+[['Enrolled members',stats.members],['Active sessions',stats.activeRooms],['Valid licenses',stats.licenses]].map(([l,v])=>'<div class="panel stat"><small>'+l+'</small><strong>'+v+'</strong></div>').join('')+'</div><section class="panel"><div class="panel-head"><h2>Audit history</h2><small>Last 30 days</small></div>'+ (state.audit.map(a=>'<div class="audit-row"><div><b>'+esc(actionLabels[a.action]||a.action)+'</b><small>'+esc(a.actor||'Workspace system')+'</small></div><small>'+esc(fmt(a.created))+'</small></div>').join('')||'<div class="panel-pad muted">No recorded events.</div>')+'</section>';
}
function showDialog(title,html){modalInner.innerHTML='<div class="modal-title"><h2 id="dialog-title">'+esc(title)+'</h2>'+button('×','close-dialog','icon-button','aria-label="Close dialog"')+'</div>'+html;if(!modal.open)modal.showModal()}
function showForm(title,formName,fields,description,submit){showDialog(title,'<form class="modal-content" data-form="'+formName+'"><p>'+esc(description)+'</p>'+fields+'<div class="err" role="alert"></div><div class="modal-actions">'+button('Cancel','close-dialog','outline')+'<button class="primary" type="submit">'+esc(submit)+'</button></div></form>')}
function showSecret(key,title='Enrollment license'){showDialog(title,'<div class="modal-content"><p>Copy this key now. The server stores only a hash, so it cannot display the key again.</p><div class="mono key-text" id="secret-key">'+esc(key)+'</div><div class="modal-actions">'+button('Copy key','copy-key','primary')+button('Done','close-dialog','outline')+'</div></div>')}
function confirmAction(title,description,action,id){showDialog(title,'<div class="modal-content"><p>'+esc(description)+'</p><div class="modal-actions">'+button('Cancel','close-dialog','outline')+button('Confirm',action,'danger','data-id="'+esc(id||'')+'"')+'</div></div>')}
async function refresh(force=false){
 if(!state.user||polling)return;polling=true;const epoch=state.epoch,tab=state.tab,roomId=state.roomId;
 try{
 if(tab==='sessions'){
 const {rooms}=await api('/rooms');const selected=roomId&&rooms.some(r=>r.id===roomId)?roomId:(rooms.find(r=>r.status!=='closed'&&r.access!=='rejected')?.id||null);
 const room=selected?(await api('/rooms/'+selected)).room:null;
 if(epoch!==state.epoch||tab!==state.tab||roomId!==state.roomId)return;
 const changed=JSON.stringify(state.rooms)!==JSON.stringify(rooms)||JSON.stringify(state.room)!==JSON.stringify(room)||!state.online;
 state.rooms=rooms;state.room=room;state.roomId=selected;state.online=true;if(changed||force)renderWorkspace();
 }else if(force||!state.online){
 if(tab==='devices'){const result=await api('/devices');if(epoch!==state.epoch||tab!==state.tab)return;state.devices=result;}
 if(tab==='licenses'){const {licenses}=await api('/licenses');if(epoch!==state.epoch||tab!==state.tab)return;state.licenses=licenses;}
 if(tab==='audit'){const data=await api('/audit');if(epoch!==state.epoch||tab!==state.tab)return;state.audit=data.audit;state.stats=data.stats;}
 state.online=true;renderWorkspace();
 }else{await api('/me')}
 }catch(e){if(epoch!==state.epoch)return;if(e.status===401){signOutLocal('Session expired or access was revoked.');return}if(state.online){state.online=false;renderWorkspace()}if(force)notify(e.message)}finally{polling=false}
}
async function refreshNow(){while(polling)await new Promise(r=>setTimeout(r,50));return refresh(true)}
function pickRoom(id){if(id!==state.roomId)mountShare(null);state.roomId=id;state.room=null;state.draft='';state.tab='sessions';return refreshNow()}
async function copyText(text){try{await navigator.clipboard.writeText(text);notify('Copied to clipboard.')}catch{notify('Select and copy the displayed code manually.')}} 
app.addEventListener('input',e=>{if(e.target.id==='message-body')state.draft=e.target.value});
app.addEventListener('change',e=>{if(e.target.id==='text-size'){state.textSize=e.target.value;const area=document.querySelector('.message-area');if(area)area.className='message-area '+state.textSize}});
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-action]');if(!btn||btn.disabled)return;const a=btn.dataset.action,id=btn.dataset.id;
 btn.disabled=true;
 try{
 if(a==='auth-login'||a==='auth-register'){state.authMode=a==='auth-login'?'login':'register';renderAuth()}
 else if(a==='device-issue')showForm('Assign receiver','device-issue','<label>Account email<input type="email" name="email" required></label><label>Device name<input name="label" required minlength="2" maxlength="60"></label><label>Valid days<input type="number" name="days" min="1" max="365" value="30" required></label>','This immediately restricts prompt reception for this account to activated profiles, including after expiry. Issue a new code for every replacement.','Assign device');
 else if(a==='device-activate')showForm('Activate receiver','device-activate','<label>One-time activation code<input name="key" required autocomplete="off"></label>','Use a code assigned to your signed-in email. This replaces the current profile credential.','Activate');
 else if(['device-revoke','device-rotate','device-end'].includes(a))confirmAction(btn.textContent,a==='device-end'?'This closes the session and clears its messages for both participants.':'This invalidates the device credential and stops its prompt access.','confirm-'+a,id);
 else if(a.startsWith('confirm-device-')){
   const r=await api('/devices','POST',{op:a.slice(15),id});
   if(r.key)showSecret(r.key,'Replacement activation code');else modal.close();
   await refreshNow();
 }
 else if(a==='close-dialog')modal.close();
 else if(a==='logout'){mountShare(null);await api('/logout','POST');signOutLocal('Signed out.')}
 else if(a.startsWith('nav-')){state.tab=a.slice(4);renderWorkspace();await refreshNow()}
 else if(a==='create-room')showForm('Create a session','create-room',field('title','Session name',{length:80,placeholder:'e.g. Monday coordination'}),'A teammate can request to join with a short-lived invitation.','Create session')
 else if(a==='join-room')showForm('Request to join','join-room',field('invite','Invitation code',{length:128,auto:'off',placeholder:'Paste invitation'}),'You will not receive messages until the host explicitly approves you.','Request to join')
 else if(a==='open-room')await pickRoom(id);
 else if(a==='copy-invite'){const current=state.invites.get(state.roomId);if(current)await copyText(current.code)}
 else if(a==='rotate-invite'){const r=await api('/rooms/'+state.roomId+'/invite','POST');state.invites.set(state.roomId,{code:r.invite,expires:r.inviteExpires});await refreshNow();notify('New invitation created.')}
 else if(a==='approve'||a==='reject'){await api('/rooms/'+state.roomId+'/decision','POST',{userId:id,action:a});state.invites.delete(state.roomId);await refreshNow();notify(a==='approve'?'Participant approved.':'Request rejected.')}
 else if(a==='end-room')confirmAction('End this session?',state.room.access==='pending'?'Cancel your pending request.':'Both participants will lose access to message content.','confirm-end',state.roomId)
 else if(a==='confirm-end'){mountShare(null);await api('/rooms/'+id+'/end','POST');state.draft='';state.invites.delete(id);modal.close();await refreshNow();notify('Session closed.')}
 else if(a==='create-license')showForm('Issue enrollment license','create-license',field('label','License label',{length:80,placeholder:'Office team'})+field('capacity','Maximum enrollments',{type:'number',min:1,max:100,value:1})+field('days','Valid for days',{type:'number',min:1,max:365,value:30}),'Licenses enable member enrollment. Revoking a license disables enrolled accounts.','Issue license')
 else if(a==='copy-key')await copyText(document.querySelector('#secret-key')?.textContent||'');
 else if(a==='rotate-license')confirmAction('Rotate enrollment key?','The previous key stops working for future enrollments. Existing enrolled members keep access.','confirm-rotate',id)
 else if(a==='confirm-rotate'){const r=await api('/licenses/'+id+'/rotate','POST');showSecret(r.key,'New enrollment key');await refreshNow()}
 else if(a==='revoke-license')confirmAction('Revoke this license?','Enrolled accounts immediately lose access and their active sessions are ended. This cannot be undone.','confirm-revoke',id)
 else if(a==='confirm-revoke'){await api('/licenses/'+id+'/revoke','POST');modal.close();await refreshNow();notify('License revoked.')}
 else if(a==='refresh-audit')await refreshNow();
 }catch(err){if(err.status===401&&state.user)signOutLocal('Your session has ended.');else notify(err.message)}finally{if(btn.isConnected)btn.disabled=false}
});
document.addEventListener('submit',async e=>{
 const form=e.target.closest('form[data-form]');if(!form)return;e.preventDefault();const type=form.dataset.form,data=Object.fromEntries(new FormData(form)),submit=form.querySelector('[type=submit]');if(submit.disabled)return;submit.disabled=true;
 try{
 if(['setup','login','register'].includes(type)){const result=await api('/'+type,'POST',data);state.user=result.user;state.initialized=true;state.epoch++;state.tab='sessions';renderWorkspace();await refreshNow()}
 else if(type==='device-issue'||type==='device-activate'){
  const r=await api('/devices','POST',{...data,op:type.slice(7)});
  if(r.key)showSecret(r.key,'One-time activation code');else{modal.close();notify('Receiver activated.')}
  await refreshNow();
 }
 else if(type==='create-room'){const r=await api('/rooms','POST',data);state.invites.set(r.room.id,{code:r.invite,expires:r.inviteExpires});modal.close();await pickRoom(r.room.id)}
 else if(type==='join-room'){const r=await api('/join','POST',data);modal.close();await pickRoom(r.room.id)}
 else if(type==='create-license'){const result=await api('/licenses','POST',{...data,capacity:Number(data.capacity),days:Number(data.days)});showSecret(result.key);await refreshNow()}
 else if(type==='message'){
 const body=data.body.trim();if(!body)throw new Error('Write a message first.');
 await api('/rooms/'+state.roomId+'/messages','POST',{body,nonce:crypto.randomUUID()});state.draft='';const msg=document.querySelector('#message-body');if(msg)msg.value='';await refreshNow();
 }
 }catch(err){if(err.status===401&&state.user)signOutLocal('Your session has ended.');else formError(form,err)}finally{if(submit.isConnected)submit.disabled=false}
});
async function start(){
 try{const s=await api('/setup');state.initialized=s.initialized;if(s.initialized){try{const {user}=await api('/me');state.user=user;state.epoch++;renderWorkspace();await refreshNow();return}catch(e){if(e.status!==401)throw e}}renderAuth()}
 catch(e){app.innerHTML='<div class="boot"><span class="brand-mark"></span><h2>Cannot reach workspace</h2><p>'+esc(e.message)+'</p><button class="primary" id="retry">Retry</button></div>';document.querySelector('#retry').addEventListener('click',start)}
}
setInterval(()=>{if(document.visibilityState==='visible'&&state.user)refresh()},1000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&state.user)refreshNow()});
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('/sw.js').catch(()=>{});
start();
