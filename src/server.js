// MD Wellness Operations — single-file Bun server (built by build.js; do not edit dist directly)
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, copyFileSync, readdirSync, unlinkSync } from "node:fs";

const ASSETS = /*__ASSETS__*/ {};
const VOL = Bun.env.RAILWAY_VOLUME_MOUNT_PATH || "";
const DIR = Bun.env.DATA_DIR || VOL || "/data";
const DURABLE = !!(Bun.env.DATA_DIR || VOL);
const SETUP_CODE = Bun.env.SETUP_CODE || "";
const FILE = DIR + "/db.json";
/*__PRICING__*/
/*__INVENTORY__*/
/*__FAMILY__*/
/*__GUIDE__*/
const DEFAULT_INV_URL = "https://protixa.netlify.app/.netlify/functions/inventory";
const TIERS = SELL_TIERS;
const PACK_COST0 = { mdwellness: { per: 0, setup: 0 }, clientlabel: { per: 0, setup: 0 }, custombottle: { per: 0, setup: 0 } };
const O_FLOW = ["new", "confirmed", "ordered", "received", "shipped", "delivered"];
const P_FLOW = ["draft", "sent", "confirmed", "production", "shipped", "received"];
const PACK = {
  unlabeled: { name: "Unlabeled", per: 0, setup: 0, waive: 0 },
  mdwellness: { name: "MD Wellness Label", per: 0, setup: 0, waive: 0 },
  clientlabel: { name: "Client Custom Label", per: 0.75, setup: 250, waive: 250 },
  custombottle: { name: "Custom Bottle + Label", per: 2.5, setup: 500, waive: 0 },
};

const CODE_AL = "abcdefghjkmnpqrstuvwxyz23456789";
const code = (n = 5) => Array.from(randomBytes(n), (b) => CODE_AL[b % CODE_AL.length]).join("");
const slugify = (v) => String(v || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "") || "client";
const RESERVED = new Set(["admin", "api", "o", "po", "order", "wholesale", "health", "robots-txt"]);
const linkKey = (a) => a.slug + "-" + a.code;
const poKey = (p) => p.num.toLowerCase().replace(/^po-/, "") + "-" + p.code;
const PUBLIC_URL = /^https:\/\/[\w.-]+$/.test(Bun.env.PUBLIC_URL || "") ? Bun.env.PUBLIC_URL : "";
const gunzip = (b64) => Bun.gunzipSync(Buffer.from(b64, "base64"));
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const rid = (n = 6) => randomBytes(n).toString("hex");
const tok = () => randomBytes(18).toString("base64url");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const now = () => new Date().toISOString();
const str = (v, max = 300) => (v == null ? "" : String(v)).slice(0, max).trim();
const num = (v, min = 0, max = 1e9) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0; };
const addr = (a) => { a = a || {}; return { name: str(a.name), line1: str(a.line1), line2: str(a.line2), city: str(a.city, 80), state: str(a.state, 40), zip: str(a.zip, 20), country: str(a.country, 60) }; };

// ---------- store ----------
let S;
function seed() {
  const cat = JSON.parse(new TextDecoder().decode(gunzip(ASSETS.catalog)));
  return {
    v: 9, auth: null, users: [], sessions: {}, custs: [], ctr: { so: 1000, po: 2000 },
    settings: {
      company: { name: "MD Wellness", email: "support@mdwellness.com", phone: "", line1: "2278 Froude St", line2: "", city: "San Diego", state: "CA", zip: "92107", country: "USA", site: "mdwellness.com" },
      mfr: { name: "", contact: "", email: "", phone: "", line1: "", line2: "", city: "", state: "", zip: "", country: "", terms: 30, notes: "All products supplied unlabeled / bulk. Certificate of Analysis (COA) required for each lot. Temperature-controlled shipping required." },
      terms: 0, publicLink: true, publicToken: tok(), base: "", poTier: 2, poDisc: 25, invUrl: DEFAULT_INV_URL, invNote: "All in-stock products come unlabeled.", guide: { on: true, cats: {}, fam: {} }, webhook: "", moq: 25,
      invoiceNote: "All products are sold for research purposes only. Pricing valid for 30 days.",
      floor: PRICING_DEFAULTS.floor, proj: PRICING_DEFAULTS.proj, step: PRICING_DEFAULTS.step, packCost: JSON.parse(JSON.stringify(PACK_COST0)),
    },
    products: cat.P.map((p) => ({ id: p[0], f: cat.F[p[1]], c: cat.C[p[2]], n: p[3], cost: p.slice(4, 7), cx: [null, null, null], w: p.slice(7, 14), on: true })),
    accounts: [], orders: [], pos: [],
  };
}
function load() {
  mkdirSync(DIR, { recursive: true });
  if (existsSync(FILE)) { S = JSON.parse(readFileSync(FILE, "utf8")); migrate(); }
  else { S = seed(); save(); }
}
function migrate() {
  if ((S.v || 1) < 2) {
    try { copyFileSync(FILE, DIR + "/pre-v2-backup.json"); } catch {}
    const fresh = seed();
    S.settings.floor = PRICING_DEFAULTS.floor; S.settings.proj = PRICING_DEFAULTS.proj; S.settings.packCost = fresh.settings.packCost;
    S.products.forEach((p) => { const f = fresh.products.find((x) => x.id === p.id); if (f) p.cost = f.cost.slice(); p.cx = [null, null, null]; });
    S.orders.forEach((o) => { if (o.shipCost == null) o.shipCost = 0; });
    S.v = 2; save(); console.log("Migrated data to v2 (manufacturer cost tiers to 5,000, margin floor)");
  }
  if (S.v < 3) {
    S.accounts.forEach((a) => { if (!a.slug) a.slug = slugify(a.company || a.name); if (!a.code) a.code = code(); });
    S.pos.forEach((p) => { if (!p.code) p.code = code(); });
    if (S.settings.base == null) S.settings.base = "";
    S.v = 3; save(); console.log("Migrated data to v3 (client-specific link names)");
  }
  if (S.v < 4) {
    if (S.settings.poTier == null) S.settings.poTier = 2;
    if (S.settings.poDisc == null) S.settings.poDisc = 25;
    S.v = 4; save(); console.log("Migrated data to v4 (PO price tier + manufacturer discount defaults)");
  }
  if (S.v < 5) {
    if (S.settings.invUrl == null) S.settings.invUrl = DEFAULT_INV_URL;
    if (S.settings.invNote == null) S.settings.invNote = "All in-stock products come unlabeled.";
    S.v = 5; save(); console.log("Migrated data to v5 (manufacturer inventory feed)");
  }
  if (S.v < 6) {
    S.users = S.users || [];
    if (S.auth && !S.users.length) {
      const owner = { id: rid(), name: "Owner", email: "", role: "owner", salt: S.auth.salt, hash: S.auth.hash, created: now(), invite: null };
      S.users.push(owner);
      Object.keys(S.sessions || {}).forEach((k) => { const v = S.sessions[k]; S.sessions[k] = typeof v === "number" ? { exp: v, uid: owner.id } : v; });
    }
    delete S.auth;
    S.v = 6; save(); console.log("Migrated data to v6 (team accounts)");
  }
  if (S.v < 7) {
    if (!S.settings.guide) S.settings.guide = { on: true, cats: {}, fam: {} };
    S.v = 7; save(); console.log("Migrated data to v7 (client guide)");
  }
  if (S.v < 8) {
    S.custs = S.custs || [];
    S.v = 8; save(); console.log("Migrated data to v8 (partner customer links)");
  }
  if (S.v < 9) {
    let n = 0;
    S.pos.forEach((p) => {
      if (p.shipTo && "drop" in p.shipTo) return;
      const os = S.orders.filter((o) => o.poId === p.id), isUs = !p.shipTo || addrKey(p.shipTo) === addrKey(S.settings.company);
      if (p.status === "draft" && isUs) { p.shipTo = defaultShipTo(os, p.lines.reduce((t, l) => t + (l.extra || 0), 0)); if (p.shipTo.drop) { n++; (p.ev = p.ev || []).push({ t: new Date().toISOString(), m: `Ship-to set to ${p.shipTo.name || "client"} (drop-ship)` }); } }
      else p.shipTo = { ...(p.shipTo || S.settings.company), drop: !isUs };
    });
    S.v = 9; save(); console.log("Migrated data to v9 (PO ship-to, " + n + " draft PO" + (n === 1 ? "" : "s") + " set to drop-ship)");
  }
}
let lastBackup = "";
function save() {
  const tmp = FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify(S));
  renameSync(tmp, FILE);
  const day = now().slice(0, 10);
  if (day !== lastBackup) {
    lastBackup = day;
    try {
      copyFileSync(FILE, `${DIR}/backup-${day}.json`);
      const old = readdirSync(DIR).filter((f) => f.startsWith("backup-")).sort();
      while (old.length > 21) unlinkSync(DIR + "/" + old.shift());
    } catch {}
  }
}

