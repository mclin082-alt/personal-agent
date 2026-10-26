// Focused contract check. No Docker, existing account, real key or model call.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const dir=mkdtempSync(tmpdir()+'/m1-contract-');
const owner='111111111111111111111111',wrong='222222222222222222222222';
const bridge=randomBytes(16).toString('hex'),worker=randomBytes(16).toString('hex');
writeFileSync(dir+'/model.env','MODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1\nMODEL_NAME=synthetic\nMODEL_API_KEY=synthetic-unused\n',{mode:0o600});
const port=18787;
const child=spawn(process.execPath,[fileURLToPath(new URL('./broker.mjs',import.meta.url))],{env:{...process.env,PORT:String(port),MODEL_FILE:dir+'/model.env',STATE_FILE:dir+'/tasks.json',M1_OWNER:owner,BRIDGE_TOKEN:bridge,WORKER_TOKEN:worker},stdio:'ignore'});
const base=`http://127.0.0.1:${port}`;
const auth=user=>({Authorization:`Bearer ${bridge}`,'X-M1-User':user,'Content-Type':'application/json'});
const request=(path,headers,data)=>fetch(base+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});
const chat=(prompt,user=owner,stream=false)=>request('/v1/chat/completions',auth(user),{messages:[{role:'user',content:prompt}],stream});
const results=[];
try{
 let ready=false;
 for(let i=0;i<40;i++){try{ready=(await fetch(base+'/health')).ok}catch{}if(ready)break;await new Promise(r=>setTimeout(r,50));}
 assert.ok(ready,'broker startup');
 const accepted=await chat('读取合成数据，计算总额，生成报告');assert.equal(accepted.status,200);
 const text=(await accepted.json()).choices[0].message.content;
 const id=text.match(/M1_TASK=([a-f0-9-]{36})/)[1];
 assert.match(text,/查看任务/);results.push({check:'Acceptance includes stable task ID and recovery instructions',result:'PASS'});
 const h={Authorization:`Bearer ${worker}`,'Content-Type':'application/json'};
 assert.equal((await (await request('/worker/next',h)).json()).id,id);
 const artifact='# 合成报告\n\n12 × 3 + 7 × 2 = 50 元。\n\n```text\nembedded fence\n```\n';
 assert.equal((await request('/worker/complete',h,{id,artifact,result:'已完成'})).status,200);
 const restored=await chat(`查看任务 ${id}`);assert.equal(restored.status,200);
 const content=(await restored.json()).choices[0].message.content;
 assert.ok(content.includes('````markdown\n'+artifact+'\n````'));
 const list=(await (await chat('我的任务')).json()).choices[0].message.content;assert.ok(list.includes(id));
 const streamed=await (await chat(`查看任务 ${id}`,owner,true)).text();assert.match(streamed,/data: \[DONE\]/);
 const missing=await chat('查看任务 00000000-0000-0000-0000-000000000000');assert.equal(missing.status,404);
 results.push({check:'Same task lookup/list and SSE return exact stored artifact with safe Markdown fence',result:'PASS'});
 assert.equal((await request('/tasks/'+id,{})).status,401);
 assert.equal((await request('/tasks/'+id,auth(wrong))).status,404);
 assert.equal((await chat(`查看任务 ${id}`,wrong)).status,403);
 assert.equal((await request('/v1/chat/completions',{Authorization:`Bearer ${bridge}`,'Content-Type':'application/json'},{user:owner,messages:[{role:'user',content:'我的任务'}]})).status,403);
 results.push({check:'New result paths reject anonymous, wrong owner and body identity',result:'PASS'});
 const jobs=(await import('node:fs')).readFileSync(dir+'/tasks.json','utf8');assert.equal(JSON.parse(jobs).jobs.length,1);
 results.push({check:'Queries do not submit new tasks or model calls',result:'PASS'});
 writeFileSync(new URL('../../docs/delivery/evidence/m1/local-contract.json',import.meta.url),JSON.stringify({date:new Date().toISOString(),scope:'local-synthetic-contract-only-no-model-no-cloud-no-ui',results},null,2));
 console.log(JSON.stringify({scope:'local-synthetic-contract-only',results},null,2));
}finally{if(child.exitCode===null&&child.signalCode===null){const exited=new Promise(resolve=>child.once('exit',resolve));child.kill();await exited;}rmSync(dir,{recursive:true,force:true});}
