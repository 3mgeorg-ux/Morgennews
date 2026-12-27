import test from 'node:test';
import assert from 'node:assert/strict';
import {handle,dispatch} from '../refresh-service/worker.mjs';
const now=Date.parse('2026-12-27T14:00:00Z');
const origin='https://3mgeorg-ux.github.io';
const env={REFRESH_KEY:'a'.repeat(48),GITHUB_ACTIONS_TOKEN:'fake-test-token',TARGET_REF:'main'};
const req=(method='POST',key=env.REFRESH_KEY,o=origin)=>new Request('https://worker.example/refresh',{method,headers:{Origin:o,...(key?{Authorization:'Bearer '+key}:{})}});
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
function mock({runs=[],checked=null,status=204}={}) {
  const calls=[];
  const fetchImpl=async (url,options={})=>{
    calls.push({url,options});
    if (url.includes('news.json')) return checked?json({checkedAt:checked}):new Response(null,{status:503});
    if (url.includes('/runs?')) return json({workflow_runs:runs});
    if (url.endsWith('/dispatches')) return new Response(null,{status});
    throw Error('unexpected');
  };
  return {calls,fetchImpl,now};
}
test('Kein Auftrag ohne korrekten Schlüssel und Ursprung, keine GitHub-Anfrage',async()=>{
  const m=mock();
  for (const [r,s] of [[req('POST',''),401],[req('POST','wrong'),401],[req('POST',env.REFRESH_KEY,'https://evil.example'),403],[req('GET'),405]]) assert.equal((await handle(r,env,m)).status,s);
  assert.equal((await handle(req(),{},m)).status,503);
  assert.equal(m.calls.length,0);
});
test('CORS erlaubt nur die Morgennews-Origin, keine Zugangsdaten bei Voranfrage',async()=>{
  const m=mock();
  const res=await handle(req('OPTIONS',''),env,m);
  assert.equal(res.status,204);assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal((await handle(req('OPTIONS','','https://evil.example'),env,m)).headers.get('Access-Control-Allow-Origin'),null);
  assert.equal(m.calls.length,0);
});
test('Manuelle Aktualisierung dispatcht nur fest konfiguriertes Morgennews/main',async()=>{
  const m=mock(),r=await handle(req(),env,m);
  assert.equal(r.status,202);assert.deepEqual(await r.json(),{state:'accepted'});
  assert.equal(m.calls.length,2);
  assert.match(m.calls[1].url,/3mgeorg-ux\/Morgennews\/actions\/workflows\/morgenblick.yml\/dispatches$/);
  assert.deepEqual(JSON.parse(m.calls[1].options.body),{ref:'main'});
  assert.equal(m.calls[1].options.headers.Authorization,'Bearer fake-test-token');
});
test('Keine neue parallele oder unmittelbar wiederholte Ausführung',async()=>{
  for (const [run,state] of [[{status:'queued'},'active'],[{status:'in_progress'},'active'],[{status:'completed',updated_at:new Date(now-30000).toISOString()},'recent']]) {
    const m=mock({runs:[run]});
    assert.deepEqual(await dispatch(env,m),{state});
    assert.equal(m.calls.length,1);
  }
});
test('Cron greift nur ein, wenn der letzte Abruf älter als 20 Minuten oder nicht erreichbar ist',async()=>{
  let m=mock({checked:new Date(now-10*60000).toISOString()});
  assert.deepEqual(await dispatch(env,{...m,scheduled:true}),{state:'fresh'});
  assert.equal(m.calls.length,1);
  m=mock({checked:new Date(now-4*3600000).toISOString()});
  assert.deepEqual(await dispatch(env,{...m,scheduled:true}),{state:'accepted'});
  assert.equal(m.calls.length,3);
  m=mock();
  assert.deepEqual(await dispatch(env,{...m,scheduled:true}),{state:'accepted'});
});
test('API-Fehler wird nicht als gestarteter Abruf ausgegeben',async()=>{
  const m=mock({status:403}),r=await handle(req(),env,m);
  assert.equal(r.status,502);assert.deepEqual(await r.json(),{error:'github_dispatch_403'});
});

test('Testdienst beschränkt Auftrag auf Entwicklung und startet keinen Cron',async()=>{
  const testEnv={...env,TARGET_REF:'dot/dev-refresh-20261227'};
  let m=mock();
  assert.deepEqual(await dispatch(testEnv,m),{state:'accepted'});
  assert.match(m.calls[0].url,/branch=dot%2Fdev-refresh-20261227/);
  assert.deepEqual(JSON.parse(m.calls[1].options.body),{ref:'dot/dev-refresh-20261227'});
  m=mock();
  assert.deepEqual(await dispatch(testEnv,{...m,scheduled:true}),{state:'test_no_cron'});
  assert.equal(m.calls.length,0);
  await assert.rejects(dispatch({...env,TARGET_REF:'some-other-ref'},m),/not_configured/);
});
