const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=require('node:path').join(__dirname,'..');
const lock=JSON.parse(fs.readFileSync(root+'/carlinops-modules.lock.json'));
const pinned=lock.modules.M001;
for(const [f,hash] of [[pinned.adapter.path,pinned.adapter.sha256],['carlinops-modules/0.1.0/diagnostics.mjs',pinned.files['diagnostics.mjs']]])assert.equal(crypto.createHash('sha256').update(fs.readFileSync(root+'/'+f)).digest('hex'),hash);
const events=[],c=vm.createContext({window:{}});
vm.runInContext(fs.readFileSync(root+'/js/diagnostic-signals.js','utf8'),c);
assert.equal(c.recordCameraDiagnostic('NotAllowedError'),false);
c.window.RCDebug={capture:(...e)=>{events.push(e);return true}};
for(const [name,code] of Object.entries({PolicyBlockedError:'permission_denied',NotAllowedError:'permission_denied',SecurityError:'permission_denied',NotFoundError:'missing_capability',NotSupportedError:'missing_capability',OverconstrainedError:'missing_capability',ConstraintNotSatisfiedError:'missing_capability',NotReadableError:'unexpected_failure',AbortError:'unexpected_failure',TimeoutError:'timeout','private token or child data':'unexpected_failure'})){
  assert.equal(c.recordCameraDiagnostic(name),true);
  assert.deepEqual(events.pop(),['compatibility',code,'interaction','medium']);
}
const html=fs.readFileSync(root+'/index.html','utf8');
assert(html.indexOf(pinned.adapter.path)<html.indexOf('js/main.js'));assert(html.includes('data-app="raisedcurious-wiggle-world"'));assert(html.includes('data-release="2.3.1"'));assert(!html.includes('?v=2.3.0'));
const main=fs.readFileSync(root+'/js/main.js','utf8');assert(main.includes('recordCameraDiagnostic(name)'));assert(main.includes("recordCameraDiagnostic('NotReadableError')"));assert(!main.includes('capture(err'));
console.log('PASS: pinned bytes, inactive no-op, 11 camera failure classifications, no raw errors, integration');
