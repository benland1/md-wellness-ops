const B="http://localhost:3111"; let cookie="";
const J=async(p,d,na)=>{const r=await fetch(B+p,{method:d?"POST":"GET",headers:{"content-type":"application/json",origin:B,...(cookie&&!na?{cookie}:{})},body:d?JSON.stringify(d):undefined});const sc=r.headers.get("set-cookie");if(sc&&!na)cookie=sc.split(";")[0];return {s:r.status,j:await r.json()}};
const ok=(c,m)=>{console.log((c?"PASS ":"FAIL ")+m); if(!c)process.exitCode=1};
const mode=process.argv[2];
await J("/api/login",{password:"longpassword1"});
let D=(await J("/api/state")).j;
if(mode==="seed"){
  const mk=async(co,addr)=>{D=(await J("/api/act",{a:"account.save",acct:{company:co,name:"Ben",email:co.slice(0,3)+"@x.test",phone:"555-0111",type:"client",discount:20,shipTo:addr}})).j; return D.accounts.find(a=>a.company===co);};
  const my=await mk("Mycelium Enterprises",{name:"Mycelium Enterprises",line1:"11580 Seaboard Circle",city:"Stanton",state:"CA",zip:"90680-3407"});
  const ot=await mk("Other Clinic",{name:"Other Clinic",line1:"1 Bay St",city:"Boston",state:"MA",zip:"02101"});
  const order=async(a)=>{const cr=await J("/api/act",{a:"order.create",accountId:a.id,items:[{pid:D.products[0].id,qty:10}],shipTo:a.shipTo}); if(cr.s!==200)console.log("create",cr.j); D=cr.j; const o=D.orders[0]; const st=await J("/api/act",{a:"order.status",id:o.id,status:"confirmed"}); if(st.s!==200)console.log(st.j); else D=st.j; return o;};
  const o1=await order(my), o2=await order(ot), o3=await order(my);
  D=(await J("/api/act",{a:"po.create",orderIds:[o1.id]})).j; let p=D.pos[0];
  ok(p.shipTo.drop && p.shipTo.line1==="11580 Seaboard Circle" && p.shipTo.attn==="Ben","single-order PO drop-ships to client: "+JSON.stringify(p.shipTo));
  D=(await J("/api/act",{a:"po.status",id:p.id,status:"sent"})).j;
  const pub=await J(`/api/m/${p.token}`,null,true);
  ok(JSON.stringify(pub.j||{}).includes("Seaboard"),"manufacturer page data has client address");
  D=(await J("/api/act",{a:"po.create",orderIds:[o2.id,o3.id]})).j; p=D.pos[0];
  ok(!p.shipTo.drop && p.shipTo.line1===D.settings.company.line1,"mixed destinations default to MD Wellness");
  D=(await J("/api/act",{a:"po.update",id:p.id,patch:{shipTo:{name:"Other Clinic",line1:"1 Bay St",city:"Boston",state:"MA",zip:"02101",drop:true}}})).j;
  ok(D.pos[0].shipTo.city==="Boston","ship-to editable");
  // simulate legacy draft PO for migration
  D=(await J("/api/act",{a:"po.create",orderIds:[(await order(my)).id]})).j;
  console.log("LEGACY",D.pos[0].id);
} else {
  const p=D.pos.find(x=>x.id===mode); ok(p.shipTo.drop && p.shipTo.line1==="11580 Seaboard Circle","migration fixed legacy draft PO");
}
