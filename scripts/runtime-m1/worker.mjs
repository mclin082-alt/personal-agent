import { runClaim } from './worker-contract.mjs';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
const require=createRequire('/app/package.json');
const {createReactAgent}=require('@langchain/langgraph/prebuilt');
const {ChatOpenAI}=require('@langchain/openai');
const {tool}=require('@langchain/core/tools');
const {z}=require('zod');
const broker=process.env.BROKER_URL??'http://m1-broker:8787';
const headers={Authorization:`Bearer ${process.env.WORKER_TOKEN}`,'Content-Type':'application/json'};
const api=async(path,data)=>{const r=await fetch(broker+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(55000)});if(!r.ok)throw Error(`broker-${r.status}`);return r.json()};
// This is a synthetic dataset, not a price quote or a production filesystem tool.
if(!existsSync('/workspace/source.json'))writeFileSync('/workspace/source.json',JSON.stringify({currency:'CNY',items:[{name:'A',price:12,quantity:3},{name:'B',price:7,quantity:2}]}));
while(true){
 let job;try{job=await api('/worker/next',{})}catch{await new Promise(r=>setTimeout(r,1000));continue}
 if(!job){await new Promise(r=>setTimeout(r,500));continue}
 if(!/^[a-f0-9-]{36}$/.test(job.id))throw Error('Invalid task ID');
 const workspace='/workspace/'+job.id;mkdirSync(workspace,{recursive:true,mode:0o700});
 await runClaim(job,api,async ctx=>{
  await new Promise(resolve=>{const timer=setTimeout(resolve,1000);ctx.signal.addEventListener('abort',()=>{clearTimeout(timer);resolve()},{once:true})});
  let artifact='';
  const tools=[
   tool(async()=>ctx.action('read_dataset',()=>readFileSync('/workspace/source.json','utf8')),{name:'read_dataset',description:'Read the actual synthetic order dataset from the workspace.',schema:z.object({})}),
   tool(async({items})=>ctx.action('calculate_total',()=>JSON.stringify({total:items.reduce((s,i)=>s+i.price*i.quantity,0),currency:'CNY'})),{name:'calculate_total',description:'Calculate total from the items read from the dataset. Use this instead of mental arithmetic.',schema:z.object({items:z.array(z.object({price:z.number().nonnegative(),quantity:z.number().int().nonnegative()})).max(20)})}),
   tool(async({content})=>ctx.action('write_report',()=>{artifact=content;writeFileSync(workspace+'/report.md',content,{mode:0o600});return JSON.stringify({path:'report.md',saved:true})}),{name:'write_report',description:'Write the final Markdown report into report.md after reading and calculating.',schema:z.object({content:z.string().min(5).max(6000)})})
  ];
  const model=new ChatOpenAI({model:job.model,apiKey:'surrogate-not-a-real-model-key',streaming:false,maxTokens:1024,maxRetries:0,temperature:0,
   configuration:{baseURL:'http://broker:8787/unused',fetch:async(_url,opts)=>{
    const answer=await ctx.inference(JSON.parse(opts.body));
    return new Response(JSON.stringify(answer),{status:200,headers:{'Content-Type':'application/json'}});
   }}
  });
  const agent=createReactAgent({llm:model,tools,messageModifier:'You are an experimental personal runtime. Perform the user task with the provided tools. You MUST read_dataset first, calculate_total using the observed data second, then write_report with the observed total. Call tools sequentially, not in parallel. Do not claim success without writing the file. The dataset is synthetic. Never request credentials. Reply in concise Chinese.'});
  const result=await agent.invoke({messages:[{role:'user',content:job.prompt}]},{recursionLimit:12,signal:ctx.signal});
  const final=result.messages.at(-1)?.content;
  if(!artifact)throw Error('No artifact');
  return {result:typeof final==='string'?final:JSON.stringify(final),artifact};
 });

}
