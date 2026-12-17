const parts = location.pathname.split("/").filter(Boolean), MODE = parts[0] === "po" ? "po" : "order", TOKEN = (parts[0] === "po" || parts[0] === "o" ? parts[1] : parts[0]) || "";
let P = null, M = null;
const S = { pc: null, rv: {}, tab: "shop", q: "", f: "All", cat: "All", stk: false, fd: { goal: "", fmt: "Any", size: 2 }, gq: "", gopen: {}, cart: {}, open: {}, inv: {}, all: {}, iq: "", if: "All", is: "All", done: null, busy: false, form: null };
const app = () => $("#app");
const top = (sub, right) => h`<header class="ptop"><div class="brand"><b>${(P || M).brand.name}</b><span class="eyebrow">${sub}</span></div><div class="row">${right || ""}</div></header>`;
const fail = (msg) => { app().innerHTML = h`<div class="pwrap"><div class="card empty" style="margin-top:80px"><h2>Link not available</h2><p class="dim" style="margin-top:8px">${msg}</p></div></div>`.s; };

// ---------- inventory & documents ----------
const docHref = (d, dl) => (d.id ? (dl ? "https://drive.google.com/uc?export=download&id=" : "https://drive.google.com/file/d/") + d.id + (dl ? "" : "/view") : d.u);
const expState = (e) => { const m = /^(\d{1,2})\/(\d{4})$/.exec(e || ""); if (!m) return ""; const v = +m[2] * 12 + (+m[1] - 1), n = new Date(), cur = n.getFullYear() * 12 + n.getMonth(); return v < cur ? "expired" : v - cur <= 3 ? "soon" : ""; };
const stockBadge = (inv) => (!inv ? "" : inv.q <= 0 ? h`<span class="stk out">Out of stock</span>` : inv.q < 50 ? h`<span class="stk low">${int(inv.q)} in stock · low</span>` : h`<span class="stk in">${int(inv.q)} in stock</span>`);
const stockState = (inv) => (!inv ? "none" : inv.q <= 0 ? "out" : inv.q < 50 ? "low" : "in");
const docLabel = (kind, d) => kind + (d.l && !/safety data sheet|^coa$/i.test(d.l) ? " · " + d.l : "");
function docBtns(d) {
  const all = [...d.sds.map((x) => ["SDS", x]), ...d.ins.map((x) => ["Product insert", x]), ...d.stab.map((x) => ["Stability report", x])];
  return all.length ? h`<div class="docs">${all.map(([k, x]) => h`<span class="doc"><a href="${docHref(x, true)}" target="_blank" rel="noopener" title="Download">⤓ ${docLabel(k, x)}</a><a class="docv" href="${docHref(x)}" target="_blank" rel="noopener">view</a></span>`)}</div>` : h`<p class="faint sm">No documents on file yet.</p>`;
}
function invPanel(key, inv) {
  return h`<div class="invp">${inv.v.map((v, vi) => {
    const lots = v.lots.slice().sort((a, b) => (a.exp.slice(3) + a.exp.slice(0, 2)).localeCompare(b.exp.slice(3) + b.exp.slice(0, 2)));
    const live = lots.filter((l) => l.qty > 0), dead = lots.length - live.length, show = S.all[key + vi] ? lots : live;
    return h`<div class="invv"><div class="row between wrap"><b>${v.d}</b><span>${stockBadge({ q: v.q })}</span></div>
    ${show.length ? h`<table class="lots"><thead><tr><th>Lot</th><th>Made</th><th>Expires</th><th class="right">Qty</th><th>COA</th></tr></thead><tbody>${show.map((l) => { const x = expState(l.exp); return h`<tr class="${l.qty ? "" : "dead"}"><td class="mono">${l.code}</td><td class="dim">${l.mfg}</td><td class="nowrap">${l.exp}${x === "expired" ? h` <span class="xtag bad">expired</span>` : x === "soon" ? h` <span class="xtag soon">expires soon</span>` : ""}</td><td class="right num">${int(l.qty)}</td><td>${l.coa ? h`<a href="${docHref(l.coa, true)}" target="_blank" rel="noopener">⤓ COA</a> <a class="docv" href="${docHref(l.coa)}" target="_blank" rel="noopener">view</a>` : h`<span class="faint">—</span>`}</td></tr>`; })}</tbody></table>` : h`<p class="faint sm">No lots currently in stock.</p>`}
    ${dead ? h`<button class="lnk faint sm" data-a="allLots" data-id="${key + vi}">${S.all[key + vi] ? "Hide" : "Show"} ${dead} depleted lot${dead === 1 ? "" : "s"}</button>` : ""}</div>`;
  })}<div class="eyebrow" style="margin-top:12px">Documents</div>${docBtns(inv.d)}</div>`;
}
function invEntries() {
  const out = [], seen = {};
  P.products.filter((p) => p.inv).forEach((p) => {
    const sig = p.inv.v.map((v) => v.d + v.lots.map((l) => l.code).join()).join("|") + p.n;
    if (seen[sig]) { seen[sig].forms.push(p.f); seen[sig].ids.push(p.id); return; }
    const e = { key: "c" + p.id, name: p.n, forms: [p.f], ids: [p.id], inv: p.inv, from: p.p[6] };
    seen[sig] = e; out.push(e);
  });
  (P.invExtra || []).forEach((x, i) => out.push({ key: "x" + i, name: x.name + " – " + x.dose, forms: [x.form], ids: [], inv: x.inv }));
  return out.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
}
const formOf = (f) => (/vial/i.test(f) ? "Vials" : /cap/i.test(f) ? "Capsules" : "Sprays");
function invView() {
  const q = S.iq.toLowerCase(), all = invEntries();
  const list = all.filter((e) => (S.if === "All" || e.forms.some((f) => formOf(f) === S.if)) && (S.is === "All" || stockState(e.inv) === S.is) && (!q || (e.name + " " + e.forms.join(" ") + " " + e.inv.v.flatMap((v) => v.lots.map((l) => l.code)).join(" ")).toLowerCase().includes(q)));
  return h`<p class="faint sm tiernote">${P.invNote ? h`<b class="gold">${P.invNote}</b> ` : ""}Live from our manufacturer${P.invAt ? " · updated " + new Date(P.invAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""}. Download the SDS, product insert, stability report and each lot's certificate of analysis (COA).</p>
  <div class="row wrap tools"><div class="row wrap"><div class="chips">${["All", "Vials", "Sprays", "Capsules"].map((f) => h`<button class="chip ${S.if === f ? "on" : ""}" data-a="if" data-v="${f}">${f}</button>`)}</div><div class="chips">${[["All", "Any stock"], ["in", "In stock"], ["low", "Low"], ["out", "Out"]].map(([k, l]) => h`<button class="chip ${S.is === k ? "on" : ""}" data-a="is" data-v="${k}">${l}</button>`)}</div></div><input id="iq" class="search" placeholder="Search product or lot number…" value="${S.iq}"></div>
  <p class="faint sm">${list.length} of ${all.length} products</p>
  <div class="plist">${list.map((e) => h`<div class="irow ${S.inv[e.key] ? "open" : ""}"><button class="ihead" data-a="inv" data-id="${e.key}" aria-expanded="${S.inv[e.key] ? "true" : "false"}"><span class="grow"><span class="pn">${e.name}</span><span class="faint sm"> ${e.forms.join(" · ")}${e.inv.v.length > 1 ? " · " + e.inv.v.length + " variants" : ""}</span></span>${e.ids.length ? h`<span class="faint sm nowrap">from <b class="num">${money(e.from)}</b></span>` : h`<span class="faint sm nowrap">pricing on request</span>`}${stockBadge(e.inv)}<span class="chev">${S.inv[e.key] ? "−" : "+"}</span></button>
  ${S.inv[e.key] ? h`${invPanel(e.key, e.inv)}${e.ids.length ? h`<div class="row" style="padding:0 16px 14px"><button class="btn sm pri" data-a="orderThis" data-v="${e.name.split(" – ")[0]}">Order this product</button>${e.forms.some((f) => /spray/i.test(f)) && e.forms.length > 1 ? h`<span class="faint sm">Nasal and oral sprays share the same stock.</span>` : ""}</div>` : h`<p class="faint sm" style="padding:0 16px 14px">Not on our standard price list — contact us for pricing.</p>`}` : ""}</div>`)}${list.length ? "" : h`<div class="empty">No products match.</div>`}</div>`;
}