// ---------- manufacturer inventory feed ----------
// Pulls the partner's live inventory (lots, expiry, quantities, COAs, SDS, inserts, stability reports),
// keeps the last good copy on the volume, and matches each item to catalog products.
const INV_FILE = () => DIR + "/inventory.json";
let INV = { at: null, fetched: null, err: null, items: [] };
const driveId = (u) => { const m = String(u || "").match(/\/d\/([\w-]{10,})/) || String(u || "").match(/[?&]id=([\w-]{10,})/); return m ? m[1] : ""; };
const docRef = (u, label) => { const id = driveId(u); if (id) return { l: str(label, 60), id }; const x = String(u || ""); return /^https:\/\/[^\s"'<>]+$/.test(x) ? { l: str(label, 60), u: x.slice(0, 500) } : null; };
const docList = (a) => (Array.isArray(a) ? a : a ? [{ label: "", url: a }] : []).map((d) => (typeof d === "string" ? docRef(d, "") : docRef(d && d.url, d && d.label))).filter(Boolean).slice(0, 8);
function cleanInv(j) {
  if (!j || !Array.isArray(j.products)) throw new Error("Feed did not return a product list");
  return {
    at: str(j.updated_at, 40) || now(),
    items: j.products.slice(0, 2000).map((p) => {
      const it = { name: str(p.name, 80), dose: str(p.dose, 60), form: str(p.form, 30), color: str(p.color, 20), desc: str(p.desc, 60), qty: Math.max(0, Math.floor(num(p.totalQty, 0, 1e8))), sds: docList(p.sds), ins: docList(p.ins), stab: docList(p.stab),
        lots: (Array.isArray(p.lots) ? p.lots : []).slice(0, 40).map((l) => ({ code: str(l && l.code, 40), mfg: str(l && l.mfg, 10), exp: str(l && l.exp, 10), qty: Math.max(0, Math.floor(num(l && l.qty, 0, 1e8))), coa: docRef(l && l.coa, "COA") })).filter((l) => l.code) };
      it.k = invKeyFeed(it);
      return it;
    }).filter((it) => it.name),
  };
}
async function syncInventory() {
  const url = Bun.env.INV_URL || S.settings.invUrl;
  if (!url) { INV.err = "No feed address set"; return; }
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { accept: "application/json" } });
    if (!r.ok) throw new Error("Feed answered " + r.status);
    const t = await r.text();
    if (t.length > 5e6) throw new Error("Feed too large");
    const c = cleanInv(JSON.parse(t));
    INV = { ...c, fetched: now(), err: null };
    try { writeFileSync(INV_FILE(), JSON.stringify(INV)); } catch {}
  } catch (e) { INV.err = String(e.message || e).slice(0, 200); INV.tried = now(); console.error("Inventory sync failed:", INV.err); }
}
function loadInventory() { try { if (existsSync(INV_FILE())) INV = { ...JSON.parse(readFileSync(INV_FILE(), "utf8")), err: null }; } catch {} }
function invIndex() {
  const byKey = {}; INV.items.forEach((it, i) => (byKey[it.k] = byKey[it.k] || []).push(i));
  const map = {}, used = new Set();
  S.products.forEach((p) => { const m = byKey[invKeyProd(p)]; if (m) { map[p.id] = m; m.forEach((i) => used.add(i)); } });
  return { map, extra: INV.items.map((_, i) => i).filter((i) => !used.has(i)) };
}
const invVariant = (it) => ({ d: it.desc || it.form, c: it.color || "", q: it.qty, lots: it.lots });
function invDocs(items) {
  const seen = new Set(), uniq = (arr) => arr.filter((d) => { const k = d.id || d.u; if (seen.has(k)) return false; seen.add(k); return true; });
  return { sds: uniq(items.flatMap((it) => it.sds)), ins: uniq(items.flatMap((it) => it.ins)), stab: uniq(items.flatMap((it) => it.stab)) };
}
const invFor = (items) => (items.length ? { q: items.reduce((x, it) => x + it.qty, 0), v: items.map(invVariant), d: invDocs(items) } : null);
function findLot(pid, code) {
  const ix = invIndex().map[pid]; if (!ix || !code) return null;
  for (const i of ix) { const l = INV.items[i].lots.find((x) => x.code.toLowerCase() === code.toLowerCase()); if (l) return l; }
  return null;
}
const expToDate = (e) => { const m = String(e || "").match(/^(\d{1,2})\/(\d{4})$/); if (!m) return ""; const d = new Date(Date.UTC(+m[2], +m[1], 0)); return d.toISOString().slice(0, 10); };

// ---------- domain logic ----------
const prod = (id) => S.products.find((p) => p.id === id);
const acct = (id) => S.accounts.find((a) => a.id === id);
const order = (id) => S.orders.find((o) => o.id === id);
const po = (id) => S.pos.find((p) => p.id === id);
const tierIdx = (qty, tiers) => { let i = 0; tiers.forEach((t, k) => { if (qty >= t) i = k; }); return i; };
const priceFor = (p, qty, a) => sellLadder(p, a, S.settings)[tierAt(qty, SELL_TIERS)];
const costFor = (p, qty) => costs(p, S.settings)[tierAt(qty, COST_TIERS)];
let ACTOR = null;
const ev = (doc, m) => { (doc.ev = doc.ev || []).push(ACTOR ? { t: now(), m, by: ACTOR } : { t: now(), m }); };

