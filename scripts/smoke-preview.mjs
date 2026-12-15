import assert from 'node:assert/strict';

const target = process.argv[2];
if (!target) throw new Error('Usage: node scripts/smoke-preview.mjs https://<preview>.vercel.app');
const base = new URL(target);
if (base.protocol !== 'https:' || !/^[a-z0-9-]+\.vercel\.app$/i.test(base.hostname) || base.origin !== target.replace(/\/$/, '')) throw new Error('Use the exact HTTPS Vercel preview origin');
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const headers = bypass ? { 'x-vercel-protection-bypass': bypass } : {};
async function get(path) {
  const result = await fetch(new URL(path, base), {headers, redirect:'error', signal:AbortSignal.timeout(25_000)});
  return result;
}
const health = await get('/api/health');
assert.equal(health.status, 200);
assert.deepEqual(await health.json(), {status:'ok',service:'for-engineers'});
const root = await get('/');
assert.equal(root.status, 200);
assert.match(root.headers.get('content-type') || '', /text\/html/);
const session = await get('/api/session');
assert.equal(session.status, 200);
const identity = await session.json();
assert.equal(identity.authenticated, false); assert.equal(identity.localAllowed, false); assert.equal(identity.mock, false);
const ai = await get('/api/research/chat');
assert.equal(ai.status, 200); assert.equal((await ai.json()).enabled, false);
const protectedRoute = await get('/api/workspace'); assert.equal(protectedRoute.status, 401);
for (const provider of ['nasa','pvgis']) {
  const result = await get('/api/atlas?'+new URLSearchParams({provider,latitude:'32.464',longitude:'44.420',year:'2020'}));
  assert.equal(result.status,200,provider+' live provider request');
  const data=await result.json();
  assert.equal(data.year,2020); assert.equal(data.summary.monthly.length,12);
  assert.equal(data.summary.annual.complete,true,provider+' complete source periods');
  assert.ok(data.summary.annual.totalKWhM2>0);
  assert.equal(data.stale,false);
  console.log(provider+': live historical source verified ('+data.sourceUnits+')');
}
console.log('Preview smoke passed: public workspace, disabled AI, protected storage and both historical providers.');
