import { createServer } from 'node:http';
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { randomUUID, timingSafeEqual } from 'node:crypto';
const cfg=Object.fromEntries(readFileSync(process.env.MODEL_FILE ?? '/secrets/model.env','utf8').trim().split('\n').map(l=>l.split(/=(.*)/s).slice(0,2)));
const endpoint=new URL(cfg.MODEL_BASE_URL);
if(endpoint.protocol!=='https:'||!endpoint.hostname.endsWith('.aliyuncs.com')) throw Error('Official model URL required');
const dbPath=process.env.STATE_FILE ?? '/state/tasks.json';
const allowedOwner=process.env.M1_OWNER;
if(!/^[a-f0-9]{24}$/.test(allowedOwner??''))throw Error('Explicit M1_OWNER required');
let db=existsSync(dbPath)?JSON.parse(readFileSync(dbPath,'utf8')):{owner:null,calls:0,jobs:[]};
const save=()=>{writeFileSync(dbPath+'.tmp',JSON.stringify(db),{mode:0o600});renameSync(dbPath+'.tmp',dbPath)};
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const reply=(r,n,v)=>{r.writeHead(n,{'Content-Type':'application/json'});r.end(JSON.stringify(v))};
const authorized=(q,key)=>same(q.headers.authorization,`Bearer ${key}`);
const body=async q=>{let s='';for await(const c of q){s+=c;if(s.length>500000)throw Error('Body limit')}return s?JSON.parse(s):{}};
const safeJob=j=>({id:j.id,owner:j.owner,status:j.status,events:j.events,artifact:j.artifact,error:j.error,calls:j.calls,result:j.result});
createServer(async(q,r)=>{
 try{
  const url=new URL(q.url,'http://broker');
  if(q.url==='/health')return reply(r,200,{ok:true});
  if(url.pathname.startsWith('/worker/')){
   if(!authorized(q,process.env.WORKER_TOKEN))return reply(r,401,{error:'worker-auth'});
   if(q.url==='/worker/next'){
    const job=db.jobs.find(j=>j.status==='queued');
    if(job){job.status='running';job.events.push('running');save()}
    return reply(r,200,job?{id:job.id,prompt:job.prompt,model:cfg.MODEL_NAME}:null);
   }
   const data=await body(q);const j=db.jobs.find(x=>x.id===data.id&&x.status==='running');
   if(!j)return reply(r,404,{error:'job-unavailable'});
   if(q.url==='/worker/event'){
    if(!['read_dataset','calculate_total','write_report'].includes(data.event))return reply(r,400,{error:'event'});
    j.events.push(data.event);save();return reply(r,200,{ok:true});
   }
   if(q.url==='/worker/complete'){
    j.status=data.error?'failed':'complete';j.error=data.error?'runtime-failed':undefined;
    j.result=String(data.result??'').slice(0,5000);j.artifact=String(data.artifact??'').slice(0,6000);
    j.events.push(j.status);save();return reply(r,200,{ok:true});
   }
   if(q.url==='/worker/inference'){
    if(db.calls>=12||j.calls>=6)return reply(r,429,{error:'experiment-budget'});
    const request=data.request;
    if(!Array.isArray(request.messages)||request.messages.length>30)return reply(r,400,{error:'messages'});
    db.calls++;j.calls++;save();
    const upstream=await fetch(`${cfg.MODEL_BASE_URL}/chat/completions`,{
     method:'POST',headers:{Authorization:`Bearer ${cfg.MODEL_API_KEY}`,'Content-Type':'application/json'},
     body:JSON.stringify({...request,model:cfg.MODEL_NAME,stream:false,max_tokens:1024,enable_thinking:false}),signal:AbortSignal.timeout(45000)
    });
    if(!upstream.ok)return reply(r,502,{error:'model-http',status:upstream.status});
    const answer=await upstream.json();
    return reply(r,200,answer);
   }
   return reply(r,404,{error:'route'});
  }
  if(!authorized(q,process.env.BRIDGE_TOKEN))return reply(r,401,{error:'bridge-auth'});
  const owner=q.headers['x-m1-user'];
  if(typeof owner!=='string'||!/^[a-f0-9]{24}$/.test(owner))return reply(r,403,{error:'trusted-owner-required'});
  if(url.pathname.startsWith('/tasks/')){
   const j=db.jobs.find(x=>x.id===url.pathname.split('/')[2]&&x.owner===owner);
   return j?reply(r,200,safeJob(j)):reply(r,404,{error:'not-found'});
  }
  if(q.url!=='/v1/chat/completions'||q.method!=='POST')return reply(r,404,{error:'route'});
  const data=await body(q);
  if(owner!==allowedOwner)return reply(r,403,{error:'single-personal-runtime'});
  const messages=data.messages?.filter(m=>m.role==='user');
  const prompt=messages?.at(-1)?.content;
  if(typeof prompt!=='string'||prompt.length>5000)return reply(r,400,{error:'prompt'});
  const query=prompt.trim().match(/^查看任务\s+([a-f0-9-]{36})$/);
  let j,content;
  if(query){
   j=db.jobs.find(x=>x.id===query[1]&&x.owner===owner);
   if(!j)return reply(r,404,{error:'not-found'});
   content=`任务 ${j.id}：${j.status}\n步骤：${j.events.join(' → ')}`;
   if(j.status==='complete'){
    const fence='`'.repeat(Math.max(3,...[...j.artifact.matchAll(/`+/g)].map(m=>m[0].length+1)));
    content+=`\n\n${j.result}\n\n以下为报告原文，点击代码块右上角下载按钮保存：\n\n${fence}markdown\n${j.artifact}\n${fence}`;
   }
   if(j.status==='failed')content+='\n执行失败；未自动重试。';
  }else if(prompt.trim()==='我的任务'){
   content=db.jobs.filter(x=>x.owner===owner).map(x=>`任务 ${x.id}：${x.status}\n查看任务 ${x.id}`).join('\n\n')||'暂无任务。';
   j={id:randomUUID()};
  }else{
   if(db.jobs.length>=3)return reply(r,429,{error:'demo-task-budget'});
  // Identity comes only from the authenticated platform header, never request.user or prompt text.
  db.owner=owner;
  j={id:randomUUID(),owner,prompt,status:'queued',events:['queued'],calls:0};db.jobs.push(j);save();
  content=`任务已接受。M1_TASK=${j.id}\nRuntime 将读取合成数据、计算并生成报告;关闭网页后继续。\n\n返回原聊天发送：查看任务 ${j.id}\n也可在新聊天发送：我的任务`;
  }
  const base={id:`chatcmpl-${j.id}`,model:'m1-agent',created:Math.floor(Date.now()/1000)};
  if(!data.stream)return reply(r,200,{...base,object:'chat.completion',choices:[{index:0,message:{role:'assistant',content},finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}});
  r.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'});
  for(const c of [{index:0,delta:{role:'assistant',content},finish_reason:null},{index:0,delta:{},finish_reason:'stop'}])r.write(`data: ${JSON.stringify({...base,object:'chat.completion.chunk',choices:[c]})}\n\n`);
  r.end('data: [DONE]\n\n');
 }catch{if(!r.headersSent)reply(r,500,{error:'request-failed'});else r.end()}
}).listen(Number(process.env.PORT??8787),'0.0.0.0');