function buildItems(raw, a, allowOverride) {
  if (!Array.isArray(raw) || !raw.length) throw new E("Add at least one product.");
  if (raw.length > 150) throw new E("Too many lines.");
  const seen = new Set();
  return raw.map((r) => {
    const p = prod(str(r.pid, 12));
    const qty = Math.floor(num(r.qty, 0, 1e6));
    if (!p || (!p.on && !allowOverride)) throw new E("A product on this order is no longer available.");
    if (qty < 1) throw new E("Quantities must be at least 1.");
    const pkg = PACK[r.pkg] ? r.pkg : "unlabeled";
    if (seen.has(p.id + pkg)) throw new E("Duplicate line for " + p.n);
    seen.add(p.id + pkg);
    const k = PACK[pkg];
    const unit = allowOverride && r.unit != null && r.unit !== "" ? r2(num(r.unit)) : priceFor(p, qty, a);
    const it = { pid: p.id, n: p.n, f: p.f, qty, unit, pkg, per: k.per, setup: k.setup && !(k.waive && qty >= k.waive) ? k.setup : 0, lots: [] };
    if (allowOverride && r.cost != null && r.cost !== "" && Number.isFinite(Number(r.cost))) it.cost = r2(num(r.cost, 0, 1e6));
    return it;
  });
}
function totals(o) {
  let sub = 0, setup = 0, units = 0;
  o.items.forEach((i) => { sub += (i.unit + i.per) * i.qty; setup += i.setup; units += i.qty; });
  o.sub = r2(sub); o.setup = r2(setup); o.units = units;
  o.total = r2(sub + setup + (o.shipping || 0) + (o.adjust || 0));
  o.paid = r2((o.pay || []).reduce((s, p) => s + p.amount, 0));
}
function poTotals(p) {
  let sub = 0;
  p.lines.forEach((l) => { l.qty = l.need + l.extra; sub += r2(l.unit * l.qty); });
  p.sub = r2(sub); p.total = r2(sub + (p.shipping || 0));
  p.paid = r2((p.pay || []).reduce((s, x) => s + x.amount, 0));
}
function createOrder(a, body, source, admin) {
  const items = buildItems(body.items, a, admin);
  const o = {
    id: rid(), num: "SO-" + ++S.ctr.so, accountId: a.id, source, status: "new", created: now(), ts: { new: now() },
    items, shipTo: addr(body.shipTo || a.shipTo), ref: str(body.ref, 60),
    notes: str(body.notes, 2000), internal: "", shipping: 0, adjust: 0, adjustNote: "", pay: [], poId: null,
    shipCost: 0, carrier: "", tracking: "", terms: a.terms != null ? a.terms : S.settings.terms, ev: [],
  };
  totals(o);
  ev(o, source === "link" ? "Order submitted through order link" : "Order entered manually");
  S.orders.unshift(o);
  return o;
}
function setOrderStatus(o, status, why) {
  if (o.status === status) return;
  o.status = status;
  o.ts = o.ts || {};
  if (status !== "cancelled") {
    const i = O_FLOW.indexOf(status);
    O_FLOW.forEach((s, k) => { if (k > i) delete o.ts[s]; });
    o.ts[status] = now();
  }
  ev(o, why || "Status changed to " + status);
}
function setPoStatus(p, status) {
  if (p.status === status) return;
  p.status = status;
  p.ts = p.ts || {};
  const i = P_FLOW.indexOf(status);
  P_FLOW.forEach((s, k) => { if (k > i) delete p.ts[s]; });
  if (i >= 0) p.ts[status] = now();
  ev(p, "Status changed to " + status);
  const linked = S.orders.filter((o) => o.poId === p.id && o.status !== "cancelled");
  if (i >= 1 && i < 5) linked.forEach((o) => { if (o.status === "confirmed" || o.status === "new") setOrderStatus(o, "ordered", `Placed with manufacturer on ${p.num}`); });
  if (status === "received") {
    syncLots(p);
    linked.forEach((o) => { if (["new", "confirmed", "ordered"].includes(o.status)) setOrderStatus(o, "received", `Goods received from manufacturer (${p.num})`); });
  }
}
const itemLabel = (i) => `${i.n} (${i.f})`;
function itemDiff(a, b) {
  const k = (i) => i.pid + "|" + i.pkg, out = [], A = new Map(a.map((i) => [k(i), i])), B = new Map(b.map((i) => [k(i), i]));
  A.forEach((i, key) => { if (!B.has(key)) out.push("removed " + itemLabel(i) + " ×" + i.qty); });
  B.forEach((i, key) => { const w = A.get(key); if (!w) out.push("added " + itemLabel(i) + " ×" + i.qty); else { if (w.qty !== i.qty) out.push(`${i.n} ${w.qty}→${i.qty}`); if (Math.abs(w.unit - i.unit) > 0.004) out.push(`${i.n} price ${w.unit.toFixed(2)}→${i.unit.toFixed(2)}`); } });
  return out.join("; ") || "no changes";
}
// Rebuild a PO's lines from its linked orders, keeping extra stock, lots and expiry per product.
function syncPO(p, why) {
  const need = {};
  S.orders.filter((o) => o.poId === p.id && o.status !== "cancelled").forEach((o) => o.items.forEach((i) => { need[i.pid] = (need[i.pid] || 0) + i.qty; }));
  const old = p.lines, pids = [...new Set([...old.filter((l) => l.extra > 0).map((l) => l.pid), ...Object.keys(need)])];
  p.lines = pids.map((pid) => { const was = old.find((l) => l.pid === pid) || {}, pr = prod(pid), ex = was.extra || 0, q = (need[pid] || 0) + ex;
    return { ...was, pid, n: pr ? pr.n : was.n, f: pr ? pr.f : was.f, need: need[pid] || 0, extra: ex, qty: q, unit: was.unit || 0, lot: was.lot || "", exp: was.exp || "" }; }).filter((l) => l.qty > 0);
  priceLines(p); syncLots(p);
  if (p.status !== "draft") { p.changed = now(); p.ack = null; }
  ev(p, why + (p.status !== "draft" ? " — already sent: confirm the change with the manufacturer" : ""));
}
function syncLots(p) {
  S.orders.filter((o) => o.poId === p.id).forEach((o) => o.items.forEach((it) => {
    const l = p.lines.find((x) => x.pid === it.pid);
    it.lots = l && l.lot ? [{ lot: l.lot, exp: l.exp || "", po: p.num }] : [];
  }));
}
const tierArg = (v, d) => (v === "auto" ? "auto" : v != null && v !== "" && Number.isFinite(Number(v)) ? Math.min(5, Math.max(0, Math.floor(Number(v)))) : d);
const tierName = (t) => (t === "auto" ? "quantity-based tiers" : COST_LABEL(t) + " pricing");
function priceLines(p) {
  p.lines.forEach((l) => { const pr = prod(l.pid); if (!pr) return; const c = poCost(pr, l.qty, p.tier, p.discount, S.settings); l.base = c.base; l.unit = c.unit; l.proj = c.proj; l.ci = c.ci; });
  poTotals(p);
}
function addrKey(a) { return a ? [a.line1, a.line2, a.city, a.state, a.zip].map((x) => String(x || "").trim().toLowerCase()).join("|") : ""; }
function shipOf(o) { const a = S.accounts.find((x) => x.id === o.accountId) || {}; return { name: o.shipTo?.name || a.company || a.name || "", line1: o.shipTo?.line1 || "", line2: o.shipTo?.line2 || "", city: o.shipTo?.city || "", state: o.shipTo?.state || "", zip: o.shipTo?.zip || "", country: o.shipTo?.country || "", attn: o.cust ? o.cust.name || "" : a.company ? a.name || "" : "", phone: o.shipTo?.phone || (o.cust ? o.cust.phone : a.phone) || "" }; }
// One destination across the PO's orders → drop-ship there. Mixed destinations or extra stock → ship to us.
function defaultShipTo(os, extraUnits) {
  const keys = new Set(os.map((o) => addrKey(o.shipTo)).filter((k) => k.replace(/\|/g, "")));
  if (os.length && keys.size === 1 && !extraUnits && os.every((o) => addrKey(o.shipTo).replace(/\|/g, ""))) return { ...shipOf(os[0]), drop: true };
  return { ...S.settings.company, drop: false };
}
function createPO(body) {
  const ids = Array.isArray(body.orderIds) ? body.orderIds : [];
  const os = ids.map(order).filter((o) => o && !o.poId && o.status !== "cancelled");
  const extra = body.extra || {};
  const need = {};
  os.forEach((o) => o.items.forEach((i) => { need[i.pid] = (need[i.pid] || 0) + i.qty; }));
  Object.keys(extra).forEach((pid) => { if (prod(pid) && num(extra[pid]) > 0 && !need[pid]) need[pid] = 0; });
  const pids = Object.keys(need);
  if (!pids.length) throw new E("Select at least one order or add stock quantities.");
  const disc = body.discount == null || body.discount === "" ? num(S.settings.poDisc, 0, 100) : num(body.discount, 0, 100);
  const tier = tierArg(body.tier, S.settings.poTier);
  const p = {
    id: rid(), num: "PO-" + ++S.ctr.po, token: tok(), code: code(), status: "draft", created: now(), ts: { draft: now() }, discount: disc, tier,
    lines: pids.map((pid) => {
      const pr = prod(pid), x = Math.floor(num(extra[pid], 0, 1e6)), qty = need[pid] + x;
      return { pid, n: pr.n, f: pr.f, need: need[pid], extra: x, qty, unit: 0, lot: "", exp: "" };
    }).filter((l) => l.qty > 0),
    notes: str(body.notes, 2000) || S.settings.mfr.notes, shipping: 0, pay: [], expected: "", carrier: "", tracking: "",
    terms: S.settings.mfr.terms, shipTo: null, ev: [], ack: null,
  };
  p.shipTo = defaultShipTo(os, p.lines.reduce((t, l) => t + l.extra, 0));
  priceLines(p);
  ev(p, p.shipTo.drop ? `Ships direct to ${p.shipTo.name || "client"}` : `Ships to ${S.settings.company.name}`);
  ev(p, `Priced at ${tierName(tier)}${disc ? " less " + disc + "%" : ""}`);
  ev(p, `Purchase order created from ${os.length} client order${os.length === 1 ? "" : "s"}`);
  os.forEach((o) => { o.poId = p.id; ev(o, `Added to manufacturer ${p.num}`); });
  S.pos.unshift(p);
  return p;
}
function addPay(doc, b) {
  const amount = r2(num(b.amount, -1e7, 1e7));
  if (!amount) throw new E("Enter a payment amount.");
  doc.pay = doc.pay || [];
  doc.pay.push({ id: rid(4), date: str(b.date, 10) || now().slice(0, 10), amount, method: str(b.method, 30), ref: str(b.ref, 80) });
  ev(doc, `Payment recorded: $${amount.toFixed(2)}${b.method ? " via " + str(b.method, 30) : ""}`);
}
// ---------- partner (reseller) customers ----------
// A partner account can create links for its own customers. Customers see prices between the partner's own price
// (never lower) and the list price; their orders are billed to the partner and wait for the partner's review.
const custByKey = (t) => S.custs.find((c) => c.active && c.code && linkKey(c) === t);
const custParent = (c) => S.accounts.find((a) => a.id === c.parentId && a.active && a.reseller);
function custLadder(p, c, parent) { const mine = sellLadder(p, { discount: c.disc }, S.settings), floor = sellLadder(p, parent, S.settings); return mine.map((v, i) => Math.max(v, floor[i])); }
function custTotals(o) {
  let sub = 0; o.items.forEach((i) => { if (i.cu == null) i.cu = i.unit; sub += (i.cu + i.per) * i.qty; });
  o.csub = r2(sub); o.ctotal = r2(sub + o.setup);
}
function createCustOrder(c, parent, b) {
  const o = createOrder(parent, b, "customer", false);
  o.items.forEach((it) => { const p = prod(it.pid); it.cu = it.cu0 = custLadder(p, c, parent)[tierAt(it.qty, SELL_TIERS)]; });
  o.status = "partner"; o.ts = { partner: now() }; o.ev = [];
  o.cust = { id: c.id, name: c.name, company: c.company, email: c.email, phone: c.phone };
  custTotals(o);
  ev(o, `Submitted by ${c.company || c.name} through ${parent.company || parent.name}'s customer link — waiting for partner review`);
  return o;
}
const partnerOrderView = (o) => ({ id: o.id, num: o.num, created: o.created, status: o.status, ts: o.ts, cust: o.cust, shipTo: o.shipTo, notes: o.notes, ref: o.ref, carrier: o.carrier, tracking: o.tracking, total: o.total, ctotal: o.ctotal, setup: o.setup, units: o.units, pnote: o.pnote || "",
  items: o.items.map((i) => ({ n: i.n, f: i.f, qty: i.qty, unit: i.unit, per: i.per, setup: i.setup, pkg: i.pkg, cu: i.cu, cu0: i.cu0, lots: i.lots })) });
