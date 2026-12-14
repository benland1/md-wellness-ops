import { chromium } from "/opt/npm-tools/node_modules/playwright/index.mjs";
const [key,clink,o2]=process.argv.slice(2);
const B="http://localhost:3111"; const b=await chromium.launch(); const pg=await (await b.newContext({viewport:{width:1440,height:1000}})).newPage();
const errs=[]; pg.on("pageerror",e=>errs.push("PAGEERR "+e.message)); pg.on("console",m=>m.type()==="error"&&errs.push("CON "+m.text()));
await pg.goto(B+"/"+key); await pg.waitForSelector('[data-v="cust"]'); await pg.click('[data-a="tab"][data-v="cust"] >> nth=0'); await pg.waitForSelector(".partner");
await pg.screenshot({path:"/tmp/p_review.png",fullPage:true});
await pg.fill('[id^="pct-"]',"40"); await pg.click('[data-a="pctApply"]'); await pg.waitForTimeout(300); await pg.evaluate(()=>document.querySelector(".rv").scrollIntoView()); await pg.screenshot({path:"/tmp/p_pct.png"});
await pg.click('[data-a="pcNew"]'); await pg.waitForSelector(".pcform"); await pg.evaluate(()=>document.querySelector(".pcform").scrollIntoView()); await pg.screenshot({path:"/tmp/p_new.png"});
await pg.click('[data-a="pcCancel"]');
pg.on("dialog",d=>d.accept()); await pg.click('[data-a="rvRelease"]'); await pg.waitForTimeout(600); await pg.screenshot({path:"/tmp/p_after.png",fullPage:true});
await pg.click('[data-a="tab"][data-v="hist"] >> nth=0'); await pg.waitForTimeout(300); await pg.screenshot({path:"/tmp/p_hist.png"});
// customer view
const c=await b.newPage(); c.on("pageerror",e=>errs.push("CUST "+e.message)); await c.setViewportSize({width:1440,height:1000});
await c.goto(B+clink); await c.waitForSelector(".fam"); await c.screenshot({path:"/tmp/c_shop.png"});
await c.click('[data-a="tab"][data-v="hist"] >> nth=0'); await c.waitForTimeout(300); await c.screenshot({path:"/tmp/c_hist.png"});
const ctext=await c.evaluate(()=>document.body.innerText); console.log("customer page mentions MD Wellness:", /MD Wellness/i.test(ctext), "| partner tab:", /My customers/.test(ctext));
// mobile partner
await pg.setViewportSize({width:390,height:844}); await pg.click('[data-a="tab"][data-v="cust"] >> nth=0'); await pg.waitForTimeout(300); await pg.screenshot({path:"/tmp/p_mobile.png",fullPage:true});
// admin
const a=await b.newPage(); a.on("pageerror",e=>errs.push("ADMIN "+e.message)); await a.setViewportSize({width:1440,height:1000});
await a.goto(B+"/admin"); await a.fill('input[type="password"]',"longpassword1"); await a.keyboard.press("Enter"); await a.waitForTimeout(800);
await a.screenshot({path:"/tmp/a_over.png"});
await a.click('[data-a="nav"][data-v="orders"] >> nth=0'); await a.waitForTimeout(400); await a.screenshot({path:"/tmp/a_orders.png"});
await a.click(`tr:has-text("${o2}")`); await a.waitForTimeout(500); await a.screenshot({path:"/tmp/a_drawer.png"});
await a.click('[data-a="doc"][data-kind="slip"]').catch(e=>errs.push("noslip "+e.message.slice(0,80))); await a.waitForTimeout(500); await a.screenshot({path:"/tmp/a_slip.png"});
await a.keyboard.press("Escape"); await a.waitForTimeout(200); await a.keyboard.press("Escape");
await a.click('[data-a="nav"][data-v="accounts"] >> nth=0'); await a.waitForTimeout(400); await a.screenshot({path:"/tmp/a_accts.png"});
await a.click('tr:has-text("Summit")'); await a.waitForTimeout(500); await a.screenshot({path:"/tmp/a_acct.png"});
console.log(errs.join("\n")||"no errors"); await b.close();
