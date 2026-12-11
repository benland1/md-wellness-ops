const B="http://localhost:3111"; let cookie="";
const J=async(p,d,noauth)=>{const r=await fetch(B+p,{method:d?"POST":"GET",headers:{"content-type":"application/json",...(cookie&&!noauth?{cookie}:{})},body:d?JSON.stringify(d):undefined});const sc=r.headers.get("set-cookie");if(sc)cookie=sc.split(";")[0];return {s:r.status,j:await r.json()}};
const ok=(c,m)=>{console.log((c?"PASS ":"FAIL ")+m); if(!c)process.exitCode=1};
await J("/api/login",{password:"longpassword1"});
let D=(await J("/api/state")).j;
let r=await J("/api/act",{a:"account.save",acct:{company:"Partner Sixty",name:"P",email:"p60@x.test",type:"partner",discount:60,shipTo:{line1:"1",city:"x"}}}); D=r.j;
const a=D.accounts.find(x=>x.company==="Partner Sixty"), key=a.slug+"-"+a.code;
const pub=(await J("/api/p/"+key,null,true)).j;
let flat=0,bad=0,belowFloor=0,overList=0;
eval((await import("fs")).readFileSync("src/pricing.js","utf8").replace(/^const /gm,"globalThis.").replace(/^function (\w+)/gm,"globalThis.$1 = function $1"));
for(const x of pub.products){const p=D.products.find(q=>q.id===x.id);
  for(let i=0;i<6;i++){ if(x.p[i]<=x.p[i+1]) flat++; }
  x.p.forEach((v,i)=>{ const si=sellInfo(p,i,60,D.settings); if(v<si.price-0.001) belowFloor++; if(v>p.w[i]+0.001) overList++; });
  const raw=SELL_TIERS.map((_,i)=>sellInfo(p,i,60,D.settings).price); if(raw[3]!==x.p[3]||raw[6]!==x.p[6]) bad++; }
ok(flat===0,"no flat or rising tiers at 60% off (count "+flat+")");
ok(belowFloor===0,"no price below the floor-protected price");
ok(overList===0,"no price above the undiscounted list price");
ok(bad===0,"250+ and 5,000+ unchanged by the ladder");
const sx=pub.products.find(p=>p.id==="o27")||pub.products.find(p=>/Semax – 10mg/.test(p.n)&&/Oral/.test(p.f));
console.log("   Semax oral 10mg @60%:", sx.p.join(" / "));
// order uses ladder
const o=await J("/api/p/"+key+"/order",{items:[{pid:sx.id,qty:5}],shipTo:{line1:"1",city:"x"}},true); ok(Math.abs(o.j.total-sx.p[0]*5)<0.001,"order at 5 units charged ladder price "+sx.p[0]);
// step 0 = old behaviour
D=(await J("/api/act",{a:"settings.save",s:{...D.settings,step:0}})).j; const p0=(await J("/api/p/"+key,null,true)).j.products.find(p=>p.id===sx.id).p; ok(p0[0]===p0[2],"step 0 restores flat floor tiers");
D=(await J("/api/act",{a:"settings.save",s:{...D.settings,step:3}})).j; ok(D.settings.step===3,"step back to 3%");
// no discount: list untouched
const wp=(await J("/api/p/wholesale",null,true)).j; let changed=0; wp.products.forEach(x=>{const p=D.products.find(q=>q.id===x.id); x.p.forEach((v,i)=>{ if(Math.abs(v-p.w[i])>0.001) changed++; })}); ok(changed===0,"public list prices unchanged");