function partnerData(a) {
  const mine = S.orders.filter((o) => o.accountId === a.id && o.cust);
  return {
    custs: S.custs.filter((c) => c.parentId === a.id).map((c) => ({ id: c.id, name: c.name, company: c.company, email: c.email, phone: c.phone, disc: c.disc, active: c.active, shipTo: c.shipTo, link: "/" + linkKey(c), orders: mine.filter((o) => o.cust.id === c.id).length, created: c.created })),
    orders: mine.slice(0, 80).map(partnerOrderView),
  };
}
// What a customer sees about their own order: their own prices only, never the partner's or ours.
const custOrderView = (o) => ({ num: o.num, created: o.created, status: o.status === "partner" ? "new" : o.status, ts: o.status === "partner" ? { new: o.ts.partner } : o.ts, total: o.ctotal, paid: null, units: o.units, ref: o.ref, carrier: o.carrier, tracking: o.tracking,
  items: o.items.map((i) => ({ n: i.n, f: i.f, qty: i.qty, unit: i.cu, per: i.per, setup: i.setup, pkg: i.pkg, lots: i.lots })), sub: o.csub, setup: o.setup, shipping: 0, adjust: 0 });
function hook(o, a) {
  const u = S.settings.webhook;
  if (!u || !/^https:\/\//.test(u)) return;
  fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "order.created", number: o.num, account: a.name, company: a.company, email: a.email, total: o.total, units: o.units, items: o.items.map((i) => ({ name: i.n, format: i.f, qty: i.qty, unit: i.unit })) }) }).catch(() => {});
}

class E extends Error {}

