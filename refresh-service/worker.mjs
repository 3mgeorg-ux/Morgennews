// Separate optional dispatcher for Morgennews only. No secrets in the repository.
const ORIGIN = 'https://3mgeorg-ux.github.io';
const NEWS = ORIGIN + '/Morgennews/news.json';
const WORKFLOW = 'https://api.github.com/repos/3mgeorg-ux/Morgennews/actions/workflows/morgenblick.yml';
const ACTIVE = new Set(['queued','in_progress','waiting','pending','requested']);
const SCHEDULE_MAX_AGE = 20 * 60_000;
const COOLDOWN = 2 * 60_000;

function reply(request, status, body) {
  const headers = {'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'};
  if (request.headers.get('Origin') === ORIGIN) {
    headers['Access-Control-Allow-Origin'] = ORIGIN;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Authorization';
  }
  return new Response(body == null ? null : JSON.stringify(body), {status, headers});
}
async function sameSecret(a,b) {
  if (typeof b !== 'string' || b.length < 32 || typeof a !== 'string' || a.length > 256) return false;
  const encoder = new TextEncoder();
  const [aa,bb] = await Promise.all([a,b].map(async x => new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(x)))));
  let n = 0;
  for (let i=0;i<aa.length;i++) n |= aa[i]^bb[i];
  return n === 0;
}
function githubHeaders(env) {
  if (!env.GITHUB_ACTIONS_TOKEN) throw new Error('not_configured');
  return {'Accept':'application/vnd.github+json','Authorization':'Bearer '+env.GITHUB_ACTIONS_TOKEN,
    'X-GitHub-Api-Version':'2022-11-28','User-Agent':'Morgennews-Refresh-Service','Content-Type':'application/json'};
}
export async function dispatch(env, {fetchImpl=fetch, now=Date.now(), scheduled=false}={}) {
  const headers=githubHeaders(env);
  const ref = env.TARGET_REF;
  if (ref !== 'main' && !/^dot\/dev-[a-zA-Z0-9._-]+$/.test(ref || '')) throw new Error('not_configured');
  if (scheduled && ref !== 'main') return {state:'test_no_cron'};
  if (scheduled) {
    // Use the last attempted fetch; failed publishers must not get hammered.
    try {
      const res = await fetchImpl(NEWS+'?t='+now, {cache:'no-store',signal:AbortSignal.timeout(10000)});
      if (res.ok) {
        const data = await res.json();
        const checked = Date.parse(data.checkedAt || data.generatedAt);
        if (Number.isFinite(checked) && checked<=now && now-checked<SCHEDULE_MAX_AGE) return {state:'fresh'};
      }
    } catch { /* an inaccessible edition merits a checked recovery attempt */ }
  }
  const runs=await fetchImpl(WORKFLOW+'/runs?branch='+encodeURIComponent(ref)+'&per_page=20',{headers,signal:AbortSignal.timeout(10000)});
  if (!runs.ok) throw new Error('github_runs_'+runs.status);
  const info=await runs.json();
  if (!Array.isArray(info.workflow_runs)) throw new Error('github_invalid_runs');
  const active=info.workflow_runs.find(x=>ACTIVE.has(x.status));
  if (active) return {state:'active'};
  if (info.workflow_runs.some(x=>{
    const stamp=Date.parse(x.updated_at||x.created_at);
    return Number.isFinite(stamp)&&stamp<=now&&now-stamp<COOLDOWN;
  })) return {state:'recent'};
  const res=await fetchImpl(WORKFLOW+'/dispatches',{
    method:'POST',headers,body:JSON.stringify({ref}),signal:AbortSignal.timeout(10000)
  });
  if (res.status!==204 && res.status!==200) throw new Error('github_dispatch_'+res.status);
  return {state:'accepted'};
}
export async function handle(request,env,options={}) {
  if (new URL(request.url).pathname !== '/refresh') return reply(request,404,{error:'not_found'});
  if (request.headers.get('Origin') !== ORIGIN) return reply(request,403,{error:'origin'});
  if (request.method==='OPTIONS') return reply(request,204,null);
  if (request.method!=='POST') return reply(request,405,{error:'method'});
  if (!env.REFRESH_KEY || env.REFRESH_KEY.length<32 || !env.GITHUB_ACTIONS_TOKEN || !env.TARGET_REF) return reply(request,503,{error:'not_configured'});
  if (!await sameSecret(request.headers.get('Authorization')?.replace(/^Bearer /,''),env.REFRESH_KEY)) return reply(request,401,{error:'unauthorized'});
  try { return reply(request,202,await dispatch(env,options)); }
  catch(e) { return reply(request,502,{error:/^github_(runs|dispatch)_\d+$/.test(e.message)?e.message:'upstream_unavailable'}); }
}
export default {
  fetch: (request,env)=>handle(request,env),
  scheduled: async (_event,env)=>{ console.log('Morgennews refresh:',(await dispatch(env,{scheduled:true})).state); }
};
