// Server-side deployment operator. Prints only bounded metadata, never command output.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
process.chdir(root);
const username=process.argv[2];
if(!/^[\w.-]{2,80}$/.test(username??''))throw Error('Exact intended username required');
function cmd(bin,args){const r=spawnSync(bin,args,{encoding:'utf8',timeout:90000,maxBuffer:1000000});if(r.status!==0)throw Error('operator-command-failed');return r.stdout;}
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const protectedFiles=['app/chat/.env','app/chat/private/librechat.cloud.yaml'];
const before=Object.fromEntries(protectedFiles.map(p=>[p,{sha256:sha(p),mode:statSync(p).mode&0o777}]));
const script=`(async()=>{try{const m=require('mongoose');require('@librechat/data-schemas').createModels(m);await require('./config/connect')();const db=m.connection.db;const u=await db.collection('users').findOne({username:${JSON.stringify(username)}});if(!u)process.exit(3);const counts={};for(const n of ['users','conversations','messages'])counts[n]=await db.collection(n).countDocuments();console.log('M1_META='+JSON.stringify({owner:String(u._id),counts}));process.exit(0)}catch{process.exit(2)}})()`;
const raw=cmd('docker',['exec','personal-agent-chat-api-1','node','-e',script]);
const meta=JSON.parse(raw.split('\n').find(l=>l.startsWith('M1_META=')).slice(8));
cmd('node',['scripts/runtime-m1/prepare.mjs',meta.owner]);
const record={at:new Date().toISOString(),baselineCounts:meta.counts,protectedFilesBefore:before,ownerResolvedFrom:'exact username visible in authenticated ChatUI',scope:'shared-ECS-independent-containers'};
writeFileSync('scripts/runtime-m1/private/deployment.json',JSON.stringify(record),{mode:0o600});
let mutated=false;
try{
 cmd('bash',['scripts/runtime-m1/run.sh','config','--quiet']);
 mutated=true;
 cmd('bash',['scripts/runtime-m1/run.sh','up','-d','--no-deps','--pull','never','m1-broker','m1-runtime','api']);
 record.status='started-awaiting-health-and-UI';
}catch{
 record.status='failed';
 if(mutated){
  try{cmd('bash',['app/chat/run.sh','cloud','up','-d','--no-deps','--pull','never','api']);cmd('bash',['scripts/runtime-m1/run.sh','stop','m1-runtime','m1-broker']);record.rollback='passed'}catch{record.rollback='requires-attention'}
 }
}
record.protectedFilesUnchanged=protectedFiles.every(p=>sha(p)===before[p].sha256&&(statSync(p).mode&0o777)===before[p].mode);
writeFileSync('scripts/runtime-m1/private/deployment.json',JSON.stringify(record),{mode:0o600});
console.log(JSON.stringify({status:record.status,rollback:record.rollback,protectedFilesUnchanged:record.protectedFilesUnchanged,baselineCounts:record.baselineCounts}));
if(record.status==='failed')process.exitCode=1;