const ACT = {
  "account.save"(b) {
    const x = b.acct || {};
    let a = x.id && acct(x.id);
    if (!a) { a = { id: rid(), token: tok(), code: code(), created: now(), active: true }; S.accounts.unshift(a); }
    if (!str(x.name) && !str(x.company)) throw new E("Give the account a name or company.");
    Object.assign(a, { name: str(x.name), company: str(x.company), email: str(x.email).toLowerCase(), phone: str(x.phone, 40), type: ["client", "partner", "vendor"].includes(x.type) ? x.type : "client", discount: num(x.discount, 0, 90), tierDisc: Array.isArray(x.tierDisc) && x.tierDisc.some((v) => !blank(v)) ? SELL_TIERS.map((_, i) => (blank(x.tierDisc[i]) ? null : num(x.tierDisc[i], 0, 90))) : null, terms: Math.floor(num(x.terms, 0, 365)), shipTo: addr(x.shipTo), notes: str(x.notes, 2000), active: x.active !== false, pending: false });
    if ("reseller" in x) a.reseller = !!x.reseller;
    const sl = slugify(str(x.slug, 60) || a.company || a.name);
    if (sl !== a.slug) { a.slug = sl; if (!a.code) a.code = code(); }
  },
  "cust.toggle"(b) { const c = S.custs.find((x) => x.id === b.id); if (c) c.active = !c.active; },
  "account.rotate"(b) { const a = acct(b.id); if (a) { a.token = tok(); a.code = code(); } },
  "account.del"(b) {
    if (S.orders.some((o) => o.accountId === b.id)) throw new E("This account has orders. Turn its link off instead of deleting it.");
    S.accounts = S.accounts.filter((a) => a.id !== b.id);
  },
  "order.create"(b) {
    const a = acct(b.accountId); if (!a) throw new E("Choose an account.");
    const x = b.past;
    if (x && typeof x === "object") {
      const d = str(x.date, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d))) throw new E("Enter the date the order was placed.");
      if (d > now().slice(0, 10)) throw new E("A past order's date can't be in the future.");
      const st = O_FLOW.includes(x.status) && x.status !== "new" ? x.status : "delivered";
    }
    const o = createOrder(a, b, "manual", true);
    if (x && typeof x === "object") {
      const d = str(x.date, 10), st = O_FLOW.includes(x.status) && x.status !== "new" ? x.status : "delivered", at = d + "T12:00:00.000Z";
      o.created = at; o.status = st; o.hist = true; o.ts = {};
      O_FLOW.slice(0, O_FLOW.indexOf(st) + 1).forEach((k) => (o.ts[k] = at));
      if (x.carrier || x.tracking) { o.carrier = str(x.carrier, 40); o.tracking = str(x.tracking, 80); }
      o.shipping = r2(num(x.shipping, 0, 1e6));
      totals(o);
      o.ev = [{ t: now(), m: `Entered as a past order (placed ${d}, ${st})`, ...(ACTOR ? { by: ACTOR } : {}) }];
      const paid = x.paid === "full" ? o.total : x.paid === "part" ? r2(num(x.paidAmount, 0, o.total)) : 0;
      if (paid > 0) addPay(o, { amount: paid, date: str(x.paidDate, 10) || d, method: str(x.method, 30) || "Recorded" });
      totals(o);
      S.orders.sort((p, q) => String(q.created).localeCompare(String(p.created)));
    }
    return { id: o.id };
  },
  "order.update"(b) {
    const o = order(b.id); if (!o) throw new E("Order not found.");
    const x = b.patch || {};
    if (x.items) {
      if (o.status === "cancelled") throw new E("This order is cancelled.");
      const p = o.poId && po(o.poId);
      if (p && p.status === "received") throw new E(`${p.num} has already been received, so its items can't change. Record the difference with an adjustment instead.`);
      const old = o.items, items = buildItems(x.items, acct(o.accountId), true);
      if (!items.length) throw new E("An order needs at least one item. Cancel it instead.");
      items.forEach((it) => { const was = old.find((y) => y.pid === it.pid && y.pkg === it.pkg) || old.find((y) => y.pid === it.pid); if (was) { it.lots = was.lots || []; if (was.cost != null && it.cost == null) it.cost = was.cost; if (o.cust && was.qty === it.qty) { it.cu = was.cu; it.cu0 = was.cu0; } } });
      o.items = items;
      if (o.cust) { const c = S.custs.find((y) => y.id === o.cust.id), par = acct(o.accountId); o.items.forEach((it) => { if (it.cu != null) { it.cu = Math.max(it.cu, it.unit); return; } const pr = prod(it.pid); it.cu = it.cu0 = c && par && pr ? custLadder(pr, c, par)[tierAt(it.qty, SELL_TIERS)] : it.unit; }); }
      ev(o, "Items changed: " + itemDiff(old, o.items) + (x.reason ? " — " + str(x.reason, 200) : ""));
      if (p && p.status !== "cancelled") syncPO(p, `${o.num} items changed: ${itemDiff(old, o.items)}`);
    }
    if (x.shipTo) o.shipTo = addr(x.shipTo);
    ["notes", "internal", "adjustNote", "ref", "carrier", "tracking"].forEach((k) => { if (k in x) o[k] = str(x[k], 2000); });
    if ("shipping" in x) o.shipping = r2(num(x.shipping, 0, 1e6));
    if ("shipCost" in x) o.shipCost = r2(num(x.shipCost, 0, 1e6));
    if ("adjust" in x) o.adjust = r2(num(x.adjust, -1e6, 1e6));
    if ("terms" in x) o.terms = Math.floor(num(x.terms, 0, 365));
    totals(o); if (o.cust) custTotals(o);
  },
  "order.status"(b) {
    const o = order(b.id); if (!o) throw new E("Order not found.");
    if (![...O_FLOW, "cancelled"].includes(b.status)) throw new E("Unknown status.");
    if (b.carrier != null) o.carrier = str(b.carrier, 40);
    if (b.tracking != null) o.tracking = str(b.tracking, 80);
    setOrderStatus(o, b.status, b.status === "shipped" ? `Shipped${o.carrier ? " via " + o.carrier : ""}${o.tracking ? " · " + o.tracking : ""}` : null);
  },
  "order.pay"(b) { const o = order(b.id); if (!o) throw new E("Order not found."); addPay(o, b); totals(o); },
  "order.unpay"(b) { const o = order(b.id); if (o) { o.pay = o.pay.filter((p) => p.id !== b.payId); ev(o, "Payment removed"); totals(o); } },
  "order.unlink"(b) { const o = order(b.id); if (o && o.poId) { const p = po(o.poId); o.poId = null; o.items.forEach((i) => (i.lots = [])); if (p) { p.lines.forEach((l) => { const q = o.items.filter((i) => i.pid === l.pid).reduce((s, i) => s + i.qty, 0); l.need = Math.max(0, l.need - q); }); p.lines = p.lines.filter((l) => l.need + l.extra > 0); poTotals(p); ev(p, `${o.num} removed`); } ev(o, "Removed from purchase order"); if (o.status === "ordered") setOrderStatus(o, "confirmed"); } },
  "order.del"(b) { const o = order(b.id); if (!o) return; if (o.poId) throw new E("Remove this order from its purchase order first."); S.orders = S.orders.filter((x) => x.id !== b.id); },
  "po.create"(b) { createPO(b); },
  "po.update"(b) {
    const p = po(b.id); if (!p) throw new E("PO not found.");
    const x = b.patch || {};
    ["notes", "expected", "carrier", "tracking"].forEach((k) => { if (k in x) p[k] = str(x[k], 2000); });
    if ("shipping" in x) p.shipping = r2(num(x.shipping, 0, 1e6));
    if ("terms" in x) p.terms = Math.floor(num(x.terms, 0, 365));
    if (x.shipTo && typeof x.shipTo === "object") {
      const t = x.shipTo, f = (k, n) => str(t[k], n || 120);
      p.shipTo = { name: f("name"), attn: f("attn"), line1: f("line1"), line2: f("line2"), city: f("city", 80), state: f("state", 40), zip: f("zip", 20), country: f("country", 60), phone: f("phone", 40), drop: !!t.drop };
      ev(p, `Ship-to changed to ${p.shipTo.name || p.shipTo.line1 || "—"}${p.shipTo.city ? ", " + p.shipTo.city : ""}`);
    }
    if (Array.isArray(x.lines)) x.lines.forEach((u) => {
      const l = p.lines.find((y) => y.pid === u.pid); if (!l) return;
      if ("lot" in u) { l.lot = str(u.lot, 60); const fl = findLot(l.pid, l.lot); if (fl && !("exp" in u) && !l.exp) l.exp = expToDate(fl.exp); }
      if ("exp" in u) l.exp = str(u.exp, 10);
      if (p.status === "draft" && "extra" in u) l.extra = Math.floor(num(u.extra, 0, 1e6));
      if ("unit" in u) l.unit = r2(num(u.unit, 0, 1e6));
    });
    poTotals(p); syncLots(p);
  },
  "po.reprice"(b) {
    const p = po(b.id); if (!p) throw new E("PO not found.");
    if (["received", "cancelled"].includes(p.status)) throw new E("This PO is " + p.status + " and can't be re-priced.");
    p.tier = tierArg(b.tier, p.tier ?? S.settings.poTier); p.discount = num(b.discount, 0, 100);
    priceLines(p); ev(p, `Re-priced at ${tierName(p.tier)}${p.discount ? " less " + p.discount + "%" : ""}`);
  },
  "po.status"(b) { const p = po(b.id); if (!p) throw new E("PO not found."); if (![...P_FLOW, "cancelled"].includes(b.status)) throw new E("Unknown status."); setPoStatus(p, b.status); },
  "po.pay"(b) { const p = po(b.id); if (!p) throw new E("PO not found."); addPay(p, b); poTotals(p); },
  "po.unpay"(b) { const p = po(b.id); if (p) { p.pay = p.pay.filter((x) => x.id !== b.payId); ev(p, "Payment removed"); poTotals(p); } },
  "po.del"(b) {
    const p = po(b.id); if (!p) return;
    if (p.status !== "draft" && p.status !== "cancelled") throw new E("Only draft or cancelled POs can be deleted.");
    S.orders.forEach((o) => { if (o.poId === p.id) { o.poId = null; o.items.forEach((i) => (i.lots = [])); ev(o, `${p.num} deleted — needs a new purchase order`); if (o.status === "ordered") setOrderStatus(o, "confirmed"); } });
    S.pos = S.pos.filter((x) => x.id !== p.id);
  },
  "product.save"(b) {
    const x = b.p || {}; let p = prod(x.id);
    if (!p) { if (!str(x.n)) throw new E("Name the product."); p = { id: "x" + rid(3), cost: [0, 0, 0], cx: [null, null, null], w: [0, 0, 0, 0, 0, 0, 0], on: true }; S.products.push(p); }
    Object.assign(p, { n: str(x.n, 120) || p.n, f: str(x.f, 60) || p.f || "Other", c: str(x.c, 80) || p.c || "Other", on: x.on !== false });
    if (Array.isArray(x.cost) && x.cost.length === 3) p.cost = x.cost.map((v) => r2(num(v)));
    if (Array.isArray(x.cx) && x.cx.length === 3) p.cx = x.cx.map((v) => (blank(v) ? null : r2(num(v))));
    if (Array.isArray(x.w) && x.w.length === 7) p.w = x.w.map((v) => r2(num(v)));
  },
  "settings.save"(b) {
    const x = b.s || {}, s = S.settings;
    const flat = (src, keys) => { const o = {}; keys.forEach((k) => (o[k] = str((src || {})[k], k === "notes" ? 2000 : 200))); return o; };
    s.company = flat(x.company, ["name", "email", "phone", "line1", "line2", "city", "state", "zip", "country", "site"]);
    s.mfr = { ...flat(x.mfr, ["name", "contact", "email", "phone", "line1", "line2", "city", "state", "zip", "country", "notes"]), terms: Math.floor(num(x.mfr?.terms, 0, 365)) };
    s.terms = Math.floor(num(x.terms, 0, 365)); s.moq = Math.floor(num(x.moq, 1, 1e5)); s.publicLink = !!x.publicLink;
    if ("floor" in x) s.floor = num(x.floor, 0, 60);
    if ("proj" in x) s.proj = num(x.proj, 0, 15);
    if ("step" in x) s.step = num(x.step, 0, 25);
    if ("protBasis" in x) s.protBasis = x.protBasis === "sheet" ? "sheet" : "po";
    if (x.packCost) Object.keys(PACK_COST0).forEach((k) => { s.packCost[k] = { per: r2(num(x.packCost[k]?.per, 0, 1e4)), setup: r2(num(x.packCost[k]?.setup, 0, 1e6)) }; });
    if ("invUrl" in x) { const iu = str(x.invUrl, 500); s.invUrl = /^https:\/\/[^\s"'<>]+$/.test(iu) ? iu : ""; }
    if ("invNote" in x) s.invNote = str(x.invNote, 300);
    if ("poTier" in x) s.poTier = tierArg(x.poTier, s.poTier ?? 2);
    if ("poDisc" in x) s.poDisc = num(x.poDisc, 0, 100);
    if ("base" in x) { const bse = str(x.base, 200).replace(/\/+$/, ""); s.base = /^https:\/\/[\w.-]+$/.test(bse) ? bse : ""; }
    s.webhook = /^https:\/\//.test(str(x.webhook, 500)) ? str(x.webhook, 500) : ""; s.invoiceNote = str(x.invoiceNote, 2000);
  },
  "user.invite"(b) {
    const name = str(b.name, 80), email = str(b.email, 200).toLowerCase();
    if (!name) throw new E("Enter their name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new E("Enter a valid email.");
    if (findUserByEmail(email)) throw new E("Someone on the team already uses that email.");
    S.users.push({ id: rid(), name, email, role: "admin", salt: "", hash: "", created: now(), invite: newInvite() });
  },
  "user.reinvite"(b) { const u = S.users.find((x) => x.id === b.id); if (!u) throw new E("Not found."); if (u.role === "owner") throw new E("Use 'Change password' for the owner account."); u.invite = newInvite(); },
  "user.remove"(b, me) {
    const u = S.users.find((x) => x.id === b.id); if (!u) return;
    if (u.role === "owner") throw new E("The owner account can't be removed.");
    if (u.id === me.id) throw new E("You can't remove yourself.");
    S.users = S.users.filter((x) => x.id !== u.id);
    Object.keys(S.sessions).forEach((k) => { if (S.sessions[k] && S.sessions[k].uid === u.id) delete S.sessions[k]; });
  },
  "user.self"(b, me) {
    const email = str(b.email, 200).toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new E("Enter a valid email.");
    const other = email && findUserByEmail(email); if (other && other.id !== me.id) throw new E("Someone else on the team uses that email.");
    if (!email && me.role !== "owner") throw new E("Your email is needed to sign in.");
    me.name = str(b.name, 80) || me.name; me.email = email;
  },
  "guide.save"(b) {
    const x = b.g || {}, g = (S.settings.guide = S.settings.guide || { on: true, cats: {}, fam: {} });
    if ("on" in x) g.on = !!x.on;
    const keep = (src, defs) => { const out = {}; Object.keys(src || {}).slice(0, 300).forEach((k) => { const v = str(src[k], 600); if (v && v !== defs[k]) out[str(k, 80)] = v; }); return out; };
    if (x.cats) g.cats = keep(x.cats, GUIDE_DEFAULTS.cats);
    if (x.fam) g.fam = keep(x.fam, GUIDE_DEFAULTS.fam);
  },
  "settings.rotatePublic"() { S.settings.publicToken = tok(); },
};

// ---------- http ----------
const SEC = { "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow", "strict-transport-security": "max-age=31536000" };
const CSP = "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const json = (d, status = 200, extra = {}) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...SEC, ...extra } });
const page = (name) => new Response(Buffer.from(ASSETS[name], "base64"), { headers: { "content-type": "text/html; charset=utf-8", "content-encoding": "gzip", "cache-control": "no-cache", "content-security-policy": CSP, ...SEC } });
const hits = new Map();
function limited(key, max, ms) {
  const t = Date.now(), a = (hits.get(key) || []).filter((x) => t - x < ms);
  a.push(t); hits.set(key, a);
  if (hits.size > 5000) hits.clear();
  return a.length > max;
}
const ipOf = (req, srv) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || srv.requestIP(req)?.address || "?";
const cookie = (req) => (req.headers.get("cookie") || "").match(/(?:^|;\s*)mdw_s=([\w-]+)/)?.[1];
function authed(req) {
  const c = cookie(req); if (!c) return null;
  const s = S.sessions[sha(c)]; if (!s || typeof s !== "object") return null;
  if (s.exp < Date.now()) { delete S.sessions[sha(c)]; return null; }
  const u = S.users.find((x) => x.id === s.uid && x.hash);
  if (!u) { delete S.sessions[sha(c)]; return null; }
  return u;
}
const pubUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, created: u.created, last: u.last || null, pending: !u.hash, invite: u.invite && u.invite.exp > Date.now() ? u.invite.t : null, inviteExp: u.invite ? u.invite.exp : null });
const findUserByEmail = (e) => { e = str(e, 200).toLowerCase(); return e ? S.users.find((u) => u.email && u.email.toLowerCase() === e) : null; };
const newInvite = () => ({ t: tok(), exp: Date.now() + 7 * 864e5 });
const hashPw = (pw, salt) => scryptSync(pw, salt, 32).toString("hex");
function newSession(req, u) {
  const t = tok(), secure = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  Object.keys(S.sessions).forEach((k) => { const v = S.sessions[k]; if (!v || typeof v !== "object" || v.exp < Date.now()) delete S.sessions[k]; });
  S.sessions[sha(t)] = { exp: Date.now() + 30 * 864e5, uid: u.id }; u.last = now(); save();
  return { "set-cookie": `mdw_s=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure ? "; Secure" : ""}` };
}
function invAdmin() {
  const { map, extra } = invIndex();
  const byPid = {}; Object.keys(map).forEach((pid) => { const its = map[pid].map((i) => INV.items[i]); byPid[pid] = { q: its.reduce((x, it) => x + it.qty, 0), lots: its.flatMap((it) => it.lots.map((l) => ({ code: l.code, exp: l.exp, qty: l.qty, d: it.desc }))) }; });
  return { at: INV.at, fetched: INV.fetched, err: INV.err, count: INV.items.length, byPid, extra: extra.map((i) => { const it = INV.items[i]; return { name: it.name, dose: it.dose, form: it.form, desc: it.desc, qty: it.qty }; }) };
}
const adminState = (me) => ({ custs: S.custs, guideDefaults: GUIDE_DEFAULTS, me: me ? pubUser(me) : null, users: S.users.map(pubUser), inv: invAdmin(), settings: S.settings, products: S.products, accounts: S.accounts, orders: S.orders, pos: S.pos, durable: DURABLE, publicUrl: PUBLIC_URL, tiers: SELL_TIERS, costTiers: COST_TIERS, pack: PACK, now: now() });
function guideMerged() {
  const g = S.settings.guide || {};
  return { on: g.on !== false, cats: { ...GUIDE_DEFAULTS.cats, ...(g.cats || {}) }, fam: { ...GUIDE_DEFAULTS.fam, ...(g.fam || {}) }, capCat: GUIDE_DEFAULTS.capCat, pack: PACK };
}
function portalData(a, cv) {
  const c = S.settings.company, ix = invIndex(), cu = cv && cv.c, par = cv && cv.parent;
  return {
    brand: cv ? { name: par.company || par.name, email: par.email, phone: par.phone, site: "" } : { name: c.name, email: c.email, phone: c.phone, site: c.site }, tiers: TIERS, pack: PACK, note: S.settings.invoiceNote,
    account: cv ? { name: cu.name, company: cu.company, email: cu.email, phone: cu.phone, type: "customer", discount: cu.disc > 0, shipTo: cu.shipTo } : a ? { name: a.name, company: a.company, email: a.email, phone: a.phone, type: a.type, discount: !!(a.discount || (a.tierDisc || []).some((v) => v)), shipTo: a.shipTo, reseller: !!a.reseller } : null,
    partner: a && a.reseller ? partnerData(a) : null,
    products: S.products.filter((p) => p.on).map((p) => ({ id: p.id, f: p.f, c: p.c, n: p.n, p: cv ? custLadder(p, cu, par) : sellLadder(p, a, S.settings), inv: invFor((ix.map[p.id] || []).map((i) => INV.items[i])) })),
    invAt: INV.at, invNote: S.settings.invNote, guide: guideMerged(),
    invExtra: ix.extra.map((i) => { const it = INV.items[i]; return { name: it.name, dose: it.dose, form: it.form, inv: invFor([it]) }; }),
    orders: cv ? S.orders.filter((o) => o.cust && o.cust.id === cu.id).slice(0, 40).map(custOrderView) : a ? S.orders.filter((o) => o.accountId === a.id).slice(0, 40).map((o) => ({ cust: o.cust ? o.cust.company || o.cust.name : null, num: o.num, created: o.created, status: o.status, ts: o.ts, total: o.total, paid: o.paid, units: o.units, ref: o.ref, carrier: o.carrier, tracking: o.tracking, items: o.items.map((i) => ({ n: i.n, f: i.f, qty: i.qty, unit: i.unit, per: i.per, setup: i.setup, pkg: i.pkg, lots: i.lots })), sub: o.sub, setup: o.setup, shipping: o.shipping, adjust: o.adjust })) : [],
  };
}
async function body(req) {
  if (!(req.headers.get("content-type") || "").includes("application/json")) throw new E("Bad request.");
  const t = await req.text();
  if (t.length > 400000) throw new E("Request too large.");
  return JSON.parse(t || "{}");
}

