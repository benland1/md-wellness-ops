// Matches the manufacturer inventory feed to catalog products. Shared by the server (and tests).
const INV_ALIAS = { glutathatione: "glutathione", selegeline: "selegiline" };
const invNorm = (s) => { const k = String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); return INV_ALIAS[k] || k; };
const invDose = (s) => String(s || "").toLowerCase().replace(/\s+/g, "").replace(/(per)?cap(sule)?s?$/, "");
const invForm = (f) => (/vial/i.test(f) ? "vial" : /cap/i.test(f) ? "cap" : "spray");
const invKey = (form, names, doses) => form + ":" + names.map((n, i) => invNorm(n) + "@" + invDose(doses[i] ?? doses[0])).sort().join("+");
const invKeyFeed = (it) => invKey(invForm(it.form), String(it.name || "").split("/"), String(it.dose || "").split("/"));
function invKeyProd(p) {
  const form = invForm(p.f);
  let name = p.n, dose = "";
  const cap = name.match(/^(.*?)\s*\(([^)]*?)\s*(?:per\s*cap|\/\s*cap)\)/i);
  if (cap) { name = cap[1]; dose = cap[2]; }
  else { const parts = name.split(/\s+[–—-]\s+/); name = parts[0]; dose = parts.slice(1).join(" "); }
  let doses = String(dose).split("/").map((s) => s.trim()).filter(Boolean);
  const unit = ((doses[doses.length - 1] || "").match(/[a-z]+$/i) || [""])[0];
  doses = doses.map((d) => (/[a-z]$/i.test(d) ? d : d + unit));
  return invKey(form, name.split("/").map((s) => s.trim()), doses.length ? doses : [""]);
}
