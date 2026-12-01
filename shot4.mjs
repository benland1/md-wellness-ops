import { chromium } from "/opt/npm-tools/node_modules/playwright/index.mjs";
const B="http://localhost:3111"; const b=await chromium.launch(); const pg=await (await b.newContext({viewport:{width:1440,height:1000}})).newPage();
const errs=[]; pg.on("pageerror",e=>errs.push("PAGEERR "+e.message));
await pg.goto(B+"/admin"); await pg.fill("#au-pw","longpassword1"); await pg.click("button[type=submit]"); await pg.waitForSelector(".board");
// make a confirmed order waiting for a PO
await pg.evaluate(async()=>{const s=await (await fetch("/api/state")).json(); const o=s.orders.find(o=>o.status==="new"); if(o) await fetch("/api/act",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({a:"order.status",id:o.id,status:"confirmed"})});});
await pg.reload(); await pg.waitForSelector(".board");
await pg.click('.side [data-v="purchasing"]'); await pg.waitForTimeout(300); await pg.screenshot({path:"/tmp/w_builder.png"});
await pg.click('table tr.click >> nth=0'); await pg.waitForSelector(".dbody"); await pg.waitForTimeout(300); await pg.screenshot({path:"/tmp/w_po.png"});
await pg.keyboard.press("Escape"); await pg.click('.side [data-v="catalog"]'); await pg.waitForTimeout(300); await pg.screenshot({path:"/tmp/w_catalog.png"});
console.log(errs.join("\n")||"no page errors"); await b.close();
