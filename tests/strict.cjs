const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const root=require('node:path').join(__dirname,'..');
for(const [w,h] of [[390,844],[1280,720]]){
  const gradient={addColorStop(){}};
  const ctx=new Proxy({}, {get(o,k){if(k in o)return o[k]; if(k==='createLinearGradient')return ()=>gradient;
    return (...a)=>{if(k==='fillText')assert.equal(typeof a[0],'string');for(const n of a)if(typeof n==='number')assert(Number.isFinite(n),k+' non-finite');};}});
  const c=vm.createContext({window:{innerWidth:w,innerHeight:h,devicePixelRatio:1,matchMedia:()=>({matches:false}),addEventListener(){}},document:{getElementById:()=>({getContext:()=>ctx,style:{}})},Motion:{points:[],energy:0,nearest:()=>null},Sound:new Proxy({},{get:()=>()=>{}}),Pose:{failed:false,ptsGet:(pts,n)=>pts[n],people:new Map()},console});
  for(const f of ['util','avatars','scenes'])vm.runInContext(fs.readFileSync(root+'/js/'+f+'.js','utf8'),c);
  vm.runInContext(`
  const x=W/2,y=H/2,u=Math.min(W*.2,100),p=(dx,dy)=>({x:x+dx*u,y:y+dy*u});
  const rig={t:1,u,head:p(0,-.9),chest:p(0,0),pelvis:p(0,1),LS:p(-.5,0),RS:p(.5,0),LH:p(-.4,1),RH:p(.4,1),LE:p(-.8,.5),RE:p(.8,.5),LW:p(-1,0),RW:p(1,0),LK:p(-.4,1.6),RK:p(.4,1.6),LA:p(-.4,2),RA:p(.4,2)};
  for(const name of ['Stick','Smiley','Diver','Astronaut','Monkey','Dino','Penguin','Beekeeper'])Avatars['draw'+name](ctx,rig,{});
  Pose.failed=true; Avatars.drawBlob(ctx,1,.016,W,H); Pose.failed=false;
  for(const Scene of [Ocean,Space,Jungle,Dinos,Snow,Bees]){ const s=new Scene();s.enter(); for(let i=0;i<300;i++){ s.update(1/60);updateParticles(1/60); } }
  `,c);
}
console.log('PASS: strict canvas, all avatar kinds and all six scenes for 300 frames at 390×844 and 1280×720');
