import {mkdtempSync,mkdirSync,copyFileSync,readFileSync,writeFileSync,rmSync,realpathSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const dir=realpathSync(mkdtempSync('/tmp/m1-config-'));
const results=[];
try {
 for(const p of ['app/chat/private','scripts/runtime-m1'])mkdirSync(dir+'/'+p,{recursive:true});
 for(const p of ['app/chat/compose.yaml','app/chat/compose.cloud.yaml','scripts/runtime-m1/compose.yaml','scripts/runtime-m1/prepare.mjs'])copyFileSync(p,dir+'/'+p);
 writeFileSync(dir+'/app/chat/private/librechat.cloud.yaml',readFileSync('app/chat/librechat.yaml','utf8').replace('${MODEL_NAME}','synthetic'));
 writeFileSync(dir+'/app/chat/.env','CHAT_DOMAIN=synthetic.example.test\nMODEL_API_KEY=synthetic-unused\nMODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1\nMODEL_NAME=synthetic\n');
 let r=spawnSync('node',['scripts/runtime-m1/prepare.mjs','111111111111111111111111'],{cwd:dir,encoding:'utf8'});assert.equal(r.status,0,'prepare');
 r=spawnSync('docker',['compose','--env-file','app/chat/.env','--env-file','scripts/runtime-m1/private/m1.env','-f','app/chat/compose.yaml','-f','app/chat/compose.cloud.yaml','-f','scripts/runtime-m1/compose.yaml','config','--format','json'],{cwd:dir,encoding:'utf8'});assert.equal(r.status,0,'compose config');
 const c=JSON.parse(r.stdout),runtime=c.services['m1-runtime'],broker=c.services['m1-broker'];
 assert.deepEqual(Object.keys(runtime.networks),['m1-execution']);assert.equal(c.networks['m1-execution'].internal,true);
 assert.ok(broker.volumes.some(v=>v.target==='/experiment/task-store.mjs'));
 assert.ok(runtime.volumes.some(v=>v.target==='/experiment/worker-contract.mjs'));
 assert.equal(runtime.environment.MODEL_API_KEY,undefined);assert.equal(runtime.environment.BRIDGE_TOKEN,undefined);
 assert.equal((runtime.volumes??[]).some(v=>v.target==='/secrets/model.env'),false);
 assert.equal((broker.ports??[]).length,0);assert.equal((runtime.ports??[]).length,0);assert.equal((c.services.api.ports??[]).length,0);
 assert.equal(c.services.api.volumes.filter(v=>v.target==='/app/librechat.yaml').length,1);
 assert.equal(c.services.api.volumes.find(v=>v.target==='/app/librechat.yaml').source,dir+'/scripts/runtime-m1/private/librechat.yaml');
 assert.equal(c.services.api.environment.MODEL_API_KEY,'synthetic-unused');
 assert.equal(c.services.mongodb.volumes[0].source,'chat-mongo');
 const yaml=readFileSync(dir+'/scripts/runtime-m1/private/librechat.yaml','utf8');assert.ok(yaml.includes('name: Qwen')&&yaml.includes('name: M1Runtime')&&yaml.includes('modelSelect: true')&&yaml.includes("Idempotency-Key: '{{LIBRECHAT_BODY_MESSAGEID}}'"));
 results.push({check:'Synthetic prepare and Compose merge preserve Qwen/Mongo, replace only config mount; runtime internal network and no key; no new public ports',result:'PASS'});
 writeFileSync('docs/delivery/evidence/m1/config-check.json',JSON.stringify({date:new Date().toISOString(),scope:'static-synthetic-compose-only-not-cloud-enforcement',results},null,2));
 console.log(JSON.stringify(results));
}catch{console.error('FAIL synthetic config check; raw config withheld');process.exitCode=1}finally{rmSync(dir,{recursive:true,force:true})}
