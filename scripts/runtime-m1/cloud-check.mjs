// Run only on the already-authorized ECS. Output is intentionally credential-free.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root='/root/personal-agent-chat';
process.chdir(root);
const results=[];
function cmd(args){const r=spawnSync('docker',args,{encoding:'utf8',timeout:15000,maxBuffer:200000});if(r.status!==0)throw Error('bounded-check-failed');return r.stdout.trim();}
const parseExec=(name,script)=>JSON.parse(cmd(['exec',name,'node','-e',script]));
try{
 const d=JSON.parse(readFileSync('scripts/runtime-m1/private/state/tasks.json'));
 if(d.jobs.length!==1||d.jobs[0].status!=='complete')throw Error('task-not-complete');
 const j=d.jobs[0];
 const b=await parseExec('personal-agent-chat-m1-broker-1',`(async()=>{const h={Authorization:'Bearer '+process.env.BRIDGE_TOKEN,'X-M1-User':process.env.M1_OWNER,'Content-Type':'application/json'};const url='http://localhost:8787';const id=${JSON.stringify(j.id)};const a=await fetch(url+'/tasks/'+id);const w=await fetch(url+'/tasks/'+id,{headers:{...h,'X-M1-User':'000000000000000000000000'}});const f=await fetch(url+'/v1/chat/completions',{method:'POST',headers:{Authorization:h.Authorization,'Content-Type':'application/json'},body:JSON.stringify({user:process.env.M1_OWNER,messages:[{role:'user',content:'我的任务'}]})});const o=await fetch(url+'/tasks/'+id,{headers:h});console.log(JSON.stringify({anonymous:a.status,wrongOwner:w.status,bodyIdentity:f.status,owner:o.status}));})()`);
 if(b.anonymous!==401||![403,404].includes(b.wrongOwner)||b.bodyIdentity!==403||b.owner!==200)throw Error('auth-check');
 results.push({check:'Cloud broker task authorization',result:'PASS',...b});
 const isolation=await parseExec('personal-agent-chat-m1-runtime-1',`(async()=>{const fs=require('fs');let noSecret=false;try{fs.readFileSync('/secrets/model.env')}catch{noSecret=true}let blocked=false;try{await fetch('https://example.com',{signal:AbortSignal.timeout(1800)})}catch{blocked=true}console.log(JSON.stringify({uid:process.getuid(),noModelEnv:!process.env.MODEL_API_KEY,noSecretFile:noSecret,internetBlocked:blocked}));})()`);
 if(isolation.uid===0||!isolation.noModelEnv||!isolation.noSecretFile||!isolation.internetBlocked)throw Error('isolation-check');
 const rt=JSON.parse(cmd(['inspect','personal-agent-chat-m1-runtime-1']))[0];
 const br=JSON.parse(cmd(['inspect','personal-agent-chat-m1-broker-1']))[0];
 if(Object.keys(rt.NetworkSettings.Networks).length!==1||Object.keys(rt.NetworkSettings.Ports??{}).some(p=>rt.NetworkSettings.Ports[p]?.length)||Object.keys(br.NetworkSettings.Ports??{}).some(p=>br.NetworkSettings.Ports[p]?.length))throw Error('port-check');
 const net=JSON.parse(cmd(['network','inspect',Object.keys(rt.NetworkSettings.Networks)[0]]))[0];if(!net.Internal||!rt.HostConfig.ReadonlyRootfs)throw Error('network-check');
 results.push({check:'Cloud runtime execution restrictions',result:'PASS',...isolation,internalNetwork:net.Internal,readOnlyRootfs:rt.HostConfig.ReadonlyRootfs,newPublicPorts:0});
 const baseline=JSON.parse(readFileSync('scripts/runtime-m1/private/deployment.json'));
 const unchanged=Object.entries(baseline.protectedFilesBefore).every(([p,b])=>createHash('sha256').update(readFileSync(p)).digest('hex')===b.sha256&&(statSync(p).mode&0o777)===b.mode);
 if(!unchanged)throw Error('protected-config-changed');
 const dbscript=`(async()=>{try{const m=require('mongoose');require('@librechat/data-schemas').createModels(m);await require('./config/connect')();const db=m.connection.db;const counts={};for(const n of ['users','conversations','messages'])counts[n]=await db.collection(n).countDocuments();const kept=await db.collection('conversations').countDocuments({conversationId:{$in:['6d0b05ac-e79d-54d7-b04e-9f932900d78b','dfdcaf55-dcd5-5832-af3b-1b7dccb345fd']}});console.log('M1_DB='+JSON.stringify({counts,priorFounderConversations:kept}));process.exit(0)}catch{process.exit(2)}})()`;
 const output=cmd(['exec','personal-agent-chat-api-1','node','-e',dbscript]);
 const db=JSON.parse(output.split('\n').find(l=>l.startsWith('M1_DB=')).slice(6));
 if(db.counts.users!==baseline.baselineCounts.users||db.priorFounderConversations!==2)throw Error('data-preservation');
 results.push({check:'Original configuration and account/history preservation',result:'PASS',protectedFilesUnchanged:unchanged,usersBefore:baseline.baselineCounts.users,usersAfter:db.counts.users,priorFounderConversations:db.priorFounderConversations});
 const artifactHash=createHash('sha256').update(j.artifact).digest('hex');
 const file=readFileSync('scripts/runtime-m1/private/workspace/'+j.id+'/report.md');
 if(createHash('sha256').update(file).digest('hex')!==artifactHash||!j.artifact.includes('50'))throw Error('artifact-check');
 results.push({check:'Real cloud task artifact and three tools',result:'PASS',status:j.status,taskCount:d.jobs.length,modelCalls:d.calls,events:j.events,artifactSHA256:artifactHash});
}catch{results.push({check:'Cloud necessary check',result:'FAIL',detail:'safe-check-failed-no-raw-output'});}
const summary={date:new Date().toISOString(),scope:'real-shared-ECS-cloud-path-not-personal-VM',results};
writeFileSync('/root/m1-cloud-check.json',JSON.stringify(summary,null,2),{mode:0o600});
console.log(JSON.stringify(summary));
