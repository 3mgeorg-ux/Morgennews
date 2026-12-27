import http from 'node:http';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {handle} from './worker.mjs';
const ref='dot/dev-refresh-live-test-20261227';
assert.equal(process.env.GITHUB_REF_NAME,ref);
assert.equal(process.env.GITHUB_REPOSITORY,'3mgeorg-ux/Morgennews');
assert.ok(process.env.GITHUB_ACTIONS_TOKEN);
const key=randomBytes(32).toString('hex');
const env={REFRESH_KEY:key,GITHUB_ACTIONS_TOKEN:process.env.GITHUB_ACTIONS_TOKEN,TARGET_REF:ref};
const origin='https://3mgeorg-ux.github.io';
const server=http.createServer(async(req,res)=>{
  try{
    const out=await handle(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers}),env);
    res.writeHead(out.status,Object.fromEntries(out.headers));
    res.end(await out.text());
  }catch{res.writeHead(500).end();}
});
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/refresh';
  const send=(origin,key,method='POST')=>fetch(url,{method,headers:{Origin:origin,...(key?{Authorization:'Bearer '+key}:{})}});
  assert.equal((await send(origin,null)).status,401);
  assert.equal((await send('https://unrelated.example',key)).status,403);
  const preflight=await send(origin,null,'OPTIONS');
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
  const result=await send(origin,key);
  const body=await result.json();
  console.log('Real dispatch HTTP',result.status,JSON.stringify(body));
  assert.equal(result.status,202);
  assert.equal(body.state,'accepted');
}finally{
  await new Promise(resolve=>server.close(resolve));
}