async function handle(req, srv) {
  const url = new URL(req.url), path = url.pathname, m = req.method, ip = ipOf(req, srv);
  if (m === "GET") {
    if (path === "/health") return json({ ok: true, durable: DURABLE });
    if (path === "/") return new Response(null, { status: 302, headers: { location: "/admin" } });
    if (path === "/admin" || /^\/join\/[\w-]{10,}$/.test(path)) return page("admin");
    if (path === "/order" || path === "/wholesale" || /^\/(o|po)\/[\w-]{6,}$/.test(path)) return page("portal");
    const pm = path.match(/^\/([a-z0-9][a-z0-9-]{4,60})\/?$/);
    if (pm && !RESERVED.has(pm[1])) return page("portal");
    if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n");
  }
  if (!path.startsWith("/api/")) return new Response("Not found", { status: 404, headers: SEC });
  if (m === "POST") {
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== (req.headers.get("x-forwarded-host") || req.headers.get("host"))) return json({ error: "Bad origin." }, 403);
  }
  // --- session ---
  if (path === "/api/session" && m === "GET") { const u = authed(req); return json({ setup: !S.users.some((x) => x.role === "owner"), authed: !!u }); }
  if (path === "/api/join" && m === "GET") {
    const t = str(url.searchParams.get("t"), 80), u = t && S.users.find((x) => x.invite && x.invite.t === t && x.invite.exp > Date.now());
    if (!u) return json({ error: "This invite link has expired or was already used. Ask for a new one." }, 404);
    return json({ name: u.name, email: u.email, company: S.settings.company.name, reset: !!u.hash });
  }
  if (path === "/api/join" && m === "POST") {
    if (limited("j" + ip, 10, 9e5)) return json({ error: "Too many attempts. Try again in 15 minutes." }, 429);
    const b = await body(req), t = str(b.t, 80), u = t && S.users.find((x) => x.invite && x.invite.t === t && x.invite.exp > Date.now());
    if (!u) return json({ error: "This invite link has expired or was already used. Ask for a new one." }, 404);
    if (str(b.password, 200).length < 10) return json({ error: "Use at least 10 characters." }, 400);
    u.salt = rid(16); u.hash = hashPw(String(b.password), u.salt); u.invite = null;
    Object.keys(S.sessions).forEach((k) => { if (S.sessions[k] && S.sessions[k].uid === u.id) delete S.sessions[k]; });
    return json({ ok: true }, 200, newSession(req, u));
  }
  if (path === "/api/setup" && m === "POST") {
    if (limited("s" + ip, 8, 9e5)) return json({ error: "Too many attempts. Try again in 15 minutes." }, 429);
    const b = await body(req);
    if (S.users.some((x) => x.role === "owner")) return json({ error: "Already set up." }, 400);
    const a = Buffer.from(sha(str(b.code))), c = Buffer.from(sha(SETUP_CODE));
    if (!SETUP_CODE || !timingSafeEqual(a, c)) return json({ error: "That setup code is not right." }, 403);
    if (str(b.password, 200).length < 10) return json({ error: "Use at least 10 characters." }, 400);
    const salt = rid(16), owner = { id: rid(), name: str(b.name, 80) || "Owner", email: str(b.email, 200).toLowerCase(), role: "owner", salt, hash: hashPw(String(b.password), salt), created: now(), invite: null };
    S.users.push(owner);
    return json({ ok: true }, 200, newSession(req, owner));
  }
  if (path === "/api/login" && m === "POST") {
    if (limited("l" + ip, 8, 9e5)) return json({ error: "Too many attempts. Try again in 15 minutes." }, 429);
    const b = await body(req);
    if (!S.users.length) return json({ error: "Not set up yet." }, 400);
    const email = str(b.email, 200).toLowerCase();
    // The owner may sign in with just the password (that's how it worked before team accounts).
    const u = email ? findUserByEmail(email) : S.users.find((x) => x.role === "owner");
    const salt = u && u.hash ? u.salt : "x", want = u && u.hash ? u.hash : hashPw("x", "y");
    const h = Buffer.from(hashPw(String(b.password || ""), salt)), g = Buffer.from(want);
    if (!u || !u.hash || !timingSafeEqual(h, g)) return json({ error: email ? "Email or password is wrong." : "Wrong password. Team members: enter your email too." }, 403);
    hits.delete("l" + ip);
    return json({ ok: true }, 200, newSession(req, u));
  }
  // --- public: order links ---
  let mm;
  if ((mm = path.match(/^\/api\/p\/([\w-]{6,})\/(cust|review)$/)) && m === "POST") {
    const a = S.accounts.find((x) => x.active && x.reseller && (x.token === mm[1] || (x.code && linkKey(x) === mm[1])));
    if (!a) return json({ error: "This link can't manage customers." }, 404);
    if (limited("pr" + ip, 120, 36e5)) return json({ error: "Too many changes. Try again later." }, 429);
    const b = await body(req);
    ACTOR = (a.company || a.name) + " (partner)";
    try {
      if (mm[2] === "cust") {
        const x = b.cust || {};
        let c = x.id && S.custs.find((y) => y.id === x.id && y.parentId === a.id);
        if (x.id && !c) throw new E("Customer not found.");
        if (!str(x.name) && !str(x.company)) throw new E("Enter the customer's name or company.");
        if (!c) { if (S.custs.filter((y) => y.parentId === a.id).length >= 500) throw new E("Too many customer links."); c = { id: rid(), parentId: a.id, code: code(), created: now(), active: true }; S.custs.push(c); }
        Object.assign(c, { name: str(x.name, 80), company: str(x.company, 120), email: str(x.email, 200).toLowerCase(), phone: str(x.phone, 40), disc: num(x.disc, 0, 90), shipTo: addr(x.shipTo) });
        if ("active" in x) c.active = !!x.active;
        if (!c.slug || x.rename) c.slug = slugify(c.company || c.name);
      } else {
        const o = S.orders.find((y) => y.id === b.id && y.accountId === a.id && y.cust);
        if (!o) throw new E("Order not found.");
        if (o.status !== "partner") throw new E("This order was already released.");
        if (Array.isArray(b.lines)) b.lines.forEach((u) => { const it = o.items[Number(u.i)]; if (it && u.cu != null && u.cu !== "") it.cu = Math.max(it.unit, r2(num(u.cu, 0, 1e6))); });
        if ("pnote" in b) o.pnote = str(b.pnote, 1000);
        custTotals(o);
        if (b.action === "release") { o.status = "new"; o.ts = { ...o.ts, new: now() }; ev(o, `Released by partner — customer total ${"$" + o.ctotal.toFixed(2)}`); hook(o, a); }
        else if (b.action === "decline") { o.status = "cancelled"; ev(o, "Declined by partner"); }
        else ev(o, "Customer pricing updated by partner");
      }
    } finally { ACTOR = null; }
    save();
    return json(portalData(a));
  }
  if ((mm = path.match(/^\/api\/p\/([\w-]{6,})(\/order)?$/))) {
    const t = mm[1], pub = S.settings.publicLink && (t === "wholesale" || t === S.settings.publicToken);
    const a = pub ? null : S.accounts.find((x) => x.active && (x.token === t || (x.code && linkKey(x) === t)));
    const cu = !pub && !a ? custByKey(t) : null, par = cu && custParent(cu);
    if (cu && par) {
      if (m === "GET" && !mm[2]) return json(portalData(null, { c: cu, parent: par }));
      if (m === "POST" && mm[2]) {
        if (limited("o" + ip, 12, 36e5)) return json({ error: "Too many orders from this connection. Please try again later." }, 429);
        const b = await body(req);
        if (b.hp) return json({ ok: true, num: "SO-0" });
        const sh = addr(b.shipTo);
        if (!sh.line1 || !sh.city) throw new E("Please enter a shipping address.");
        buildItems(b.items, null, false);
        const o = createCustOrder(cu, par, b);
        save();
        return json({ ok: true, num: o.num, total: o.ctotal, link: null });
      }
    }
    if (!pub && !a) {
      if (limited("g" + ip, 40, 36e5)) return json({ error: "Too many attempts. Please try again later." }, 429);
      return json({ error: "This order link is not active. Please contact " + S.settings.company.name + "." }, 404);
    }
    if (m === "GET" && !mm[2]) return json(portalData(a));
    if (m === "POST" && mm[2]) {
      if (limited("o" + ip, 12, 36e5)) return json({ error: "Too many orders from this connection. Please try again later." }, 429);
      const b = await body(req);
      if (b.hp) return json({ ok: true, num: "SO-0" });
      const sh = addr(b.shipTo);
      if (!sh.line1 || !sh.city) throw new E("Please enter a shipping address.");
      buildItems(b.items, null, false);
      let who = a;
      if (!who) {
        const c = b.contact || {}, email = str(c.email).toLowerCase();
        if (!str(c.name) || !/^\S+@\S+\.\S+$/.test(email)) throw new E("Please enter your name and a valid email.");
        who = S.accounts.find((x) => x.email === email && x.pending);
        if (!who) { who = { id: rid(), token: tok(), code: code(), created: now(), active: true, pending: true, type: "client", discount: 0, terms: S.settings.terms, notes: "Came in through the new-client link.", shipTo: addr(b.shipTo) }; S.accounts.unshift(who); }
        Object.assign(who, { name: str(c.name), company: str(c.company), email, phone: str(c.phone, 40) });
        if (!who.slug) who.slug = slugify(who.company || who.name);
      }
      const o = createOrder(who, b, "link", false);
      save(); hook(o, who);
      return json({ ok: true, num: o.num, total: o.total, link: pub ? "/" + linkKey(who) : null });
    }
  }
  // --- public: manufacturer PO link ---
  if ((mm = path.match(/^\/api\/m\/([\w-]{6,})$/))) {
    const p = S.pos.find((x) => (x.token === mm[1] || (x.code && poKey(x) === mm[1])) && x.status !== "draft" && x.status !== "cancelled");
    if (!p) { if (limited("g" + ip, 40, 36e5)) return json({ error: "Too many attempts." }, 429); return json({ error: "This purchase order link is not active." }, 404); }
    const view = () => ({ brand: S.settings.company, mfr: S.settings.mfr, po: { num: p.num, status: p.status, ts: p.ts, created: p.created, changed: p.changed || null, lines: p.lines, sub: p.sub, shipping: p.shipping, total: p.total, notes: p.notes, expected: p.expected, carrier: p.carrier, tracking: p.tracking, shipTo: p.shipTo, terms: p.terms, ack: p.ack, discount: p.discount }, lots: Object.fromEntries(p.lines.map((l) => [l.pid, invAdmin().byPid[l.pid]?.lots.filter((x) => x.qty > 0).map((x) => x.code) || []])) });
    if (m === "GET") return json(view());
    if (m === "POST") {
      if (limited("m" + ip, 40, 36e5)) return json({ error: "Too many updates. Try again later." }, 429);
      const b = await body(req);
      if (p.status === "received") throw new E("This order has already been received.");
      if (b.ack && !p.ack) { p.ack = { t: now(), by: str(b.by, 80) }; ev(p, `Acknowledged by manufacturer${b.by ? " (" + str(b.by, 80) + ")" : ""}`); if (p.status === "sent") setPoStatus(p, "confirmed"); }
      if (b.expected != null) p.expected = str(b.expected, 10);
      if (Array.isArray(b.lines)) b.lines.forEach((u) => { const l = p.lines.find((y) => y.pid === u.pid); if (l) { l.lot = str(u.lot, 60); l.exp = str(u.exp, 10); const fl = !l.exp && findLot(l.pid, l.lot); if (fl) l.exp = expToDate(fl.exp); } });
      if (b.status === "production" && ["sent", "confirmed"].includes(p.status)) setPoStatus(p, "production");
      if (b.status === "shipped" && ["sent", "confirmed", "production"].includes(p.status)) { p.carrier = str(b.carrier, 40); p.tracking = str(b.tracking, 80); setPoStatus(p, "shipped"); }
      if (b.lines || b.expected != null) ev(p, "Manufacturer updated lots / dates");
      syncLots(p); save();
      return json(view());
    }
  }
  // --- admin ---
  const ME = authed(req);
  if (!ME) return json({ error: "Please sign in." }, 401);
  if (path === "/api/state" && m === "GET") return json(adminState(ME));
  if (path === "/api/inv/sync" && m === "POST") { await syncInventory(); return json(adminState(ME)); }
  if (path === "/api/backup" && m === "GET") return json({ ...S, users: S.users.map(pubUser), sessions: undefined });
  if (path === "/api/logout" && m === "POST") { delete S.sessions[sha(cookie(req))]; save(); return json({ ok: true }, 200, { "set-cookie": "mdw_s=; Path=/; Max-Age=0" }); }
  if (path === "/api/password" && m === "POST") {
    const b = await body(req);
    if (hashPw(String(b.current || ""), ME.salt) !== ME.hash) throw new E("Current password is wrong.");
    if (str(b.next, 200).length < 10) throw new E("Use at least 10 characters.");
    ME.salt = rid(16); ME.hash = hashPw(String(b.next), ME.salt);
    Object.keys(S.sessions).forEach((k) => { if (S.sessions[k] && S.sessions[k].uid === ME.id) delete S.sessions[k]; });
    return json({ ok: true }, 200, newSession(req, ME));
  }
  if (path === "/api/act" && m === "POST") {
    const b = await body(req), fn = ACT[b.a];
    if (!fn) throw new E("Unknown action.");
    ACTOR = ME.name || ME.email || "Admin";
    try { fn(b, ME); } finally { ACTOR = null; }
    save();
    return json(adminState(ME));
  }
  return json({ error: "Not found." }, 404);
}

load();
loadInventory();
syncInventory();
setInterval(syncInventory, 10 * 60 * 1000);
Bun.serve({
  port: Number(Bun.env.PORT) || 3000,
  hostname: "0.0.0.0",
  async fetch(req, srv) {
    try { return await handle(req, srv); }
    catch (e) {
      if (e instanceof E) return json({ error: e.message }, 400);
      console.error(e);
      return json({ error: "Something went wrong on our side." }, 500);
    }
  },
});
console.log("MD Wellness Operations up. durable=" + DURABLE + " dir=" + DIR);
