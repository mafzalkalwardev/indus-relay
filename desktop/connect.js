'use strict';
const form=document.querySelector('#connect-form'),error=document.querySelector('#error'),button=form.querySelector('button');
form.addEventListener('submit',async event=>{
 event.preventDefault();button.disabled=true;error.textContent='';
 try{const response=await window.relayConnection.connect(document.querySelector('#origin').value);if(!response?.ok)error.textContent=response?.error||'Connection failed.'}
 catch{error.textContent='Connection failed. Check the address and try again.'}
 finally{button.disabled=false}
});
