export const MULTIPLIERS = {
  'athirasam': 26,
  'porvalangaurundai': 30,
  'murukku': 20,
  'salt biscuit': 50,
  'osmania': 24,
  'goli soda': 24,
};

export const BULK_WEIGHTS = {
  tea: { label: 'CCB 2 Lt Tea Pkts', gramsPerPkt: 75, pktsPerBag: 50 },
  sugar: { label: 'CCB 2 Lt Sugar Pkts', gramsPerPkt: 285, pktsPerBag: 64 },
};

export const ITEM_ALIASES = {
  'b1 anarkali bun': 'Anarkali Bun',
  'b1 bun': 'Bun',
  'b1 jam bun': 'Jam Bun',
  'b1 milk gova bun': 'Gova Bun',
  'b2 banana cake': 'Banana Cake',
  'b2 carrot cake': 'Carrot Cake',
  'b2 marble cake': 'Marble Cake',
  'b3 osmania biscuit': 'Osmania',
  'b3 premium salt biscuit': 'Salt Biscuit',
  'a1 samosa': 'Samosa',
  's1 rava laddu': 'Rava Laddu',
  's1 simili urundai': 'Simili',
  'p. urandai': 'Porvalangaurundai',
  'salt bis': 'Salt Biscuit',
  'b10': 'Biscuit 10',
  'bb': 'Baby Bun',
};

export function normalizeItemName(raw) {
  const clean = String(raw || '').trim();
  const key = clean.toLowerCase();
  if (ITEM_ALIASES[key]) return ITEM_ALIASES[key];
  return clean.replace(/^(B1|B2|B3|S1|A1)\s+/i, '').trim();
}

export function getMultiplier(itemName) {
  return MULTIPLIERS[String(itemName || '').trim().toLowerCase()] || 1;
}

export function parseStockEntry(rawInput, itemName) {
  const str = String(rawInput ?? '').trim();
  if (!str) return { loose: 0, packs: 0, multiplier: getMultiplier(itemName), total: 0, valid: true };
  const match = str.match(/^(\d+)?\s*(?:\((\d+)\))?$/);
  if (!match) return { loose: 0, packs: 0, multiplier: getMultiplier(itemName), total: 0, valid: false };
  const loose = parseInt(match[1] || '0', 10);
  const packs = parseInt(match[2] || '0', 10);
  const multiplier = getMultiplier(itemName);
  return {
    loose,
    packs,
    multiplier,
    total: loose + packs * multiplier,
    valid: true,
  };
}

export function calculatePacketsFromWeight(type, weightInput, unit = 'g', tareGrams = 0) {
  const cfg = BULK_WEIGHTS[type];
  const val = parseFloat(weightInput) || 0;
  const grossGrams = unit === 'kg' ? val * 1000 : val;
  const netGrams = Math.max(0, grossGrams - (parseFloat(tareGrams) || 0));
  const exactPackets = netGrams / cfg.gramsPerPkt;
  const fullPackets = Math.floor(exactPackets);
  const remainderGrams = Math.round(netGrams % cfg.gramsPerPkt);
  const bags = (fullPackets / cfg.pktsPerBag).toFixed(2);
  return {
    netGrams: Math.round(netGrams),
    exactPackets: exactPackets.toFixed(1),
    fullPackets,
    remainderGrams,
    bags,
  };
}

export function calcInvoiceUnits(subtotal, rate) {
  const s = parseFloat(subtotal) || 0;
  const r = parseFloat(rate) || 0;
  if (r <= 0) return 0;
  return Math.round(s / r);
}

export function calcMQTS(milkItems = []) {
  let regular = 0;
  let parcel = 0;
  for (const item of milkItems) {
    const qty = parseFloat(item.qty) || 0;
    if (item.isParcel) parcel += qty * 2;
    else regular += qty;
  }
  return {
    regular: Number(regular.toFixed(2)),
    parcel: Number(parcel.toFixed(2)),
    total: Number((regular + parcel).toFixed(2)),
  };
}

export function parseQuickPaste(text) {
  // Parses lines or comma-separated entries like: "Athirasam 10(2), Murukku 21(1), Rava Laddu 3"
  const parts = String(text || '').split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
  const results = [];
  for (const part of parts) {
    const m = part.match(/^(.+?)\s+(\d*(?:\(\d+\))?|\d+)$/);
    if (m) {
      const name = normalizeItemName(m[1]);
      const raw = m[2];
      const parsed = parseStockEntry(raw, name);
      results.push({ name, raw, total: parsed.total });
    }
  }
  return results;
}
