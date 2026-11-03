import { mkdirSync, readFileSync, writeFileSync, existsSync, chownSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const dir=fileURLToPath(new URL('./',import.meta.url));
const owner=process.argv[2];
if(!/^[a-f0-9]{24}$/.test(owner??''))throw Error('Pass the intended LibreChat internal user ID; never auto-bind first caller');
const uid=process.getuid()===0?1000:process.getuid();
const gid=process.getuid()===0?1000:process.getgid();
for(const name of ['private','private/state','private/workspace']){
 mkdirSync(dir+name,{recursive:true,mode:0o700});
 if(name!=='private')chownSync(dir+name,uid,gid);
}
const envPath=dir+'private/m1.env';
if(!existsSync(envPath))writeFileSync(envPath,`BRIDGE_TOKEN=${randomBytes(32).toString('hex')}\nWORKER_TOKEN=${randomBytes(32).toString('hex')}\nM1_OWNER=${owner}\nHOST_UID=${uid}\nHOST_GID=${gid}\n`,{mode:0o600,flag:'wx'});
const vars=Object.fromEntries(readFileSync(envPath,'utf8').trim().split('\n').map(l=>l.split('=')));
if(vars.M1_OWNER!==owner)throw Error('Owner differs from existing configuration');
// The cloud original is root-owned 0600; keep it unchanged and export only model fields.
const modelEnv=readFileSync(dir+'../../app/chat/.env','utf8');
const modelLines=['MODEL_BASE_URL','MODEL_API_KEY','MODEL_NAME'].map(key=>{
 const line=modelEnv.split('\n').find(line=>line.startsWith(key+'='));
 if(!line||!line.slice(key.length+1))throw Error('Missing authorized model configuration');
 return line;
});
const modelPath=dir+'private/model.env';
writeFileSync(modelPath,modelLines.join('\n')+'\n',{mode:0o400});
chownSync(modelPath,uid,gid);
const base=readFileSync(dir+'../../app/chat/private/librechat.cloud.yaml','utf8');
if(!base.includes("apiKey: '${MODEL_API_KEY}'")||base.includes('M1Runtime'))throw Error('Unexpected base config; inspect without printing secrets');
const config=base.replace('modelSelect: false','modelSelect: true')+`\n    - name: M1Runtime\n      apiKey: '\${BRIDGE_TOKEN}'\n      baseURL: http://m1-broker:8787/v1\n      headers:\n        X-M1-User: '{{LIBRECHAT_USER_ID}}'\n        Idempotency-Key: '{{LIBRECHAT_BODY_MESSAGEID}}'\n      models: { default: [m1-agent], fetch: false }\n      titleConvo: false\n      modelDisplayLabel: M1 Runtime\n      dropParams: [stream_options]\n`;
writeFileSync(dir+'private/librechat.yaml',config,{mode:0o644});
console.log('M1 configuration prepared; existing env, accounts and history unchanged.');
