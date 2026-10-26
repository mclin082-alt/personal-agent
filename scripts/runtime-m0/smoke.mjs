import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('./',import.meta.url));
const out=fileURLToPath(new URL('../../docs/delivery/evidence/m0/',import.meta.url));mkdirSync(out,{recursive:true});
const cfg=Object.fromEntries(readFileSync(dir+'private/experiment.env','utf8').trim().split('\n').map(l=>l.split(/=(.*)/s).slice(0,2)));
const require=createRequire('/Users/lll/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/');
const {chromium}=require('playwright');
const results=[];const pass=(check,detail)=>{results.push({check,result:'PASS',...detail});console.log('PASS '+check)};
const docker=(args,input)=>{const r=spawnSync('docker',args,{input,encoding:'utf8',timeout:45000,maxBuffer:500000});if(r.status!==0)throw Error('docker-operation-failed');return r.stdout};
const compose=(args,input)=>docker(['compose','--env-file',dir+'private/experiment.env','-f',dir+'compose.yaml',...args],input);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const headers=owner=>({Authorization:`Bearer ${cfg.BRIDGE_TOKEN}`,'X-M0-User':owner,'Content-Type':'application/json'});
let browser,stage='startup';
try{
 for(let i=0;i<60;i++){try{if((await fetch('http://localhost:3085/health')).ok)break}catch{}await wait(500)}
 assert.ok((await fetch('http://localhost:3085/health')).ok);
 const user={email:`m0-${Date.now()}@example.test`,username:'m0tester'+Date.now(),name:'M0 Tester',password:randomBytes(20).toString('hex')};
 stage='synthetic invitation';
 const script=`let raw='';process.stdin.on('data',c=>raw+=c);process.stdin.on('end',async()=>{try{require('@librechat/data-schemas').createModels(require('mongoose'));await require('./config/connect')();const db=require('./api/models');const {createInvite}=require('@librechat/api');const t=await createInvite(JSON.parse(raw).email,{createToken:db.createToken,findToken:db.findToken});process.stdout.write('M0_INVITE='+t+'\\n');process.exit(0)}catch{process.exit(2)}})`;
 const invite=compose(['exec','-T','api','node','-e',script],JSON.stringify(user));
 // compose wrapper intentionally takes stdin below for secrets; no token is printed.
 const token=invite.split('\n').find(l=>l.startsWith('M0_INVITE='))?.slice(10);assert.ok(token);
 browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:1280,height:900}});
 await context.route('**/*',route=>['localhost','127.0.0.1'].includes(new URL(route.request().url()).hostname)?route.continue():route.abort());
 stage='registration';
 const registration=await context.request.post('http://localhost:3085/api/auth/register',{data:{...user,confirm_password:user.password,token}});assert.ok(registration.ok());
 const login=await context.request.post('http://localhost:3085/api/auth/login',{data:{email:user.email,password:user.password}});assert.ok(login.ok());
 const auth=await login.json();const owner=auth.user?.id??auth.user?._id;assert.match(owner,/^[a-f0-9]{24}$/);
 writeFileSync(dir+'private/qa.json',JSON.stringify(user),{mode:0o600});
 await context.clearCookies();const page=await context.newPage();
 stage='UI bridge';await page.goto('http://localhost:3085/login');
 await page.locator('input[name="email"]').fill(user.email);await page.locator('input[name="password"]').fill(user.password);await page.locator('button[type="submit"]').click();
 await page.getByTestId('text-input').waitFor();
 await page.getByTestId('text-input').fill('读取工作区的合成订单数据，用工具计算总额，然后生成一份中文 Markdown 报告，说明数据来源和计算过程。');
 await page.getByTestId('text-input').press('Enter');
 await page.getByText(/M0_TASK=/).first().waitFor({timeout:45000});
 const content=await page.locator('body').innerText();const id=content.match(/M0_TASK=([a-f0-9-]{36})/)?.[1];assert.ok(id);
 await page.screenshot({path:out+'ui-accepted.png',fullPage:true});
 await context.close();pass('LibreChat UI forwards trusted user and accepts independent background task');
 stage='real model tool loop';let task;
 for(let i=0;i<180;i++){const r=await fetch(`http://localhost:3095/tasks/${id}`,{headers:headers(owner)});assert.equal(r.status,200);task=await r.json();if(['complete','failed'].includes(task.status))break;await wait(500)}
 assert.equal(task.status,'complete');
 assert.ok(task.calls>=3&&task.calls<=6);
 for(const t of ['read_dataset','calculate_total','write_report'])assert.ok(task.events.includes(t));
 assert.match(task.artifact,/50/);
 writeFileSync(out+'report.md',task.artifact);pass('Real Qwen + LangGraph sequential tool loop continues after browser closes',{modelCalls:task.calls,tools:task.events.filter(x=>['read_dataset','calculate_total','write_report'].includes(x))});
 stage='authentication';
 assert.equal((await fetch(`http://localhost:3095/tasks/${id}`)).status,401);
 assert.equal((await fetch(`http://localhost:3095/tasks/${id}`,{headers:headers('000000000000000000000000')})).status,404);
 assert.equal((await fetch('http://localhost:3095/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${cfg.BRIDGE_TOKEN}`,'Content-Type':'application/json'},body:JSON.stringify({user:owner,messages:[{role:'user',content:'test'}]})})).status,403);
 pass('Anonymous, wrong owner and request-body identity cannot read or authorize task');
 stage='isolation';
 const isolation=docker(['exec','personal-agent-m0-runtime-1','node','-e',`(async()=>{const fs=require('fs');let noSecret=false;try{fs.readFileSync('/secrets/model.env')}catch{noSecret=true}let blocked=false;try{await fetch('https://example.com',{signal:AbortSignal.timeout(1800)})}catch{blocked=true}console.log(JSON.stringify({noSecret,noModelKey:!process.env.MODEL_API_KEY,directInternetBlocked:blocked,uid:process.getuid()}))})()`]);
 const checks=JSON.parse(isolation.trim());assert.ok(checks.noSecret&&checks.noModelKey&&checks.directInternetBlocked&&checks.uid!==0);pass('Execution container has no real key, runs non-root and cannot directly reach internet');
 stage='persistence';compose(['restart','broker']);
 for(let i=0;i<30;i++){try{if((await fetch('http://localhost:3095/health')).ok)break}catch{}await wait(300)}
 const restored=await (await fetch(`http://localhost:3095/tasks/${id}`,{headers:headers(owner)})).json();assert.equal(restored.status,'complete');assert.equal(restored.artifact,task.artifact);pass('Trusted broker restart restores completed task and exact artifact');
 const preview=await browser.newPage();await preview.setContent('<meta charset="UTF-8"><h1>M0 实验结果</h1><p>真实模型工具循环完成；关闭网页后继续；重启代理后结果恢复。</p><pre></pre>');await preview.locator('pre').textContent();await preview.locator('pre').evaluate((el,text)=>el.textContent=text,task.artifact);await preview.screenshot({path:out+'result.png',fullPage:true});
 writeFileSync(out+'summary.json',JSON.stringify({date:new Date().toISOString(),sourceCommit:'e8f3be08623663d4ad7f7241e693c94469b63bb0',scope:'local-container-spike-not-cloud-vm-or-production',results},null,2));
}catch{writeFileSync(out+'summary.json',JSON.stringify({date:new Date().toISOString(),results,failedStage:stage},null,2));console.error('FAIL '+stage+'; raw output withheld');process.exitCode=1}
finally{await browser?.close()}
