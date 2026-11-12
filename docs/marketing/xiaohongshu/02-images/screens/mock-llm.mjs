import http from 'node:http';
const goal = {
  title: '六级 425 → 500（12月12日）',
  category: 'academics',
  end_date: '2026-12-11',
  items: [
    { title: '听力精听 + 跟读', repeat: 'weekly', weekdays: [1,3,5], start_time: '19:00', end_time: '20:00' },
    { title: '仔细阅读 2 篇（真题）', repeat: 'weekly', weekdays: [2,4], start_time: '19:00', end_time: '20:00' },
    { title: '翻译练习 + 背句型', repeat: 'weekly', weekdays: [2,4], start_time: '20:00', end_time: '21:00' },
    { title: '高频词汇 + 长难句', repeat: 'weekly', weekdays: [1,3], start_time: '20:00', end_time: '21:00' },
    { title: '作文模板 + 错题复盘', repeat: 'weekly', weekdays: [5], start_time: '20:00', end_time: '21:00' },
  ],
};
const reply = (res, msg) => { res.writeHead(200, {'content-type':'application/json'}); res.end(JSON.stringify({choices:[{message:msg}],usage:{prompt_tokens:900,completion_tokens:200}})); };
http.createServer((req, res) => {
  let b=''; req.on('data', c=>b+=c); req.on('end', () => {
    const body = JSON.parse(b||'{}');
    const all = JSON.stringify(body.messages||[]);
    const users = (body.messages||[]).filter(m=>m.role==='user').map(m=>typeof m.content==='string'?m.content:JSON.stringify(m.content));
    const last = users.at(-1)||'';
    console.log('REQ tools=', !!body.tools, 'last=', last.slice(-120).replace(/\n/g,' '));
    if (body.tools && /听力和翻译/.test(last)) return reply(res,{content:'',tool_calls:[{id:'c1',type:'function',function:{name:'propose_goal',arguments:JSON.stringify(goal)}}]});
    if (body.tools && /六级/.test(last)) return reply(res,{content:'好的，离 12 月 12 日还有 30 天，一起冲 500 💪 先问两个问题：1）听力、阅读、翻译、写作里，你觉得哪部分最弱？2）工作日一般几点方便学这 2 小时？'});
    if (body.tools) return reply(res,{content:'好的。'});
    return reply(res,{content: body.response_format ? '{}' : '好的。'});
  });
}).listen(8787, () => console.log('mock on 8787'));
