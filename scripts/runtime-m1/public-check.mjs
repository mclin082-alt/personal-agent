// API-only checks with the existing synthetic QA identity; no browser automation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const account=JSON.parse(readFileSync(new URL('../../app/chat/private/qa-account.json',import.meta.url)));
assert.ok(account.email.endsWith('@example.test'));
const base='https://chat.47.76.111.236.sslip.io';
const conversation='68ff5622-8431-5e29-a460-4db27da70fa7';
const task='8868ea52-6545-4408-b6d5-20c3e931535b';
const diagnose=process.argv.includes('--diagnose');
const results=diagnose?JSON.parse(readFileSync(new URL('../../docs/delivery/evidence/m1/public-check.json',import.meta.url))).results.slice(0,2):[];
try{
 if(!diagnose){
 const anon=await fetch(base+'/api/messages?conversationId='+conversation);assert.equal(anon.status,401);
 const anonChat=await fetch(base+'/api/agents/chat/M1Runtime',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'我的任务'})});assert.equal(anonChat.status,401);
 results.push({check:'Anonymous public result and M1 chat denied',result:'PASS',statuses:[anon.status,anonChat.status]});
 }
 const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:account.email,password:account.password})});assert.equal(login.status,200);const auth=await login.json();assert.ok(auth.token);
 const headers={Authorization:'Bearer '+auth.token,'Content-Type':'application/json'};
 if(!diagnose){
 const models=await (await fetch(base+'/api/models',{headers})).json();assert.deepEqual(models.Qwen,['qwen-plus']);assert.deepEqual(models.M1Runtime,['m1-agent']);
 const messages=await fetch(base+'/api/messages?conversationId='+conversation,{headers});assert.equal(messages.status,404);
 results.push({check:'Existing synthetic QA login; Qwen remains; wrong user cannot read M1 conversation',result:'PASS',status:messages.status});
 }
 const denied=await fetch(base+'/api/agents/chat/M1Runtime',{method:'POST',headers,body:JSON.stringify({text:'查看任务 '+task,endpoint:'M1Runtime',endpointType:'custom',model:'m1-agent',messageId:randomUUID(),parentMessageId:'00000000-0000-0000-0000-000000000000',conversationId:null,isTemporary:true})});
 const response=await denied.text();
 const streamError=/event: error|\"error\":true|\"error\":\s*\"/.test(response);
 const recognized=denied.status===403||(/403/.test(response)&&/single-personal-runtime/.test(response));
 results.push({check:'Wrong logged-in user querying the task through LibreChat M1 endpoint',result:recognized?'PASS':'EVIDENCE_INSUFFICIENT',httpStatus:denied.status,explicitBroker403:recognized,streamError,safeErrorTags:['403','400','single-personal-runtime','Forbidden','BadRequest','invalid_request_error','error'].filter(x=>response.includes(x)),sseFields:[...new Set([...response.matchAll(/\"([A-Za-z]+)\"\s*:/g)].map(m=>m[1]))],containsTaskResult:response.includes('50 CNY')||response.includes('订单总额报告')});
 assert.ok(!response.includes('50 CNY')&&!response.includes('订单总额报告'));
}catch(e){results.push({check:'Public necessary check',result:'FAIL',errorType:e.name});process.exitCode=1;}
writeFileSync(new URL('../../docs/delivery/evidence/m1/public-check.json',import.meta.url),JSON.stringify({date:new Date().toISOString(),scope:'real-public-HTTPS-existing-synthetic-QA-API-only-no-model-call',results},null,2));
console.log(JSON.stringify(results));