// ---------- order portal ----------
const price = (p, qty) => p.p[tierIdx(Math.max(1, qty), P.tiers)];
function calc() {
  let sub = 0, setup = 0, units = 0;
  const lines = Object.keys(S.cart).map((id) => { const l = S.cart[id], p = P.products.find((x) => x.id === id), k = P.pack[l.pkg], unit = price(p, l.qty), su = k.setup && !(k.waive && l.qty >= k.waive) ? k.setup : 0; sub += (unit + k.per) * l.qty; setup += su; units += l.qty; return { id, p, l, k, unit, su, tot: (unit + k.per) * l.qty }; });
  return { lines, sub, setup, units, total: sub + setup };
}
function keep() { const f = {}; $$("[data-f]").forEach((e) => (f[e.dataset.f] = e.value)); S.form = { ...(S.form || {}), ...f }; }
const fv = (k, d) => (S.form && S.form[k] != null ? S.form[k] : d || "");
const fin = (k, label, d, attrs) => h`<label class="f"><span>${label}</span><input data-f="${k}" id="f-${k}" value="${fv(k, d)}" ${raw(attrs || "")}></label>`;
// ---------- families & product rows ----------
const G = () => P.guide || { cats: {}, fam: {}, capCat: {}, pack: P.pack };
let FAMS = null;
const famsAll = () => (FAMS = FAMS || buildFamilies(P.products, G().capCat));
const fmtOk = (p) => S.f === "All" || fmtGroup(p.f) === S.f;
const stkOk = (p) => !S.stk || (p.inv && p.inv.q > 0);
function shopFamilies() {
  const q = S.q.trim().toLowerCase();
  return famsAll().map((f) => {
    const famHit = !q || (f.name + " " + f.cat + " " + (G().fam[f.key] || "")).toLowerCase().includes(q);
    const items = f.items.filter((p) => fmtOk(p) && stkOk(p) && (famHit || (p.n + " " + p.f).toLowerCase().includes(q)));
    return items.length ? { ...f, items } : null;
  }).filter(Boolean);
}
function variantRow(p, sizeTi) {
  const l = S.cart[p.id], qty = l ? l.qty : 0, ti = tierIdx(Math.max(1, qty), P.tiers), showTi = sizeTi != null && !qty ? sizeTi : ti;
  return h`<div class="prow ${qty ? "in" : ""}"><div class="grow"><div class="vname"><span class="fpill f-${fmtShort(p.f).split(" ")[0].toLowerCase()}">${fmtShort(p.f)}</span><b>${famStrength(p.n)}</b>${p.inv ? stockBadge(p.inv) : ""}</div><div class="faint sm vlinks"><button class="lnk" data-a="breaks" data-id="${p.id}">${S.open[p.id] ? "hide price breaks" : "price breaks"}</button>${p.inv ? h` · <button class="lnk" data-a="inv" data-id="${"s" + p.id}">${S.inv["s" + p.id] ? "hide lots & documents" : "lots & documents"}</button>` : ""}</div>${S.open[p.id] || qty ? h`<div class="breaks">${P.tiers.map((t, i) => h`<span class="${qty && i === ti ? "on" : ""}"><i>${int(t)}+</i><b class="num">${money(p.p[i])}</b></span>`)}</div>` : ""}</div><div class="pp"><div class="num pu">${money(p.p[showTi])}</div><div class="faint sm">${qty ? "per unit" : sizeTi != null ? "each at " + int(P.tiers[sizeTi]) + "+" : "from " + money(p.p[6])}</div></div><input class="qty num" type="number" min="0" inputmode="numeric" placeholder="${sizeTi != null ? int(P.tiers[sizeTi]) : "Qty"}" data-qty="${p.id}" value="${qty || ""}" aria-label="Quantity for ${p.n}">${S.inv["s" + p.id] ? invPanel("s" + p.id, p.inv) : ""}</div>`;
}
const famCard = (f) => h`<div class="fam"><div class="famh"><div class="grow"><div class="famname">${f.name}</div>${G().fam[f.key] ? h`<p class="faint sm">${G().fam[f.key]}</p>` : ""}</div><button class="lnk sm nowrap" data-a="learnFam" data-k="${f.key}">Learn more</button></div><div class="vars">${f.items.map((p) => variantRow(p))}</div></div>`;

