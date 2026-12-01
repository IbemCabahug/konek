// Independent fixture sanity checks only, not a simulator or upstream integration.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const read = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const {topologies} = read('topologies');
const {labs} = read('labs');
const {cases} = read('scenarios');
const {routes,vectors} = read('route-vectors');
function ipv4(s) {
  assert.match(s, /^(0|[1-9]\d{0,2})(\.(0|[1-9]\d{0,2})){3}$/);
  return s.split('.').reduce((n,x)=>{assert.ok(Number(x)<=255);return n*256+Number(x)},0);
}
function network(s,p){assert.ok(Number.isInteger(p)&&p>=0&&p<=32);const size=2**(32-p);return Math.floor(ipv4(s)/size)*size;}
function endpoint(t,e){const d=t.devices.find(d=>d.id===e.device);assert.ok(d,`Unknown device ${e.device}`);const p=d.ports.find(p=>p.id===e.port);assert.ok(p,`Unknown port ${e.device}:${e.port}`);return p;}
function validate(t){
  const ids=new Set(), macs=new Set(), ips=new Set(), used=new Set(), linkIds=new Set();
  for(const d of t.devices){assert.ok(!ids.has(d.id));ids.add(d.id);assert.ok(['pc','switch','router'].includes(d.type));assert.ok(Number.isFinite(d.position.x)&&Number.isFinite(d.position.y));const ports=new Set();for(const p of d.ports){assert.ok(!ports.has(p.id));ports.add(p.id);assert.match(p.mac,/^02(:[0-9a-f]{2}){5}$/);assert.ok(!macs.has(p.mac));macs.add(p.mac);assert.equal(typeof p.adminUp,'boolean');if(p.ipv4!==null){assert.ok(!ips.has(p.ipv4));ips.add(p.ipv4);network(p.ipv4,p.prefix);}else assert.equal(p.prefix,null);}
    if(d.gateway){assert.equal(d.type,'pc');assert.ok(d.ports.some(p=>p.ipv4&&network(p.ipv4,p.prefix)===network(d.gateway,p.prefix)));}
    for(const r of d.routes){assert.equal(d.type,'router');assert.equal(ipv4(r.network),network(r.network,r.prefix));assert.ok(d.ports.some(p=>p.ipv4&&network(p.ipv4,p.prefix)===network(r.via,p.prefix)));}
  }
  for(const l of t.links){assert.ok(!linkIds.has(l.id));linkIds.add(l.id);assert.notEqual(l.a.device,l.b.device);for(const e of [l.a,l.b]){endpoint(t,e);const key=`${e.device}:${e.port}`;assert.ok(!used.has(key),`Reused port ${key}`);used.add(key);}}
}
function mutate(t,a){const d=t.devices.find(d=>d.id===a.device);switch(a.op){case 'setIPv4':{const p=endpoint(t,a);p.ipv4=a.address;p.prefix=a.prefix;break;}case 'setGateway':assert.ok(d);d.gateway=a.address;break;case 'setAdmin':endpoint(t,a).adminUp=a.up;break;case 'disconnect':{const i=t.links.findIndex(l=>l.id===a.link);assert.ok(i>=0);t.links.splice(i,1);break;}case 'connect':t.links.push(a.link);break;case 'removeRoute':case 'addRoute':{assert.ok(d);const {network,prefix,via}=a;const i=d.routes.findIndex(r=>r.network===network&&r.prefix===prefix&&r.via===via);if(a.op==='removeRoute'){assert.ok(i>=0);d.routes.splice(i,1);}else{assert.equal(i,-1);d.routes.push({network,prefix,via});}break;}case 'ping':assert.ok(t.devices.some(d=>d.id===a.source));assert.ok(t.devices.some(d=>d.id===a.destination));break;default:assert.fail(`Unknown action ${a.op}`);}}
function checkReference(t,c){if(c.device){const d=t.devices.find(d=>d.id===c.device);assert.ok(d);if(c.port)endpoint(t,c);}if(c.source)assert.ok(t.devices.some(d=>d.id===c.source));if(c.destination)assert.ok(t.devices.some(d=>d.id===c.destination));if(c.link){endpoint(t,c.link.a);endpoint(t,c.link.b);}}
for(const [id,t] of Object.entries(topologies))test(`Topology ${id}: IDs, addresses, links, routes`,()=>validate(t));
for(const lab of labs)test(`${lab.id}: fixture, changes and grader references`,()=>{const t=structuredClone(topologies[lab.base]);for(const a of lab.initialChanges)mutate(t,a);validate(t);assert.ok(lab.objectives.length&&lab.hints.length&&lab.checks.length);for(const c of lab.checks)checkReference(t,c);});
for(const c of cases)test(`${c.id}: scenario contract`,()=>{assert.ok(c.expected.length);if(c.base){const t=structuredClone(topologies[c.base]);for(const a of [...c.initialChanges,...c.actions]){mutate(t,a);validate(t);}}});
test('Lab mode balance and unique scenario IDs',()=>{assert.equal(labs.filter(l=>l.mode==='learning').length,3);assert.equal(labs.filter(l=>l.mode==='troubleshooting').length,2);assert.equal(new Set(cases.map(c=>c.id)).size,14);});
for(const v of vectors)test(`Independent prefix lookup: ${v.destination}`,()=>{const best=routes.filter(r=>network(v.destination,r.prefix)===ipv4(r.network)).sort((a,b)=>b.prefix-a.prefix)[0];assert.equal(best.via,v.expectedVia);});
test('Negative controls: malformed IP, duplicate link, unknown device',()=>{assert.throws(()=>ipv4('256.1.1.1'));const t=structuredClone(topologies.A);t.links.push({...t.links[0],id:'duplicate-port'});assert.throws(()=>validate(t));assert.throws(()=>endpoint(t,{device:'NOT_PRESENT',port:'eth0'}));});
