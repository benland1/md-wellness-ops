// Groups catalog SKUs into compound "families" (e.g. every Retatrutide vial and spray) for browsing and the guide.
const FAM_ALIAS = { selegeline: "selegiline", glutathatione: "glutathione" };
const CAT_ORDER = ["Metabolic & Weight Loss", "Healing, Recovery & Inflammation", "Longevity, Anti-Aging & Cellular Health", "Cognitive & Mood Support", "Growth Hormone Optimization", "Sexual Health", "Advanced Regenerative & Performance"];
const famName = (n) => String(n || "").split(/\s+[–—-]\s+|\s*\(/)[0].trim();
const famKey = (n) => { const k = famName(n).toLowerCase().replace(/[^a-z0-9]/g, ""); return FAM_ALIAS[k] || k; };
const fmtShort = (f) => (/vial/i.test(f) ? "Vial" : /nasal/i.test(f) ? "Nasal spray" : /oral/i.test(f) ? "Oral spray" : /cap/i.test(f) ? "Capsules" : f);
const fmtGroup = (f) => (/vial/i.test(f) ? "Vials" : /nasal/i.test(f) ? "Nasal sprays" : /oral/i.test(f) ? "Oral sprays" : /cap/i.test(f) ? "Capsules" : "Other");
function famStrength(n) {
  const cap = String(n).match(/\(([^)]*)\)\s*[–—-]?\s*(.*)$/);
  if (cap) return cap[1].replace(/\s*per\s*cap/i, "/cap") + " · 30 count";
  return String(n).split(/\s+[–—-]\s+/).slice(1).join(" – ").replace(/\s*\/\s*/g, " / ");
}
// Build families from a product list. capCat maps capsule-only family keys to a goal category.
function buildFamilies(products, capCat) {
  const by = {};
  products.forEach((p) => { const k = famKey(p.n); (by[k] = by[k] || { key: k, name: famName(p.n), items: [] }).items.push(p); });
  const fams = Object.values(by);
  fams.forEach((f) => {
    const goal = f.items.map((p) => p.c).find((c) => c && !/^capsules?$/i.test(c));
    f.cat = goal || (capCat && capCat[f.key]) || "Other";
    const order = { Vial: 0, "Nasal spray": 1, "Oral spray": 2, Capsules: 3 };
    f.items.sort((a, b) => (order[fmtShort(a.f)] ?? 9) - (order[fmtShort(b.f)] ?? 9) || parseFloat(famStrength(a.n)) - parseFloat(famStrength(b.n)));
  });
  return fams.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
}
const catRank = (c) => { const i = CAT_ORDER.indexOf(c); return i < 0 ? 99 : i; };