// ---------- partner: my customers ----------
const rvGet = (o, i) => { const d = S.rv[o.id]; return d && d[i] != null ? d[i] : o.items[i].cu; };
function rvTotals(o) { let cust = 0, mine = 0; o.items.forEach((it, i) => { const cu = Math.max(it.unit, Number(rvGet(o, i)) || 0); cust += (cu + it.per) * it.qty; mine += (it.unit + it.per) * it.qty; }); cust += o.setup; mine += o.setup; return { cust, mine, margin: cust - mine }; }
function custForm() {
  const c = S.pc, sh = c.shipTo || {}, ex = P.products.find((p) => /semaglutide – 10mg/i.test(p.n)) || P.products[0];
  const d = Math.min(90, Math.max(0, Number(c.disc) || 0)), exList = ex ? ex.p : null;
  return h`<div class="card stack pcform"><div class="row between wrap"><h3>${c.id ? "Edit customer link" : "New customer link"}</h3><button class="btn ghost sm" data-a="pcCancel">Cancel</button></div>
  <div class="grid g2">${fin2("pc-company", "Company", c.company)}${fin2("pc-name", "Contact name", c.name)}${fin2("pc-email", "Email", c.email, 'type="email"')}${fin2("pc-phone", "Phone", c.phone)}</div>
  <div class="grid g2"><label class="f"><span>Their discount off list price %</span><input id="pc-disc" type="number" min="0" max="90" step="0.5" value="${c.disc || ""}" placeholder="0"></label><p class="faint sm" style="align-self:end">They can never pay less than your own price. If the discount you enter would go below it, they pay your price for that tier.</p></div>
  <div class="eyebrow">Default ship-to (optional — they can change it when ordering)</div>${fin2("pc-sname", "Recipient", sh.name)}<div class="grid g2">${fin2("pc-line1", "Address", sh.line1)}${fin2("pc-line2", "Suite / unit", sh.line2)}</div><div class="grid g3">${fin2("pc-city", "City", sh.city)}${fin2("pc-state", "State", sh.state)}${fin2("pc-zip", "ZIP", sh.zip)}</div>
  <div class="row" style="justify-content:flex-end"><button class="btn pri" data-a="pcSave">${c.id ? "Save changes" : "Create link"}</button></div></div>`;
}
const fin2 = (id, label, v, attrs) => h`<label class="f"><span>${label}</span><input id="${id}" value="${v || ""}" ${raw(attrs || "")}></label>`;
function partnerView() {
  const pd = P.partner || { custs: [], orders: [] }, pend = pd.orders.filter((o) => o.status === "partner"), done = pd.orders.filter((o) => o.status !== "partner"), base = location.origin;
  return h`<div class="partner">
  <p class="dim lead">Share a link with your own customers. They see their own prices (never below yours), their orders come to you first, and you can give them an extra discount before releasing the order to ${P.brand.name}. Orders ship straight to your customer with your company name on the packing slip, and are billed to you at your price.</p>
  <div class="sec2"><h2>Orders waiting for your review ${pend.length ? h`<span class="cnt num">${pend.length}</span>` : ""}</h2></div>
  ${pend.length ? pend.map((o) => { const t = rvTotals(o); return h`<div class="card rv"><div class="row between wrap"><div><span class="eyebrow">${dty(o.created)} · ${o.num}</span><h3>${o.cust.company || o.cust.name}</h3><p class="faint sm">${[o.cust.company ? o.cust.name : "", o.cust.email, o.cust.phone].filter(Boolean).join(" · ")}</p></div><div class="faint sm right">Ships to<br>${addrLines(o.shipTo).map((l) => h`${l}<br>`)}</div></div>
    ${o.notes ? h`<p class="dim sm">Customer note: ${o.notes}</p>` : ""}
    <table class="lines rvt"><thead><tr><th>Product</th><th class="right">Qty</th><th class="right">Your price</th><th class="right">Customer price</th><th class="right">Your margin</th></tr></thead><tbody>${o.items.map((it, i) => { const cu = Number(rvGet(o, i)) || 0, low = cu < it.unit - 1e-9; return h`<tr><td>${it.n}<div class="faint sm">${it.f} · ${P.pack[it.pkg].name}</div></td><td class="right num">${int(it.qty)}</td><td class="right num dim">${money(it.unit + it.per)}</td><td class="right"><input class="qty num ${low ? "badin" : ""}" type="number" step="0.01" min="${it.unit}" data-cu="${o.id}|${i}" value="${cu.toFixed(2)}">${it.per ? h`<div class="faint sm">+ ${money(it.per)} packaging</div>` : ""}${low ? h`<div class="bad sm">min ${money(it.unit)}</div>` : cu < it.cu0 - 1e-9 ? h`<div class="gold sm">was ${money(it.cu0)}</div>` : ""}</td><td class="right num ${low ? "bad" : ""}">${money((Math.max(it.unit, cu) - it.unit) * it.qty)}</td></tr>`; })}</tbody></table>
    <div class="row between wrap rvfoot"><div class="row wrap"><label class="row sm dim">Extra discount % <input id="pct-${o.id}" class="qty num" type="number" min="0" max="90" step="0.5" placeholder="0" value="${(S.pct || {})[o.id] || ""}"></label><button class="btn sm" data-a="pctApply" data-id="${o.id}">Apply to all lines</button></div>
    <div class="rvsum"><div><span>Customer pays you</span><b class="num">${money(t.cust)}</b></div><div><span>You pay ${P.brand.name}</span><span class="num">${money(t.mine)}</span></div><div class="g"><span>Your margin</span><b class="num">${money(t.margin)}</b></div><p class="faint sm">Shipping is added by ${P.brand.name} when the order is confirmed.</p></div></div>
    <label class="f"><span>Note to ${P.brand.name} (optional)</span><textarea id="pn-${o.id}" rows="2">${o.pnote || ""}</textarea></label>
    <div class="row wrap" style="justify-content:flex-end"><button class="btn ghost sm danger" data-a="rvDecline" data-id="${o.id}">Decline</button><button class="btn sm" data-a="rvSave" data-id="${o.id}">Save prices</button><button class="btn pri" data-a="rvRelease" data-id="${o.id}">Release to ${P.brand.name}</button></div></div>`; }) : h`<div class="card empty">No customer orders are waiting. When a customer orders through one of your links it shows up here.</div>`}
  <div class="sec2 row between wrap"><h2>Your customer links</h2>${S.pc ? "" : h`<button class="btn pri" data-a="pcNew">New customer link</button>`}</div>
  ${S.pc ? custForm() : ""}
  ${pd.custs.length ? h`<div class="tablewrap"><table><thead><tr><th>Customer</th><th class="right">Discount</th><th class="right">Orders</th><th>Link</th><th></th></tr></thead><tbody>${pd.custs.map((c) => h`<tr class="${c.active ? "" : "off"}"><td><b>${c.company || c.name}</b><div class="faint sm">${[c.company ? c.name : "", c.email].filter(Boolean).join(" · ")}</div></td><td class="right num">${c.disc ? c.disc + "% off list" : "list price"}</td><td class="right num">${c.orders}</td><td>${c.active ? h`<button class="btn sm pri" data-a="copyLink" data-v="${base + c.link}">Copy link</button>` : h`<span class="faint sm">turned off</span>`}</td><td class="nowrap"><button class="btn sm ghost" data-a="pcEdit" data-id="${c.id}">Edit</button><button class="btn sm ghost" data-a="pcToggle" data-id="${c.id}">${c.active ? "Turn off" : "Turn on"}</button></td></tr>`)}</tbody></table></div>` : S.pc ? "" : h`<div class="card empty">No customer links yet. Create one for each customer so their orders and prices stay separate.</div>`}
  ${done.length ? h`<div class="sec2"><h2>Customer order history</h2></div><div class="tablewrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Status</th><th class="right">Customer pays you</th><th class="right">You pay</th></tr></thead><tbody>${done.map((o) => h`<tr><td class="mono">${o.num}</td><td>${o.cust.company || o.cust.name}</td><td class="dim nowrap">${dt(o.created)}</td><td>${pill(o.status, O_LABEL[o.status])}${o.tracking ? h`<div class="faint sm mono">${o.carrier} ${o.tracking}</div>` : ""}</td><td class="right num">${money(o.ctotal)}</td><td class="right num dim">${money(o.total)}</td></tr>`)}</tbody></table></div>` : ""}
  </div>`;
}
async function ppost(path, data, msg) { try { P = await api("/api/p/" + TOKEN + "/" + path, data); FAMS = null; if (msg) toast(msg); rOrder(); return true; } catch (e) { toast(e.message, true); return false; } }

// ---------- educate me ----------
const SIZES = [[0, "A few units", "1–24 per product"], [2, "Starter", "25–249"], [3, "Wholesale", "250–999"], [4, "Volume", "1,000+"]];
const FORMATS = [
  ["Vials", "10mL vial", "Glass vial with the widest range of strengths and usually the lowest cost per mg. Available vial colors are listed under “lots & documents”."],
  ["Nasal sprays", "Nasal spray", "15mL spray bottle with a nasal actuator. Shares the same stock as the oral spray."],
  ["Oral sprays", "Oral spray", "15mL spray bottle with an oral actuator. Shares the same stock as the nasal spray."],
  ["Capsules", "Capsules", "Bottle of 30 capsules with a fixed amount per capsule."],
];
function finder() {
  const fd = S.fd, cats = [...new Set(famsAll().map((f) => f.cat))].sort((x, y) => catRank(x) - catRank(y));
  const res = fd.goal ? famsAll().filter((f) => f.cat === fd.goal).map((f) => ({ ...f, items: f.items.filter((p) => fd.fmt === "Any" || fmtGroup(p.f) === fd.fmt) })).filter((f) => f.items.length) : [];
  const step = (n, title, body, done) => h`<div class="fstep ${done ? "done" : ""}"><div class="fnum">${n}</div><div class="grow"><div class="ftitle">${title}</div>${body}</div></div>`;
  return h`<div class="card finder"><div class="eyebrow">Product finder</div><h2>Find the right SKU in three steps</h2>
  ${step(1, "What are you shopping for?", h`<div class="opts">${cats.map((c) => h`<button class="opt ${fd.goal === c ? "on" : ""}" data-a="fdGoal" data-v="${c}"><b>${c}</b><span>${G().cats[c] || ""}</span></button>`)}</div>`, !!fd.goal)}
  ${step(2, "Which format do you prefer?", h`<div class="chips">${["Any", ...FORMATS.map((x) => x[0])].map((v) => h`<button class="chip ${fd.fmt === v ? "on" : ""}" data-a="fdFmt" data-v="${v}">${v === "Any" ? "No preference" : v}</button>`)}</div>${fd.fmt !== "Any" ? h`<p class="faint sm" style="margin-top:6px">${FORMATS.find((x) => x[0] === fd.fmt)[2]}</p>` : ""}`, fd.fmt !== "Any")}
  ${step(3, "Roughly how many units of each product?", h`<div class="chips">${SIZES.map(([ti, l, r]) => h`<button class="chip ${fd.size === ti ? "on" : ""}" data-a="fdSize" data-v="${ti}">${l} <span class="faint">${r}</span></button>`)}</div>`, true)}
  ${fd.goal ? h`<div class="fres"><div class="row between wrap"><h3>${res.length} compound${res.length === 1 ? "" : "s"} for ${fd.goal}${fd.fmt !== "Any" ? " · " + fd.fmt.toLowerCase() : ""}</h3><span class="faint sm">Prices shown at ${int(P.tiers[fd.size])}+ units. Enter a quantity to add it to your order.</span></div>
  ${res.length ? res.map((f) => h`<div class="fam"><div class="famh"><div class="grow"><div class="famname">${f.name}</div>${G().fam[f.key] ? h`<p class="faint sm">${G().fam[f.key]}</p>` : ""}</div></div><div class="vars">${f.items.map((p) => variantRow(p, fd.size))}</div></div>`) : h`<p class="faint">None in that format — try “No preference”.</p>`}
  ${Object.keys(S.cart).length ? h`<div class="row" style="margin-top:12px"><button class="btn pri" data-a="tab" data-v="shop">Review my order (${Object.keys(S.cart).length} item${Object.keys(S.cart).length === 1 ? "" : "s"}) →</button></div>` : ""}</div>` : h`<p class="faint sm fhint">Pick a goal above to see matching products.</p>`}</div>`;
}
function learnView() {
  const pk = G().pack || P.pack, cl = pk.clientlabel || {}, cb = pk.custombottle || {}, gq = S.gq.trim().toLowerCase();
  const fams = famsAll().filter((f) => !gq || (f.name + " " + f.cat + " " + (G().fam[f.key] || "")).toLowerCase().includes(gq));
  const letters = [...new Set(famsAll().map((f) => f.name[0].toUpperCase()))];
  const faq = [
    ["Do products come labeled?", `${P.invNote || "In-stock products ship unlabeled."} You can choose an MD Wellness label, your own label (+${money(cl.per || 0)} per unit${cl.setup ? ", " + money(cl.setup) + " one-time setup" + (cl.waive ? " waived at " + cl.waive + "+ units" : "") : ""}) or a custom bottle and label (+${money(cb.per || 0)} per unit${cb.setup ? ", " + money(cb.setup) + " setup" : ""}) for each line in your order.`],
    ["Is there a minimum order?", "No. Pricing starts at 1 unit per product and drops at each volume tier."],
    ["Do volume tiers combine across products?", "No — each product is priced on its own quantity. Ordering 250 of one product gets the 250+ price for that product."],
    ["What's the difference between nasal and oral sprays?", "They're the same 15mL spray product with a different actuator, and they share stock. Pick the one that suits your use."],
    ["How current is the stock shown?", "Stock, lots and expiry dates refresh from our manufacturer every 10 minutes. If you order more than is in stock, we'll confirm the lead time when we confirm your order."],
    ["When do I pay?", "We send your invoice when we confirm your order and add shipping. Payment terms appear on the invoice."],
    ["How do I get the COA for my product?", "Every lot's certificate of analysis is under “lots & documents” on each product and in the Inventory & documents tab. Your shipped orders show the lot numbers you received."],
  ];
  return h`<div class="learn">
  <p class="dim lead">A quick guide to our catalog: what each product is, how formats and pricing work, and how to find the right SKU for your order.</p>
  ${finder()}
  <div class="lgrid">
    <div class="card"><div class="eyebrow">Formats</div><h3>Choosing a format</h3><div class="fmtlist">${FORMATS.map(([k, t, d]) => h`<div><b>${t}</b><p class="faint sm">${d}</p><button class="lnk sm" data-a="shopFmt" data-v="${k}">Browse ${k.toLowerCase()} →</button></div>`)}</div></div>
    <div class="card"><div class="eyebrow">Pricing</div><h3>How pricing works</h3><ul class="bul"><li>Every product has volume tiers: <b>${P.tiers.map((t) => int(t) + "+").join(" · ")}</b> units. The more of one product you order, the lower its unit price.</li><li>Tiers apply per product, not across the whole order.</li>${P.account && P.account.discount ? h`<li>Your <b class="gold">account pricing</b> is already reflected in every price you see.</li>` : ""}<li>Tap “price breaks” on any product to see every tier.</li><li>Shipping is added when we confirm your order.</li></ul></div>
    <div class="card"><div class="eyebrow">Packaging</div><h3>Labels & bottles</h3><table class="lines"><tbody>${Object.keys(pk).map((k) => h`<tr><td><b>${pk[k].name}</b></td><td class="right num nowrap">${pk[k].per ? "+" + money(pk[k].per) + "/unit" : "included"}</td><td class="faint sm">${pk[k].setup ? money(pk[k].setup) + " setup" + (pk[k].waive ? ", waived at " + pk[k].waive + "+" : "") : ""}</td></tr>`)}</tbody></table><p class="faint sm" style="margin-top:8px">Choose packaging for each product in your order summary.</p></div>
    <div class="card"><div class="eyebrow">Quality</div><h3>Documentation for every lot</h3><ul class="bul"><li><b>COA</b> — certificate of analysis for each lot.</li><li><b>SDS</b> — safety data sheet.</li><li><b>Product insert</b> and <b>stability report</b>.</li><li>Lot numbers, manufacture and expiry dates for everything in stock.</li></ul><button class="lnk sm" data-a="tab" data-v="inv">Open Inventory & documents →</button></div>
  </div>
  <div class="card"><div class="eyebrow">Ordering</div><h3>How ordering works</h3><ol class="steps5">${[["Build your order", "Enter quantities — prices update to the right tier as you type."], ["Submit", "Add your shipping details and any notes, then submit."], ["We confirm", "We review, add shipping and send your invoice."], ["We ship", "Your order ships with tracking and lot numbers."], ["Track it", "Follow status, tracking and lots under “Your orders”."]].map(([t, d], i) => h`<li><span class="fnum">${i + 1}</span><b>${t}</b><p class="faint sm">${d}</p></li>`)}</ol></div>
  <div class="card"><div class="row between wrap"><div><div class="eyebrow">A–Z</div><h3>Compound guide</h3></div><input id="gq" class="search" placeholder="Search compounds…" value="${S.gq}"></div>
  ${gq ? "" : h`<div class="az">${letters.map((l) => h`<a href="#az-${l}" data-a="az" data-v="${l}">${l}</a>`)}</div>`}
  <div class="glist">${fams.map((f, i) => { const first = !gq && (i === 0 || fams[i - 1].name[0].toUpperCase() !== f.name[0].toUpperCase()); return h`<div class="gitem ${S.gopen[f.key] ? "open" : ""}" id="${first ? "az-" + f.name[0].toUpperCase() : ""}"><div class="g-${f.key}" id="g-${f.key}"></div><div class="row between wrap"><div class="grow"><b class="famname">${f.name}</b> <span class="ctag">${f.cat}</span><p class="faint sm">${G().fam[f.key] || ""}</p><div class="fchips">${f.items.map((p) => h`<span class="fpill f-${fmtShort(p.f).split(" ")[0].toLowerCase()}">${fmtShort(p.f)} ${famStrength(p.n)}</span>`)}</div></div><button class="btn sm" data-a="orderThis" data-v="${f.name}">Shop ${f.name}</button></div></div>`; })}${fams.length ? "" : h`<p class="faint">No compounds match.</p>`}</div></div>
  <div class="card"><div class="eyebrow">FAQ</div><h3>Common questions</h3>${faq.map(([q, a]) => h`<details class="faq"><summary>${q}</summary><p class="dim">${a}</p></details>`)}</div>
  <p class="faint sm disclaimer">${P.note || ""} This guide describes our catalog for general information only and is not medical advice.</p></div>`;
}

function shop() {
  const c = calc(), a = P.account, s = (a && a.shipTo) || {}, fl = shopFamilies(), q = S.q.trim().toLowerCase();
  const cats = [...new Set(famsAll().map((f) => f.cat))].sort((x, y) => catRank(x) - catRank(y));
  const shown = fl.filter((f) => S.cat === "All" || f.cat === S.cat);
  const nUnits = shown.reduce((n, f) => n + f.items.length, 0);
  return h`<div class="shop"><section>
  <div class="row wrap tools"><input id="pq" class="search" placeholder="Search compound, strength or category…" value="${S.q}"><div class="chips">${["All", "Vials", "Nasal sprays", "Oral sprays", "Capsules"].map((f) => h`<button class="chip ${S.f === f ? "on" : ""}" data-a="f" data-v="${f}">${f}</button>`)}</div><button class="chip tog ${S.stk ? "on" : ""}" data-a="stk">In stock only</button></div>
  <nav class="catbar" aria-label="Categories"><button class="cchip ${S.cat === "All" ? "on" : ""}" data-a="cat" data-v="All">All<span class="num">${fl.length}</span></button>${cats.map((ct) => { const n = fl.filter((f) => f.cat === ct).length; return h`<button class="cchip ${S.cat === ct ? "on" : ""} ${n ? "" : "none"}" data-a="cat" data-v="${ct}">${ct}<span class="num">${n}</span></button>`; })}</nav>
  <p class="faint sm tiernote">Prices drop automatically as quantity goes up (${P.tiers.map((t) => int(t) + "+").join(" · ")} units per product).${a && a.discount ? h` Your <b class="gold">account pricing</b> is already applied.` : ""} Not sure what to pick? <button class="lnk" data-a="tab" data-v="learn">Educate me</button></p>
  ${shown.length ? cats.filter((ct) => shown.some((f) => f.cat === ct)).map((ct) => h`<div class="catsec"><div class="cathead"><h3 class="cat">${ct}</h3>${G().cats[ct] ? h`<p class="faint sm">${G().cats[ct]}</p>` : ""}</div>${shown.filter((f) => f.cat === ct).map(famCard)}</div>`) : h`<div class="card empty">No products match${q ? h` “${S.q}”` : ""}. <button class="lnk" data-a="clearf">Clear filters</button></div>`}
  <p class="faint sm">${nUnits} products in ${shown.length} compounds</p></section>
  <aside class="cart card" id="cart"><h2>Your order</h2>${c.lines.length ? h`<div class="clines">${c.lines.map((x) => h`<div class="cline"><div class="row between"><b>${x.p.n}</b><button class="lnk faint" data-a="rm" data-id="${x.id}" aria-label="Remove">×</button></div><div class="row between cqrow"><span class="faint sm">${x.p.f} · ${money(x.unit + x.k.per)} each</span><span class="stepper"><button type="button" data-a="step" data-id="${x.id}" data-d="-1" aria-label="One less">−</button><input id="cq-${x.id}" data-cq="${x.id}" class="num" type="number" min="0" inputmode="numeric" value="${x.l.qty}" aria-label="Quantity"><button type="button" data-a="step" data-id="${x.id}" data-d="1" aria-label="One more">+</button></span></div><div class="row between" style="margin-top:6px"><select data-pkg="${x.id}" aria-label="Packaging">${Object.keys(P.pack).map((k) => h`<option value="${k}" ${x.l.pkg === k ? raw("selected") : ""}>${P.pack[k].name}${P.pack[k].per ? " +" + money(P.pack[k].per) + "/unit" : ""}</option>`)}</select><span class="num nowrap">${money(x.tot)}</span></div>${x.su ? h`<div class="faint sm">+ ${money(x.su)} one-time setup${x.k.waive ? " (waived at " + x.k.waive + "+ units)" : ""}</div>` : ""}${x.p.inv && x.l.qty > x.p.inv.q ? h`<div class="stkwarn sm">${x.p.inv.q > 0 ? "Only " + int(x.p.inv.q) + " in stock right now" : "Currently out of stock"} — we'll confirm the lead time when we confirm your order.</div>` : ""}</div>`)}</div>
  <div class="tot"><div><span>${int(c.units)} units</span><span class="num">${money(c.sub)}</span></div>${c.setup ? h`<div><span>Setup fees</span><span class="num">${money(c.setup)}</span></div>` : ""}<div class="g"><span>Estimated total</span><span class="num">${money(c.total)}</span></div><div class="faint sm"><span>Shipping is added when your order is confirmed.</span></div></div>
  <div class="stack cform">${a ? "" : h`<h3>Your details</h3><div class="grid g2">${fin("cname", "Your name *", "", 'autocomplete="name"')}${fin("company", "Company", "", 'autocomplete="organization"')}${fin("email", "Email *", "", 'type="email" autocomplete="email"')}${fin("phone", "Phone", "", 'autocomplete="tel"')}</div>`}<h3>Ship to</h3>${fin("sname", "Recipient / company", s.name || (a ? a.company || a.name : ""))}${fin("line1", "Address *", s.line1, 'autocomplete="address-line1"')}${fin("line2", "Suite / unit", s.line2)}<div class="grid g3">${fin("city", "City *", s.city)}${fin("state", "State", s.state)}${fin("zip", "ZIP", s.zip)}</div>${fin("ref", "Your PO / reference number (optional)", "")}<label class="f"><span>Notes (optional)</span><textarea data-f="notes" placeholder="Label artwork, timing, special instructions…">${fv("notes")}</textarea></label><input data-f="hp" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="btn pri big" data-a="submit" ${S.busy ? raw("disabled") : ""}>${S.busy ? "Sending…" : "Submit order"}</button><p class="faint sm">${P.note}</p></div>` : h`<p class="dim" style="margin-top:8px">Enter a quantity next to any product to start your order.</p>`}</aside></div>
  ${c.lines.length ? h`<a class="mbar" href="#cart"><span>${int(c.units)} units · <b class="num">${money(c.total)}</b></span><span>Review order ↓</span></a>` : ""}`;
}
function history() {
  return P.orders.length ? h`<div class="hist">${P.orders.map((o) => h`<div class="card"><div class="row between wrap"><div><span class="eyebrow">${dty(o.created)}${o.ref ? " · PO " + o.ref : ""}${o.cust ? " · for " + o.cust : ""}</span><h2 class="mono" style="margin-top:6px">${o.num}</h2></div><div class="right"><div class="num" style="font-size:18px;color:var(--bone)">${money(o.total)}</div>${o.status === "cancelled" ? pill("cancelled", "Cancelled") : o.status === "partner" ? pill("new", "Waiting for your review") : o.paid == null ? "" : o.total - o.paid > 0.005 && o.status !== "new" ? h`<span class="faint sm">${money(o.total - o.paid)} due</span>` : o.status !== "new" ? h`<span class="sm" style="color:var(--sage)">Paid</span>` : ""}</div></div>${o.status === "cancelled" || o.status === "partner" ? "" : steps(O_FLOW, O_LABEL, o.status, o.ts)}${o.tracking ? h`<p class="track">${o.carrier} tracking: ${trackUrl(o.carrier, o.tracking) ? h`<a class="mono" href="${trackUrl(o.carrier, o.tracking)}" target="_blank" rel="noopener">${o.tracking}</a>` : h`<span class="mono">${o.tracking}</span>`}</p>` : ""}<table class="lines"><tbody>${o.items.map((i) => h`<tr><td>${i.n}<div class="faint sm">${i.f} · ${P.pack[i.pkg].name}${i.lots.length ? h` · <span class="gold mono">Lot ${i.lots.map((l) => l.lot).join(", ")}</span>` : ""}</div></td><td class="right num nowrap">${int(i.qty)} × ${money(i.unit + i.per)}</td></tr>`)}</tbody></table>${o.setup || o.shipping || o.adjust ? h`<p class="faint sm right">${[o.setup ? "setup " + money(o.setup) : "", o.shipping ? "shipping " + money(o.shipping) : "", o.adjust ? "adjustment " + money(o.adjust) : ""].filter(Boolean).join(" · ")}</p>` : ""}</div>`)}</div>` : h`<div class="card empty">Your orders will appear here with live status and tracking.</div>`;
}
function rOrder() {
  const a = P.account;
  if (S.done) { app().innerHTML = h`${top("Wholesale ordering")}<div class="pwrap"><div class="card okcard"><div class="check">✓</div><h1>Order ${S.done.num} received</h1><p class="dim">Thank you${a ? ", " + (a.name || a.company) : ""}. We'll review and confirm it shortly. Estimated total <b class="num">${money(S.done.total)}</b> before shipping.</p>${S.done.link ? h`<div class="linkbox mono">${location.origin + S.done.link}</div><p class="faint sm">This is your private link. Save it to track this order and reorder without re-entering your details.</p><div class="row" style="justify-content:center"><a class="btn pri" href="${S.done.link}">Open my order page</a></div>` : h`<div class="row" style="justify-content:center"><button class="btn pri" data-a="tab" data-v="hist">Track this order</button><button class="btn" data-a="tab" data-v="shop">Place another</button></div>`}</div></div>`.s; return; }
  const ae = document.activeElement, fid = ae && (ae.id || (ae.dataset.qty && "q-" + ae.dataset.qty));
  app().innerHTML = h`${top("Wholesale ordering", a ? h`<span class="dim who">${a.company || a.name}</span>` : "")}<div class="pwrap"><div class="phero"><h1>${S.tab === "shop" ? (a ? "Build your order" : "Start a wholesale order") : S.tab === "inv" ? "Inventory & documents" : S.tab === "learn" ? "Educate me" : S.tab === "cust" ? "My customers" : "Your orders"}</h1><div class="chips"><button class="chip ${S.tab === "shop" ? "on" : ""}" data-a="tab" data-v="shop">Place an order</button>${G().on !== false ? h`<button class="chip ${S.tab === "learn" ? "on" : ""}" data-a="tab" data-v="learn">Educate me</button>` : ""}<button class="chip ${S.tab === "inv" ? "on" : ""}" data-a="tab" data-v="inv">Inventory & documents</button>${a ? h`<button class="chip ${S.tab === "hist" ? "on" : ""}" data-a="tab" data-v="hist">Your orders <span class="num">${P.orders.length}</span></button>${P.partner ? h`<button class="chip ${S.tab === "cust" ? "on" : ""}" data-a="tab" data-v="cust">My customers${P.partner.orders.some((o) => o.status === "partner") ? h` <span class="num dot">${P.partner.orders.filter((o) => o.status === "partner").length}</span>` : ""}</button>` : ""}` : ""}</div></div>${S.tab === "shop" ? shop() : S.tab === "inv" ? invView() : S.tab === "learn" ? learnView() : S.tab === "cust" && P.partner ? partnerView() : history()}<footer class="pfoot faint sm">${P.brand.name}${P.brand.email ? h` · <a href="mailto:${P.brand.email}">${P.brand.email}</a>` : ""}${P.brand.site ? " · " + P.brand.site : ""}</footer></div>`.s;
  if (fid) { const e = fid.startsWith("q-") ? $(`[data-qty="${fid.slice(2)}"]`) : document.getElementById(fid); if (e) { e.focus(); try { const n = e.value.length; e.setSelectionRange(n, n); } catch {} } }
}
async function submit() {
  keep(); const f = S.form || {}, c = calc(); if (!c.lines.length || S.busy) return;
  if (!P.account && (!f.cname || !/^\S+@\S+\.\S+$/.test(f.email || ""))) return toast("Please enter your name and a valid email.", true);
  if (!f.line1 || !f.city) return toast("Please enter a shipping address.", true);
  S.busy = true; rOrder();
  try {
    const r = await api(`/api/p/${TOKEN}/order`, { items: c.lines.map((x) => ({ pid: x.id, qty: x.l.qty, pkg: x.l.pkg })), shipTo: { name: f.sname, line1: f.line1, line2: f.line2, city: f.city, state: f.state, zip: f.zip }, contact: { name: f.cname, company: f.company, email: f.email, phone: f.phone }, ref: f.ref, notes: f.notes, hp: f.hp });
    S.done = r; S.cart = {}; S.form = null;
    if (P.account) { P = await api("/api/p/" + TOKEN); FAMS = null; }
  } catch (e) { toast(e.message, true); }
  S.busy = false; rOrder(); window.scrollTo(0, 0);
}

