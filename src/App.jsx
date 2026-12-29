import React, { useState, useEffect } from 'react';
import {
  Coffee, Package, FileText, ClipboardCheck, Droplets, IndianRupee,
  Scale, Plus, Printer, ArrowRight, CheckCircle2, AlertTriangle, Upload
} from 'lucide-react';
import {
  parseStockEntry, calculatePacketsFromWeight, calcInvoiceUnits,
  calcMQTS, normalizeItemName, parseQuickPaste
} from './utils/parsers';
import { INITIAL_INVENTORY, INITIAL_SHIFTS, SAMPLE_FRANCHISE_INVOICE } from './data/initialData';

const DENOMS = [500, 200, 100, 50, 20, 10, 5, 2, 1];

export default function App() {
  const [tab, setTab] = useState('overview');
  const [shifts, setShifts] = useState(() => {
    const saved = localStorage.getItem('ccb_shifts_v1');
    return saved ? JSON.parse(saved) : INITIAL_SHIFTS;
  });
  const [activeShiftId, setActiveShiftId] = useState('shift-z');
  const [inventory, setInventory] = useState(() => {
    const saved = localStorage.getItem('ccb_inv_v1');
    return saved ? JSON.parse(saved) : INITIAL_INVENTORY;
  });
  const [ledger, setLedger] = useState(() => {
    const saved = localStorage.getItem('ccb_ledger_v1');
    return saved ? JSON.parse(saved) : [];
  });

  // Bulk Weight Calculator state
  const [bulkType, setBulkType] = useState('tea');
  const [bulkWeight, setBulkWeight] = useState('2400');
  const [bulkUnit, setBulkUnit] = useState('g');
  const [bulkTare, setBulkTare] = useState('0');

  // Franchise Invoice state
  const [invoice, setInvoice] = useState(SAMPLE_FRANCHISE_INVOICE);
  const [quickPasteText, setQuickPasteText] = useState('');
  const [previewImg, setPreviewImg] = useState(null);

  // Cash Denomination state
  const [denomCounts, setDenomCounts] = useState({});

  useEffect(() => {
    localStorage.setItem('ccb_shifts_v1', JSON.stringify(shifts));
  }, [shifts]);

  useEffect(() => {
    localStorage.setItem('ccb_inv_v1', JSON.stringify(inventory));
  }, [inventory]);

  useEffect(() => {
    localStorage.setItem('ccb_ledger_v1', JSON.stringify(ledger));
  }, [ledger]);

  const activeShift = shifts.find(s => s.id === activeShiftId) || shifts[0];
  const mqts = calcMQTS(activeShift.milkItems);
  const bulkCalc = calculatePacketsFromWeight(bulkType, bulkWeight, bulkUnit, bulkTare);

  const syncBulkToInventory = () => {
    const targetName = bulkType === 'tea' ? 'CCB 2 Lt Tea Pkts' : 'CCB 2 Lt Sugar Pkts';
    setInventory(prev =>
      prev.map(i => (i.name === targetName ? { ...i, stock: bulkCalc.fullPackets } : i))
    );
    setLedger(prev => [
      {
        id: Date.now(),
        time: new Date().toLocaleTimeString(),
        type: 'WEIGHT SYNC',
        item: targetName,
        qty: bulkCalc.fullPackets,
        note: `${bulkCalc.netGrams}g net (${bulkCalc.bags} bags)`,
      },
      ...prev,
    ]);
  };

  const applyFranchiseInvoice = () => {
    const updates = {};
    invoice.items.forEach(row => {
      const clean = normalizeItemName(row.product);
      const units = calcInvoiceUnits(row.subtotal, row.rate);
      updates[clean] = (updates[clean] || 0) + units;
    });

    setInventory(prev => {
      const next = [...prev];
      Object.entries(updates).forEach(([name, qty]) => {
        const idx = next.findIndex(i => i.name.toLowerCase() === name.toLowerCase());
        if (idx >= 0) {
          next[idx] = { ...next[idx], stock: next[idx].stock + qty };
        } else {
          next.push({ id: `inv-${Date.now()}-${name}`, name, category: 'Franchise', unit: 'Pcs', stock: qty, lowThreshold: 10 });
        }
      });
      return next;
    });

    setLedger(prev => [
      {
        id: Date.now(),
        time: new Date().toLocaleTimeString(),
        type: 'INWARD',
        item: `Franchise Bill #${invoice.ewayBill}`,
        qty: Object.values(updates).reduce((a, b) => a + b, 0),
        note: `${invoice.items.length} line items added`,
      },
      ...prev,
    ]);
    alert('Franchise bill stock added to Main Inventory!');
  };

  const updateStockRow = (rowIdx, field, value) => {
    const prevRow = activeShift.stockRows[rowIdx];
    const prevAdded = parseStockEntry(prevRow.added, prevRow.item).total;
    const newAdded = field === 'added' ? parseStockEntry(value, prevRow.item).total : prevAdded;
    const delta = newAdded - prevAdded;

    setShifts(prev =>
      prev.map(s => {
        if (s.id !== activeShift.id) return s;
        const rows = [...s.stockRows];
        rows[rowIdx] = { ...rows[rowIdx], [field]: value };
        return { ...s, stockRows: rows };
      })
    );

    if (field === 'added' && delta !== 0) {
      setInventory(prev =>
        prev.map(inv =>
          inv.name.toLowerCase() === prevRow.item.toLowerCase()
            ? { ...inv, stock: Math.max(0, inv.stock - delta) }
            : inv
        )
      );
      setLedger(prev => [
        {
          id: Date.now(),
          time: new Date().toLocaleTimeString(),
          type: 'OUTWARD',
          item: prevRow.item,
          qty: -delta,
          note: `Issued to ${activeShift.name}`,
        },
        ...prev,
      ]);
    }
  };

  const applyQuickPaste = () => {
    const parsed = parseQuickPaste(quickPasteText);
    if (!parsed.length) return;
    setShifts(prev =>
      prev.map(s => {
        if (s.id !== activeShift.id) return s;
        const rows = [...s.stockRows];
        parsed.forEach(p => {
          const idx = rows.findIndex(r => r.item.toLowerCase() === p.name.toLowerCase());
          if (idx >= 0) rows[idx] = { ...rows[idx], close: p.raw };
          else rows.push({ item: p.name, open: '0', added: '0', close: p.raw, pos: 0 });
        });
        return { ...s, stockRows: rows };
      })
    );
    setQuickPasteText('');
  };

  const denomTotal = DENOMS.reduce((sum, d) => sum + d * (parseInt(denomCounts[d] || '0', 10)), 0);

  const navItems = [
    { id: 'overview', label: 'Overview', icon: Coffee },
    { id: 'inventory', label: 'Inventory', icon: Package },
    { id: 'inward', label: 'Inward', icon: FileText },
    { id: 'stock', label: 'Stock', icon: ClipboardCheck },
    { id: 'milk', label: 'Milk', icon: Droplets },
    { id: 'cash', label: 'Cash/Print', icon: IndianRupee },
  ];

  return (
    <div className="min-h-screen pb-20 md:pb-8">
      {/* Header */}
      <header className="bg-amber-950 text-amber-50 px-4 py-3 sticky top-0 z-20 shadow-md no-print">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coffee className="w-6 h-6 text-amber-400" />
            <div>
              <h1 className="font-bold text-base leading-tight">Chitra Coffee Bar</h1>
              <p className="text-[11px] text-amber-300">iOS & Android Ops • Two-Tier Stock</p>
            </div>
          </div>
          <select
            value={activeShiftId}
            onChange={e => setActiveShiftId(e.target.value)}
            className="bg-amber-900 text-amber-50 text-xs font-medium px-3 py-1.5 rounded-lg border border-amber-700"
          >
            {shifts.map(s => (
              <option key={s.id} value={s.id}>{s.name} ({s.date})</option>
            ))}
          </select>
        </div>
      </header>

      {/* Desktop Top Nav */}
      <nav className="hidden md:block bg-white border-b border-amber-200/70 no-print">
        <div className="max-w-6xl mx-auto flex gap-1 px-4 py-2">
          {navItems.map(n => {
            const Icon = n.icon;
            return (
              <button
                key={n.id}
                onClick={() => setTab(n.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                  tab === n.id ? 'bg-amber-900 text-white' : 'text-stone-600 hover:bg-amber-50'
                }`}
              >
                <Icon className="w-4 h-4" /> {n.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto p-4 space-y-4">
        {tab === 'overview' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-white p-4 rounded-xl border border-amber-200/70 shadow-sm">
                <p className="text-xs text-stone-500">Shift Total Sale</p>
                <p className="text-2xl font-bold text-amber-950">₹{activeShift.totalSale.toLocaleString()}</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-amber-200/70 shadow-sm">
                <p className="text-xs text-stone-500">Milk Qty (MQTS)</p>
                <p className="text-2xl font-bold text-amber-700">{mqts.total}</p>
                <p className="text-[11px] text-stone-500">Reg {mqts.regular} + Par {mqts.parcel}</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-amber-200/70 shadow-sm">
                <p className="text-xs text-stone-500">Snacks / Samosa</p>
                <p className="text-2xl font-bold text-stone-800">{activeShift.snacks} / {activeShift.samosa}</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-amber-200/70 shadow-sm">
                <p className="text-xs text-stone-500">Low Stock Alerts</p>
                <p className="text-2xl font-bold text-red-600">
                  {inventory.filter(i => i.stock <= i.lowThreshold).length}
                </p>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-amber-200/70 shadow-sm">
              <h2 className="font-bold text-stone-800 mb-2">Recent Inventory Activity</h2>
              {ledger.length === 0 ? (
                <p className="text-sm text-stone-500">No stock movements logged yet. Issue stock or apply a franchise bill to see live entries.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {ledger.slice(0, 10).map(l => (
                    <div key={l.id} className="flex justify-between text-xs border-b pb-1.5">
                      <span><strong className="text-amber-900">{l.type}</strong> — {l.item} ({l.note})</span>
                      <span className="font-mono font-bold">{l.qty > 0 ? `+${l.qty}` : l.qty}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'inventory' && (
          <div className="space-y-4">
            {/* Bulk Weight -> Packet Check */}
            <div className="bg-amber-950 text-amber-50 p-4 rounded-xl shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-amber-400" />
                <h2 className="font-bold text-sm">Bulk Weight → Packet Check (Tea 75g / Sugar 285g)</h2>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-stone-900">
                <select value={bulkType} onChange={e => setBulkType(e.target.value)} className="px-3 py-2 rounded-lg text-sm">
                  <option value="tea">Tea (75g / pkt)</option>
                  <option value="sugar">Sugar (285g / pkt)</option>
                </select>
                <input type="number" value={bulkWeight} onChange={e => setBulkWeight(e.target.value)} placeholder="Scale Weight" className="px-3 py-2 rounded-lg text-sm" />
                <select value={bulkUnit} onChange={e => setBulkUnit(e.target.value)} className="px-3 py-2 rounded-lg text-sm">
                  <option value="g">Grams (g)</option>
                  <option value="kg">Kilograms (kg)</option>
                </select>
                <input type="number" value={bulkTare} onChange={e => setBulkTare(e.target.value)} placeholder="Tare (g)" className="px-3 py-2 rounded-lg text-sm" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-900/70 p-3 rounded-lg">
                <div className="text-xs space-y-0.5">
                  <p>Full Packets: <strong className="text-lg text-amber-300">{bulkCalc.fullPackets}</strong> (Exact: {bulkCalc.exactPackets})</p>
                  <p className="text-amber-200">Remainder: {bulkCalc.remainderGrams}g • Bags Eq: {bulkCalc.bags}</p>
                </div>
                <button onClick={syncBulkToInventory} className="bg-amber-400 text-amber-950 font-bold text-xs px-3 py-2 rounded-lg">
                  Sync to Main Inventory
                </button>
              </div>
            </div>

            {/* Main Inventory Table */}
            <div className="bg-white rounded-xl border border-amber-200/70 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-amber-50 text-amber-950 text-xs uppercase">
                  <tr>
                    <th className="p-3">Item</th>
                    <th className="p-3">Category</th>
                    <th className="p-3 text-right">Main Stock</th>
                    <th className="p-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.map(inv => (
                    <tr key={inv.id} className="border-t">
                      <td className="p-3 font-medium">{inv.name}</td>
                      <td className="p-3 text-xs text-stone-500">{inv.category}</td>
                      <td className="p-3 text-right font-mono font-bold">{inv.stock} {inv.unit}</td>
                      <td className="p-3 text-center">
                        {inv.stock <= inv.lowThreshold ? (
                          <span className="inline-flex items-center gap-1 text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                            <AlertTriangle className="w-3 h-3" /> Low
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3 h-3" /> OK
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'inward' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-xl border border-amber-200/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-bold text-stone-800">Franchise Bill Inward (Auto-Unit: Subtotal ÷ Rate)</h2>
                  <p className="text-xs text-stone-500">E-way Bill: {invoice.ewayBill} • {invoice.supplier}</p>
                </div>
                <button onClick={applyFranchiseInvoice} className="bg-amber-900 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1">
                  <Plus className="w-4 h-4" /> Add All to Main Inventory
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-amber-50">
                    <tr>
                      <th className="p-2">Invoice Product</th>
                      <th className="p-2">Mapped Item</th>
                      <th className="p-2">Pack</th>
                      <th className="p-2 text-right">Rate</th>
                      <th className="p-2 text-right">Subtotal</th>
                      <th className="p-2 text-right">Auto Units</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((r, i) => (
                      <tr key={i} className="border-t">
                        <td className="p-2">{r.product}</td>
                        <td className="p-2 font-semibold text-amber-900">{normalizeItemName(r.product)}</td>
                        <td className="p-2">{r.packUom}</td>
                        <td className="p-2 text-right">{r.rate}</td>
                        <td className="p-2 text-right">₹{r.subtotal.toFixed(2)}</td>
                        <td className="p-2 text-right font-mono font-bold text-emerald-700">+{calcInvoiceUnits(r.subtotal, r.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Zero-Token Quick Paste & Side-by-Side Image Reference */}
            <div className="bg-white p-4 rounded-xl border border-amber-200/70 space-y-3">
              <h2 className="font-bold text-sm text-stone-800">Zero-Token Quick Paste & Photo Reference</h2>
              <input
                type="file"
                accept="image/*"
                onChange={e => e.target.files?.[0] && setPreviewImg(URL.createObjectURL(e.target.files[0]))}
                className="text-xs"
              />
              {previewImg && <img src={previewImg} alt="Receipt preview" className="max-h-64 rounded-lg border" />}
              <textarea
                rows="3"
                value={quickPasteText}
                onChange={e => setQuickPasteText(e.target.value)}
                placeholder="Paste closing counts e.g. Athirasam 10(2), Murukku 21(1), Rava Laddu 3"
                className="w-full border rounded-lg p-2 text-sm"
              />
              <button onClick={applyQuickPaste} className="bg-stone-800 text-white text-xs font-bold px-4 py-2 rounded-lg">
                Parse & Update Shift Closing
              </button>
            </div>
          </div>
        )}

        {tab === 'stock' && (
          <div className="bg-white rounded-xl border border-amber-200/70 overflow-x-auto">
            <div className="p-3 border-b bg-amber-50/50 text-xs text-stone-600">
              Type bracket notation like <strong>19(2)</strong> or <strong>(2)</strong>. Editing <strong>New (N)</strong> auto-deducts from Main Inventory.
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-amber-50 uppercase">
                <tr>
                  <th className="p-2">Item</th>
                  <th className="p-2">Open (O)</th>
                  <th className="p-2">New (N)</th>
                  <th className="p-2">Close (C)</th>
                  <th className="p-2 text-right">Mov</th>
                  <th className="p-2 text-right">POS</th>
                  <th className="p-2 text-right">Diff</th>
                </tr>
              </thead>
              <tbody>
                {activeShift.stockRows.map((row, idx) => {
                  const o = parseStockEntry(row.open, row.item).total;
                  const n = parseStockEntry(row.added, row.item).total;
                  const c = parseStockEntry(row.close, row.item).total;
                  const mov = o + n - c;
                  const diff = mov - (parseFloat(row.pos) || 0);
                  return (
                    <tr key={idx} className="border-t">
                      <td className="p-2 font-medium">{row.item}</td>
                      <td className="p-2"><input value={row.open} onChange={e => updateStockRow(idx, 'open', e.target.value)} className="w-16 border rounded px-1.5 py-1 font-mono" /></td>
                      <td className="p-2"><input value={row.added} onChange={e => updateStockRow(idx, 'added', e.target.value)} className="w-16 border rounded px-1.5 py-1 font-mono bg-amber-50" /></td>
                      <td className="p-2"><input value={row.close} onChange={e => updateStockRow(idx, 'close', e.target.value)} className="w-16 border rounded px-1.5 py-1 font-mono" /></td>
                      <td className="p-2 text-right font-mono">{mov}</td>
                      <td className="p-2 text-right font-mono">{row.pos}</td>
                      <td className={`p-2 text-right font-mono font-bold ${diff === 0 ? 'text-emerald-600' : diff > 0 ? 'text-amber-600' : 'text-red-600'}`}>
                        {diff > 0 ? `+${diff}` : diff}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'milk' && (
          <div className="bg-white p-4 rounded-xl border border-amber-200/70 space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-stone-800">Milk Quantity (MQTS) — {activeShift.name}</h2>
              <span className="bg-amber-900 text-amber-50 px-3 py-1 rounded-full text-sm font-bold">Total: {mqts.total}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {activeShift.milkItems.map((m, i) => (
                <div key={i} className="flex justify-between items-center border rounded-lg px-3 py-2 text-sm">
                  <span>{m.name} {m.isParcel && <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">×2 Parcel</span>}</span>
                  <span className="font-mono font-bold">{m.isParcel ? `${m.qty} → ${m.qty * 2}` : m.qty}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'cash' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-xl border border-amber-200/70 space-y-3">
              <div className="flex justify-between items-center">
                <h2 className="font-bold text-stone-800">Cash Denomination Counter</h2>
                <button onClick={() => window.print()} className="no-print bg-amber-900 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1">
                  <Printer className="w-4 h-4" /> Print Shift Report
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DENOMS.map(d => (
                  <div key={d} className="flex items-center justify-between border rounded-lg px-2 py-1.5 text-sm">
                    <span className="font-mono font-bold">₹{d}</span>
                    <input
                      type="number"
                      min="0"
                      value={denomCounts[d] || ''}
                      onChange={e => setDenomCounts({ ...denomCounts, [d]: e.target.value })}
                      className="w-16 text-right border rounded px-1 py-0.5 font-mono"
                      placeholder="0"
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-between items-center bg-amber-50 p-3 rounded-lg font-bold">
                <span>Counted Cash Total</span>
                <span className="text-lg text-amber-950">₹{denomTotal.toLocaleString()}</span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-amber-200 grid grid-cols-6 py-1.5 z-30 no-print">
        {navItems.map(n => {
          const Icon = n.icon;
          const active = tab === n.id;
          return (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 ${active ? 'text-amber-900 font-bold' : 'text-stone-400'}`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px]">{n.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
