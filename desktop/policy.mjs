export function parseWorkspaceOrigin(value) {
 if(typeof value!=='string'||value.length<9||value.length>2048)throw new Error('Enter a complete HTTPS workspace address.');
 let url;
 try{url=new URL(value.trim())}catch{throw new Error('Enter a valid HTTPS workspace address.')}
 if(url.protocol!=='https:'||!url.hostname||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw new Error('Enter only the trusted HTTPS origin, without credentials, path, query or fragment.');
 return url.origin;
}
export function allowedNavigation(candidate,origin) {
 try {const u=new URL(candidate);return !!origin&&['http:','https:'].includes(u.protocol)&&u.origin===origin&&!u.username&&!u.password}
 catch{return false}
}
export const workspaceWebPreferences=Object.freeze({nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false,spellcheck:true,backgroundThrottling:true});
export function isTrustedConnectSender(event,window,expectedUrl) {
 try{return Boolean(window&&!window.isDestroyed()&&event.sender===window.webContents&&event.senderFrame===event.sender.mainFrame&&event.senderFrame.url===expectedUrl)}
 catch{return false}
}

export async function probeWorkspace(origin,request=fetch){
 const normalized=parseWorkspaceOrigin(origin);
 const response=await request(normalized+'/api/health',{redirect:'error',signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}});
 if(!response.ok)throw new Error('The workspace health check failed.');
 const result=await response.json();
 if(result?.ok!==true||result?.product!=='indus-relay')throw new Error('The server did not identify itself as an INDUS RELAY workspace.');
 return normalized;
}