// ---------- manufacturer PO ----------
function rPO() {
  const p = M.po, b = M.brand, done = p.status === "received", i = P_FLOW.indexOf(p.status);
  app().innerHTML = h`${top("Purchase order", h`<button class="btn sm noprint" data-a="print">Print</button>`)}<div class="pwrap narrow"><div class="phero"><div><span class="eyebrow">For ${M.mfr.name || "manufacturer"} · issued ${dty(p.ts.sent || p.created)}</span><h1 class="mono">${p.num}</h1></div>${pill(p.status, P_LABEL[p.status])}</div>
  ${steps(P_FLOW.slice(1), P_LABEL, p.status, p.ts)}
  <div class="card noprint mact">${done ? h`<b>Received by ${b.name}. Thank you.</b>` : !p.ack ? h`<div class="grow">${p.changed ? h`<div class="revised">Revised ${dty(p.changed)} — quantities or items changed since it was first sent.</div>` : ""}<b>${p.changed ? "Please acknowledge the revised order" : "Please acknowledge this order"}</b><p class="dim sm">Confirms you've received it and accept the quantities and pricing.</p></div><input id="m-by" placeholder="Your name" style="max-width:180px"><button class="btn pri" data-a="mack">Acknowledge PO</button>` : h`<div class="grow"><b>Acknowledged ${dty(p.ack.t)}${p.ack.by ? " by " + p.ack.by : ""}</b><p class="dim sm">${i < 4 ? "Add lot numbers below, then post tracking when it ships." : "Shipped — thank you."}</p></div>${i < 3 ? h`<button class="btn" data-a="mprod">Mark in production</button>` : ""}`}</div>
  <div class="grid g3 pcols"><div><div class="eyebrow">Buyer</div><p><b>${b.name}</b><br>${b.email}${b.phone ? h`<br>${b.phone}` : ""}</p></div><div><div class="eyebrow">Ship to</div><p>${addrLines({ ...p.shipTo, name: p.shipTo.name }).map((l) => h`${l}<br>`)}</p></div><div><div class="eyebrow">Terms</div><p>Net ${p.terms} days${p.expected ? h`<br>Target date ${dty(p.expected)}` : ""}</p></div></div>
  <div class="tablewrap"><table><thead><tr><th>Product</th><th class="right">Qty</th><th class="right">Unit</th><th class="right">Amount</th><th class="noprint">Lot #</th><th class="noprint">Expiry</th></tr></thead><tbody>${p.lines.map((l) => h`<tr><td>${l.n}<div class="faint sm">${l.f}${l.lot ? h`<span class="printonly"> · Lot ${l.lot}</span>` : ""}</div></td><td class="right num">${int(l.qty)}</td><td class="right num">${money(l.unit)}</td><td class="right num">${money(l.unit * l.qty)}</td><td class="noprint"><input class="mono lot" data-lot="${l.pid}" value="${l.lot}" placeholder="Lot #" list="ml-${l.pid}" ${done ? raw("disabled") : ""}><datalist id="ml-${l.pid}">${((M.lots || {})[l.pid] || []).map((c) => h`<option value="${c}">`)}</datalist></td><td class="noprint"><input type="date" class="exp" data-exp="${l.pid}" value="${l.exp}" ${done ? raw("disabled") : ""}></td></tr>`)}</tbody></table></div>
  <div class="tot"><div><span>Subtotal</span><span class="num">${money(p.sub)}</span></div>${p.shipping ? h`<div><span>Freight / fees</span><span class="num">${money(p.shipping)}</span></div>` : ""}<div class="g"><span>Total</span><span class="num">${money(p.total)}</span></div></div>
  ${p.notes ? h`<div class="card" style="margin-top:20px"><div class="eyebrow">Notes</div><p class="dim" style="white-space:pre-wrap;margin-top:8px">${p.notes}</p></div>` : ""}
  ${done ? "" : h`<div class="card noprint stack" style="margin-top:20px"><h3>Production & shipping</h3><div class="grid g2"><label class="f"><span>Estimated ship date</span><input type="date" id="m-exp" value="${p.expected}"></label><div class="row" style="align-items:flex-end"><button class="btn" data-a="msave">Save lots & date</button></div></div>${i < 4 ? h`<div class="row wrap"><input id="m-carrier" placeholder="Carrier (UPS, FedEx…)" style="max-width:190px" value="${p.carrier}"><input id="m-track" class="grow mono" placeholder="Tracking number" value="${p.tracking}"><button class="btn pri" data-a="mship">Mark shipped</button></div>` : h`<p class="dim">Shipped via ${p.carrier} <span class="mono">${p.tracking}</span></p>`}</div>`}
  <footer class="pfoot faint sm">${b.name} · ${b.email}</footer></div>`.s;
}
const lotsNow = () => M.po.lines.map((l) => ({ pid: l.pid, lot: $(`[data-lot="${l.pid}"]`)?.value || "", exp: $(`[data-exp="${l.pid}"]`)?.value || "" }));
async function mpost(data, msg) { try { M = await api("/api/m/" + TOKEN, data); toast(msg); rPO(); } catch (e) { toast(e.message, true); } }

const readPc = () => { const v = (k) => ($("#pc-" + k) || {}).value || ""; return { ...S.pc, name: v("name"), company: v("company"), email: v("email"), phone: v("phone"), disc: v("disc"), shipTo: { name: v("sname"), line1: v("line1"), line2: v("line2"), city: v("city"), state: v("state"), zip: v("zip") } }; };
const rvLines = (id) => Object.entries(S.rv[id] || {}).map(([i, cu]) => ({ i: Number(i), cu }));
const ACT = {
  copyLink: (d) => copy(d.v, "Customer link copied"),
  pcNew: () => { S.pc = { disc: "" }; rOrder(); },
  pcCancel: () => { S.pc = null; rOrder(); },
  pcEdit: (d) => { S.pc = JSON.parse(JSON.stringify(P.partner.custs.find((c) => c.id === d.id))); rOrder(); },
  pcSave: async () => { const c = readPc(); if (await ppost("cust", { cust: c }, c.id ? "Customer updated" : "Customer link created — copy it from the list")) S.pc = null, rOrder(); },
  pcToggle: (d) => { const c = P.partner.custs.find((x) => x.id === d.id); ppost("cust", { cust: { ...c, active: !c.active } }, c.active ? "Link turned off" : "Link turned on"); },
  pctApply: (d) => { const o = P.partner.orders.find((x) => x.id === d.id), pct = Math.min(90, Math.max(0, Number(($("#pct-" + d.id) || {}).value) || 0)); (S.pct = S.pct || {})[d.id] = pct || ""; S.rv[d.id] = {}; o.items.forEach((it, i) => (S.rv[d.id][i] = Math.max(it.unit, Math.round(it.cu0 * (1 - pct / 100) * 100) / 100))); rOrder(); if (o.items.some((it) => it.cu0 * (1 - pct / 100) < it.unit - 1e-9)) toast("Some lines stopped at your own price — you can't sell below it", true); },
  rvSave: async (d) => { if (await ppost("review", { id: d.id, lines: rvLines(d.id), pnote: ($("#pn-" + d.id) || {}).value, action: "save" }, "Prices saved")) delete S.rv[d.id]; },
  rvRelease: async (d) => { const o = P.partner.orders.find((x) => x.id === d.id); if (!confirm(`Release ${o.num} to ${P.brand.name}? You'll be billed ${money(rvTotals(o).mine)} plus shipping.`)) return; if (await ppost("review", { id: d.id, lines: rvLines(d.id), pnote: ($("#pn-" + d.id) || {}).value, action: "release" }, "Released — " + P.brand.name + " will confirm it")) delete S.rv[d.id]; },
  rvDecline: (d) => confirm("Decline this customer order? It will be cancelled.") && ppost("review", { id: d.id, action: "decline" }, "Order declined"),
  f: (d) => { keep(); S.f = d.v; rOrder(); },
  tab: (d) => { keep(); S.tab = d.v; S.done = null; rOrder(); window.scrollTo(0, 0); },
  breaks: (d) => { keep(); S.open[d.id] = !S.open[d.id]; rOrder(); },
  inv: (d) => { keep(); S.inv[d.id] = !S.inv[d.id]; rOrder(); },
  allLots: (d) => { keep(); S.all[d.id] = !S.all[d.id]; rOrder(); },
  if: (d) => { S.if = d.v; rOrder(); },
  is: (d) => { S.is = d.v; rOrder(); },
  orderThis: (d) => { keep(); S.tab = "shop"; S.q = d.v; S.f = "All"; S.cat = "All"; S.stk = false; rOrder(); window.scrollTo(0, 0); },
  cat: (d) => { keep(); S.cat = d.v; rOrder(); },
  stk: () => { keep(); S.stk = !S.stk; rOrder(); },
  clearf: () => { keep(); S.q = ""; S.f = "All"; S.cat = "All"; S.stk = false; rOrder(); },
  learnFam: (d) => { keep(); S.tab = "learn"; S.gq = ""; rOrder(); const e = document.getElementById("g-" + d.k); if (e) { e.parentElement.classList.add("flash"); e.parentElement.scrollIntoView({ behavior: "smooth", block: "center" }); } },
  fdGoal: (d) => { keep(); S.fd.goal = d.v; rOrder(); const r = $(".fres"); if (r) r.scrollIntoView({ behavior: "smooth", block: "start" }); },
  fdFmt: (d) => { keep(); S.fd.fmt = d.v; rOrder(); },
  fdSize: (d) => { keep(); S.fd.size = Number(d.v); rOrder(); },
  shopFmt: (d) => { keep(); S.tab = "shop"; S.f = d.v; S.cat = "All"; S.q = ""; rOrder(); window.scrollTo(0, 0); },
  az: (d) => { const e = document.getElementById("az-" + d.v); if (e) e.scrollIntoView({ behavior: "smooth", block: "start" }); },
  rm: (d) => { keep(); delete S.cart[d.id]; rOrder(); },
  step: (d) => { keep(); const l = S.cart[d.id]; if (!l) return; const q = l.qty + Number(d.d); if (q > 0) l.qty = Math.min(1e6, q); else delete S.cart[d.id]; rOrder(); },
  submit, print: () => window.print(),
  mack: () => mpost({ ack: true, by: $("#m-by").value }, "Acknowledged — thank you"),
  mprod: () => mpost({ status: "production", lines: lotsNow() }, "Marked in production"),
  msave: () => mpost({ lines: lotsNow(), expected: $("#m-exp").value }, "Saved"),
  mship: () => { if (!$("#m-track").value.trim()) return toast("Enter a tracking number.", true); mpost({ status: "shipped", carrier: $("#m-carrier").value, tracking: $("#m-track").value, lines: lotsNow(), expected: $("#m-exp").value }, "Marked shipped"); },
};
document.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b && ACT[b.dataset.a]) { e.preventDefault(); ACT[b.dataset.a](b.dataset); } });
document.addEventListener("input", (e) => { const t = e.target; if (t.id === "pq") { keep(); S.q = t.value; rOrder(); } else if (t.id === "iq") { S.iq = t.value; rOrder(); } else if (t.id === "gq") { S.gq = t.value; rOrder(); } });
document.addEventListener("change", (e) => {
  const d = e.target.dataset;
  if (d.cq) { keep(); const q = Math.min(1e6, Math.max(0, Math.floor(Number(e.target.value) || 0))); if (q) S.cart[d.cq].qty = q; else delete S.cart[d.cq]; rOrder(); }
  if (d.qty) { keep(); const q = Math.min(1e6, Math.max(0, Math.floor(Number(e.target.value) || 0))); if (q) S.cart[d.qty] = { qty: q, pkg: S.cart[d.qty]?.pkg || "unlabeled" }; else delete S.cart[d.qty]; rOrder(); }
  else if (d.pkg) { keep(); S.cart[d.pkg].pkg = e.target.value; rOrder(); }
  else if (d.cu) { const [id, i] = d.cu.split("|"); (S.rv[id] = S.rv[id] || {})[i] = Math.round((Number(e.target.value) || 0) * 100) / 100; rOrder(); }
});
(async () => {
  if (!TOKEN) return fail("Please use the order link you were sent.");
  try { if (MODE === "po") { M = await api("/api/m/" + TOKEN); rPO(); } else { P = await api("/api/p/" + TOKEN); rOrder(); } }
  catch (e) { fail(e.message); }
})();
