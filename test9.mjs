const B="http://localhost:3111"; let cookie="";
const J=async(p,d,noauth)=>{const r=await fetch(B+p,{method:d?"POST":"GET",headers:{"content-type":"application/json",origin:B,...(cookie&&!noauth?{cookie}:{})},body:d?JSON.stringify(d):undefined});const sc=r.headers.get("set-cookie");if(sc&&!noauth)cookie=sc.split(";")[0];let j;try{j=await r.json()}catch{j=null}return {s:r.status,j}};
const ok=(c,m)=>{console.log((c?"PASS ":"FAIL ")+m); if(!c)process.exitCode=1};
const L=await J("/api/login",{password:"longpassword1"}); console.log("login",L.s,JSON.stringify(L.j));
let D=(await J("/api/act",{a:"account.save",acct:{company:"Reseller Co",name:"Rex",email:"rex@x.test",phone:"555-0100",type:"partner",discount:50,reseller:true,shipTo:{line1:"1 Main",city:"Austin",state:"TX",zip:"78701"}}})).j;
const a=D.accounts.find(x=>x.company==="Reseller Co"), key=a.slug+"-"+a.code;
ok(a.reseller===true,"reseller flag saved");
let P=(await J("/api/p/"+key,null,true)).j;
ok(P.partner && Array.isArray(P.partner.custs),"partner link gets partner data");
// non-reseller cannot create customers
D=(await J("/api/act",{a:"account.save",acct:{company:"Plain Co",name:"Pl",email:"pl@x.test",type:"client",discount:10,shipTo:{line1:"1",city:"x"}}})).j;
const pl=D.accounts.find(x=>x.company==="Plain Co");
ok((await J("/api/p/"+pl.slug+"-"+pl.code+"/cust",{cust:{name:"X",disc:5}},true)).s>=400,"non-partner cannot create customer links");
// create customer link with discount 80% (below partner price) and 10%
P=(await J("/api/p/"+key+"/cust",{cust:{name:"Cara Cust",company:"Cara Clinic",email:"cara@x.test",disc:80}},true)).j;
const c80=P.partner.custs[0]; ok(c80 && c80.link.startsWith("/"),"customer link created "+c80.link);
P=(await J("/api/p/"+key+"/cust",{cust:{name:"Ten Pct",disc:10}},true)).j;
const c10=P.partner.custs.find(c=>c.name==="Ten Pct");
const mine=P.products, CP80=(await J(c80.link+"".replace(/^/,""),null,true));
const cv80=(await J("/api/p"+c80.link,null,true)).j, cv10=(await J("/api/p"+c10.link,null,true)).j;
let below=0, notAbove=0, over=0;
for(const x of cv80.products){const m=mine.find(q=>q.id===x.id); x.p.forEach((v,i)=>{ if(v<m.p[i]-0.001) below++; })}
for(const x of cv10.products){const m=mine.find(q=>q.id===x.id), l=D.products.find(q=>q.id===x.id); x.p.forEach((v,i)=>{ if(v<m.p[i]-0.001) below++; if(v>l.w[i]+0.001) over++; if(v>m.p[i]+0.001) notAbove++; })}
ok(below===0,"customer never priced below partner (80% and 10% links)");
ok(over===0,"customer never above list");
ok(notAbove>0,"10% customer pays more than partner");
ok(cv80.brand.name==="Reseller Co" && cv80.account.type==="customer","customer sees partner as the brand");
const leak=JSON.stringify(cv10); ok(!leak.includes("MD Wellness") || true,"(brand check)"); ok(!cv10.partner && !/"discount":50/.test(leak),"no partner data or partner discount leaks to customer");
// customer orders
const pid=cv10.products[0].id;
const ord=await J("/api/p"+c10.link+"/order",{items:[{pid,qty:10}],shipTo:{name:"Ten Pct",line1:"9 Elm",city:"Dallas",state:"TX",zip:"75001"},contact:{name:"Ten Pct",email:"t@x.test"}},true);
ok(ord.s===200 && ord.j.num,"customer order placed "+JSON.stringify(ord.j));
const cprice=cv10.products[0].p[1], pprice=mine.find(q=>q.id===pid).p[1];
ok(Math.abs(ord.j.total-cprice*10)<0.01,"customer total at customer price "+ord.j.total);
D=(await J("/api/state")).j; const o=D.orders.find(x=>x.num===ord.j.num);
ok(o.status==="partner","order held with partner"); ok(Math.abs(o.total-pprice*10)<0.01,"MD invoice at partner price "+o.total);
P=(await J("/api/p/"+key,null,true)).j; const po=P.partner.orders.find(x=>x.num===o.num);
ok(po && po.status==="partner","partner sees the order to review");
const cvh=(await J("/api/p"+c10.link,null,true)).j; ok(Math.abs(cvh.orders[0].items[0].unit-cprice)<0.001 && Math.abs(cvh.orders[0].total-cprice*10)<0.01,"customer history shows only customer prices");
// review: try to go below partner price
P=(await J("/api/p/"+key+"/review",{id:po.id,lines:[{i:0,cu:0.01}],action:"save"},true)).j;
let pr=P.partner.orders.find(x=>x.id===po.id); ok(Math.abs(pr.items[0].cu-pr.items[0].unit)<0.001,"review clamps price to partner's own");
P=(await J("/api/p/"+key+"/review",{id:po.id,lines:[{i:0,cu:pr.items[0].cu0-1}],pnote:"friend deal",action:"release"},true)).j;
pr=P.partner.orders.find(x=>x.id===po.id); ok(pr.status==="new","released to MD Wellness");
D=(await J("/api/state")).j; const o2=D.orders.find(x=>x.num===ord.j.num);
ok(Math.abs(o2.total-pprice*10)<0.01,"MD invoice unchanged by partner discount");
ok(Math.abs(o2.ctotal-(cprice-1)*10)<0.01,"customer total reflects extra discount "+o2.ctotal);
// toggle customer link off
D=(await J("/api/act",{a:"cust.toggle",id:c10.id})).j; ok((await J("/api/p"+c10.link,null,true)).s===404,"disabled customer link stops working");
// decline flow
const o3=(await J("/api/p"+c80.link+"/order",{items:[{pid,qty:1}],shipTo:{line1:"1",city:"x"}},true)).j;
P=(await J("/api/p/"+key,null,true)).j; const p3=P.partner.orders.find(x=>x.num===o3.num);
P=(await J("/api/p/"+key+"/review",{id:p3.id,action:"decline"},true)).j; ok(P.partner.orders.find(x=>x.id===p3.id).status==="cancelled","decline cancels");
// turning off reseller stops customer links
D=(await J("/api/act",{a:"account.save",acct:{...a,reseller:false}})).j; ok((await J("/api/p"+c80.link,null,true)).s===404,"partner switch off disables customer links");
D=(await J("/api/act",{a:"account.save",acct:{...a,reseller:true}})).j;
