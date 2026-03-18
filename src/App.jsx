import { useState, useEffect } from "react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

const MENUS = ["Aren Latte", "Aren Latte 1L", "Kopi Susu Jelly", "Americano", "Butterscotch Latte", "Vanilla Latte"];
const MENU_ICONS = { "Aren Latte": "🌿", "Aren Latte 1L": "🫙", "Kopi Susu Jelly": "🧋", "Americano": "☕", "Butterscotch Latte": "🍮", "Vanilla Latte": "🤍" };
const formatRp = (v) => "Rp " + Number(v).toLocaleString("id-ID");

const defaultHpp = { "Aren Latte": 7800, "Aren Latte 1L": 28850, "Kopi Susu Jelly": 8848, "Americano": 4330, "Butterscotch Latte": 9766, "Vanilla Latte": 9766 };
const defaultHarga = { "Aren Latte": 18000, "Aren Latte 1L": 65000, "Kopi Susu Jelly": 20000, "Americano": 15000, "Butterscotch Latte": 20000, "Vanilla Latte": 20000 };

const STORAGE_KEY = "tocoffee-data";
const SHEETS_URL = "https://script.google.com/macros/s/AKfycbxZdWCThTDqGl1pWFDBbUrPQ-5JtLGz7aRgexEvtr6BEJSpb1L6Pa6Wa9jxNm_dPWPHSg/exec";

export default function App() {
  const [tab, setTab] = useState("dashboard");
  const [hpp, setHpp] = useState({ ...defaultHpp });
  const [harga, setHarga] = useState({ ...defaultHarga });
  const [sales, setSales] = useState([]);
  const [hppHistory, setHppHistory] = useState([]);
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0, 10), menu: MENUS[0], qty: "", harga: "" });
  const [hppForm, setHppForm] = useState({ menu: MENUS[0], hpp: "", harga: "" });
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2500);
  };

  // Load data from storage on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        const result = saved ? { value: saved } : null;
        let loadedHpp = { ...defaultHpp };
        let loadedHarga = { ...defaultHarga };
        let loadedSales = [];
        let loadedHistory = [];

        if (result && result.value) {
          const data = JSON.parse(result.value);
          // Merge: default values for new menus, stored values for existing ones
          if (data.hpp) loadedHpp = { ...defaultHpp, ...data.hpp };
          if (data.harga) loadedHarga = { ...defaultHarga, ...data.harga };
          if (data.sales) loadedSales = data.sales;
          if (data.hppHistory) loadedHistory = data.hppHistory;
        }

        setHpp(loadedHpp);
        setHarga(loadedHarga);
        setSales(loadedSales);
        setHppHistory(loadedHistory);

        // Always re-save to sync any new menu defaults into storage
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          hpp: loadedHpp,
          harga: loadedHarga,
          sales: loadedSales,
          hppHistory: loadedHistory,
        }));
      } catch (e) {
        // No data yet, use defaults — save them
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            hpp: defaultHpp, harga: defaultHarga, sales: [], hppHistory: [],
          }));
        } catch (_) {}
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const saveToStorage = async (newHpp, newHarga, newSales, newHppHistory) => {
    setSaving(true);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        hpp: newHpp, harga: newHarga, sales: newSales, hppHistory: newHppHistory,
      }));
    } catch (e) {
      showToast("Gagal menyimpan data!", "error");
    } finally {
      setSaving(false);
    }
  };

  const syncToSheets = async (type, data) => {
    try {
      await fetch(SHEETS_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, ...data }),
      });
    } catch (e) {
      console.log("Sheets sync failed:", e);
    }
  };

  // --- Computed ---
  const totalPenjualan = sales.reduce((a, s) => a + s.qty * s.harga, 0);
  const totalHPP = sales.reduce((a, s) => a + s.qty * (hpp[s.menu] || 0), 0);
  const totalLaba = totalPenjualan - totalHPP;

  const salesByMenu = MENUS.map((m) => {
    const total = sales.filter((s) => s.menu === m).reduce((a, s) => a + s.qty, 0);
    const revenue = sales.filter((s) => s.menu === m).reduce((a, s) => a + s.qty * s.harga, 0);
    const cost = sales.filter((s) => s.menu === m).reduce((a, s) => a + s.qty * (hpp[m] || 0), 0);
    return { menu: m, menuShort: m.split(" ")[0], total, revenue, cost, laba: revenue - cost };
  });

  const marginByMenu = MENUS.map((m) => {
    const h = hpp[m] || 0;
    const j = harga[m] || 0;
    const margin = j > 0 ? (((j - h) / j) * 100).toFixed(1) : 0;
    return { menu: m, menuShort: m.split(" ")[0], hpp: h, harga: j, margin: parseFloat(margin) };
  });

  const salesByDate = {};
  sales.forEach((s) => {
    if (!salesByDate[s.date]) salesByDate[s.date] = { date: s.date, revenue: 0, cost: 0 };
    salesByDate[s.date].revenue += s.qty * s.harga;
    salesByDate[s.date].cost += s.qty * (hpp[s.menu] || 0);
  });
  const salesChartData = Object.values(salesByDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(d => ({ ...d, laba: d.revenue - d.cost, date: d.date.slice(5) }));

  const addSale = async () => {
    if (!form.qty || !form.date) return showToast("Lengkapi semua field!", "error");
    const newSale = { ...form, qty: Number(form.qty), harga: harga[form.menu] || Number(form.harga), id: Date.now() };
    const newSales = [...sales, newSale];
    setSales(newSales);
    setForm(f => ({ ...f, qty: "" }));
    await saveToStorage(hpp, harga, newSales, hppHistory);
    syncToSheets("sale", { ...newSale, hpp: hpp[newSale.menu] || 0 });
    showToast("Penjualan dicatat & disimpan ke Sheets! 📊");
  };

  const saveHpp = async () => {
    if (!hppForm.hpp || !hppForm.harga) return showToast("Lengkapi HPP dan Harga Jual!", "error");
    const newHpp = { ...hpp, [hppForm.menu]: Number(hppForm.hpp) };
    const newHarga = { ...harga, [hppForm.menu]: Number(hppForm.harga) };
    const newHistory = [...hppHistory, { date: new Date().toISOString().slice(0, 10), menu: hppForm.menu, hpp: Number(hppForm.hpp), harga: Number(hppForm.harga) }];
    setHpp(newHpp);
    setHarga(newHarga);
    setHppHistory(newHistory);
    setHppForm(f => ({ ...f, hpp: "", harga: "" }));
    await saveToStorage(newHpp, newHarga, sales, newHistory);
    syncToSheets("hpp", { date: new Date().toISOString().slice(0,10), menu: hppForm.menu, hpp: Number(hppForm.hpp), harga: Number(hppForm.harga) });
    showToast(`HPP ${hppForm.menu} tersimpan & sync ke Sheets! 📊`);
  };

  const deleteSale = async (id) => {
    const newSales = sales.filter(s => s.id !== id);
    setSales(newSales);
    await saveToStorage(hpp, harga, newSales, hppHistory);
    showToast("Data dihapus");
  };

  const [showExport, setShowExport] = useState(false);
  const [exportText, setExportText] = useState("");

  const exportData = () => {
    const data = JSON.stringify({ hpp, harga, sales, hppHistory }, null, 2);
    setExportText(data);
    setShowExport(true);
  };

  const copyExport = () => {
    try {
      const ta = document.getElementById("export-textarea");
      ta.select();
      ta.setSelectionRange(0, 99999);
      document.execCommand("copy");
      showToast("Data berhasil dicopy! Simpan di Notes/WA 📋");
    } catch (e) {
      showToast("Teks sudah di-select, long press → Copy", "error");
    }
  };

  const importData = () => setShowImport(true);

  const doImport = async () => {
    try {
      const data = JSON.parse(importText);
      const newHpp = { ...defaultHpp, ...(data.hpp || {}) };
      const newHarga = { ...defaultHarga, ...(data.harga || {}) };
      const newSales = data.sales || [];
      const newHistory = data.hppHistory || [];
      setHpp(newHpp);
      setHarga(newHarga);
      setSales(newSales);
      setHppHistory(newHistory);
      await saveToStorage(newHpp, newHarga, newSales, newHistory);
      setShowImport(false);
      setImportText("");
      showToast("Data berhasil di-import! ✅");
    } catch (err) {
      showToast("Format JSON tidak valid!", "error");
    }
  };

  const tabs = [
    { id: "dashboard", label: "Dashboard" },
    { id: "hpp", label: "HPP & Harga" },
    { id: "penjualan", label: "Penjualan" },
    { id: "laporan", label: "Laporan" },
  ];

  if (loading) return (
    <div style={{ background: "#faf8f5", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 16 }}>
      <div style={{ fontSize: 48 }}>☕</div>
      <div style={{ color: "#a02818", fontFamily: "Georgia, serif", fontSize: 16, letterSpacing: 2 }}>Memuat data ToCoffee...</div>
    </div>
  );

  return (
    <div style={{ fontFamily: "'Georgia', serif", background: "#faf8f5", minHeight: "100vh", color: "#2c1008" }}>
      {toast && (
        <div style={{
          position: "fixed", top: 20, right: 20, zIndex: 9999,
          background: toast.type === "error" ? "#c83020" : "#2d6a1e",
          color: "#fff", padding: "10px 20px", borderRadius: 8,
          boxShadow: "0 4px 20px rgba(0,0,0,0.4)", fontSize: 14,
        }}>{toast.type === "error" ? "⚠️" : "✅"} {toast.msg}</div>
      )}

      {showExport && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9998, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 28, width: "100%", maxWidth: 500, boxShadow: "0 8px 40px rgba(0,0,0,0.2)" }}>
            <div style={{ fontSize: 16, fontWeight: "bold", color: "#7a1e0e", marginBottom: 8, fontFamily: "Georgia, serif" }}>📋 Export Data</div>
            <div style={{ fontSize: 13, color: "#9a6050", marginBottom: 12 }}>
              Klik <strong>Copy</strong> — atau ketuk kotak teks di bawah lalu <strong>long press → Select All → Copy</strong>, kemudian simpan di Notes/WA.
            </div>
            <textarea
              id="export-textarea"
              readOnly
              value={exportText}
              onFocus={e => { e.target.select(); e.target.setSelectionRange(0, 99999); }}
              style={{ width: "100%", height: 200, background: "#fdf5ee", border: "1px solid #e8d5c8", borderRadius: 8, padding: 12, fontSize: 11, fontFamily: "monospace", color: "#2c1008", resize: "none", boxSizing: "border-box", outline: "none" }}
            />
            <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
              <button onClick={copyExport} style={{ flex: 1, background: "linear-gradient(135deg, #7a1e0e, #c83020)", border: "none", borderRadius: 8, color: "#fff", padding: "11px", fontSize: 14, fontWeight: "bold", cursor: "pointer", fontFamily: "Georgia, serif" }}>📋 Copy Semua</button>
              <button onClick={() => setShowExport(false)} style={{ flex: 1, background: "#fdf5ee", border: "1px solid #e8d5c8", borderRadius: 8, color: "#7a1e0e", padding: "11px", fontSize: 14, cursor: "pointer", fontFamily: "Georgia, serif" }}>Tutup</button>
            </div>
          </div>
        </div>
      )}

      {showImport && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9998, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 28, width: "100%", maxWidth: 500, boxShadow: "0 8px 40px rgba(0,0,0,0.2)" }}>
            <div style={{ fontSize: 16, fontWeight: "bold", color: "#7a1e0e", marginBottom: 8, fontFamily: "Georgia, serif" }}>📂 Import Data</div>
            <div style={{ fontSize: 13, color: "#9a6050", marginBottom: 16 }}>
              Buka file <strong>.json</strong> backup Anda, lalu <strong>copy semua isinya</strong> dan paste di sini:
            </div>
            <textarea
              value={importText}
              onChange={e => setImportText(e.target.value)}
              placeholder='Paste isi file JSON di sini...'
              style={{ width: "100%", height: 160, background: "#fdf5ee", border: "1px solid #e8d5c8", borderRadius: 8, padding: 12, fontSize: 12, fontFamily: "monospace", color: "#2c1008", resize: "vertical", boxSizing: "border-box", outline: "none" }}
            />
            <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
              <button onClick={doImport} disabled={!importText.trim()} style={{ flex: 1, background: "linear-gradient(135deg, #7a1e0e, #c83020)", border: "none", borderRadius: 8, color: "#fff", padding: "11px", fontSize: 14, fontWeight: "bold", cursor: importText.trim() ? "pointer" : "not-allowed", fontFamily: "Georgia, serif", opacity: importText.trim() ? 1 : 0.5 }}>✅ Import Sekarang</button>
              <button onClick={() => { setShowImport(false); setImportText(""); }} style={{ flex: 1, background: "#fdf5ee", border: "1px solid #e8d5c8", borderRadius: 8, color: "#7a1e0e", padding: "11px", fontSize: 14, cursor: "pointer", fontFamily: "Georgia, serif" }}>Batal</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{ background: "linear-gradient(135deg, #7a1e0e 0%, #a02818 50%, #7a1e0e 100%)", borderBottom: "1px solid #c8402a", padding: "0 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 0 0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ fontSize: 32 }}>☕</div>
              <div>
                <div style={{ fontSize: 24, fontWeight: "bold", color: "#7a1e0e", letterSpacing: 2 }}>ToCoffee</div>
                <div style={{ fontSize: 11, color: "#ffffff", letterSpacing: 4, textTransform: "uppercase" }}>Business Dashboard</div>
              </div>
            </div>
            <div style={{ textAlign: "right", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
              <div style={{ fontSize: 12, color: "#c87860" }}>{new Date().toLocaleDateString("id-ID", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</div>
              <div style={{ fontSize: 11, color: saving ? "#c87860" : "#2d6a1e" }}>
                {saving ? "⏳ Menyimpan..." : "💾 Data tersimpan otomatis"}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={exportData} style={{ background: "#ffffff", border: "1px solid #6b3f1f", color: "#a02818", padding: "5px 12px", borderRadius: 6, cursor: "pointer", fontSize: 11, fontFamily: "Georgia, serif" }}>📁 Export</button>
                <button onClick={importData} style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.4)", color: "#ffffff", padding: "5px 12px", borderRadius: 6, cursor: "pointer", fontSize: 11, fontFamily: "Georgia, serif" }}>📂 Import</button>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 2, marginTop: 16 }}>
            {tabs.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)} style={{
                padding: "10px 20px", border: "none", cursor: "pointer", fontSize: 13,
                fontFamily: "'Georgia', serif", letterSpacing: 1,
                background: tab === t.id ? "#ffffff" : "transparent",
                color: tab === t.id ? "#7a1e0e" : "#a07850",
                borderRadius: "6px 6px 0 0",
                fontWeight: tab === t.id ? "bold" : "normal",
                transition: "all 0.2s"
              }}>{t.label}</button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px" }}>

        {/* === DASHBOARD === */}
        {tab === "dashboard" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 28 }}>
              {[
                { label: "Total Penjualan", value: formatRp(totalPenjualan), icon: "💰", color: "#a02818" },
                { label: "Total HPP", value: formatRp(totalHPP), icon: "📦", color: "#d4896a" },
                { label: "Laba Kotor", value: formatRp(totalLaba), icon: "📈", color: totalLaba >= 0 ? "#7aab5a" : "#e05c5c" },
                { label: "Total Transaksi", value: sales.length + " item", icon: "🧾", color: "#9b8ae8" },
              ].map((c, i) => (
                <div key={i} style={{ background: "linear-gradient(135deg, #ffffff, #fdf5ee)", border: "1px solid #e8d5c8", borderRadius: 12, padding: "20px 18px" }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>{c.icon}</div>
                  <div style={{ fontSize: 11, color: "#c87860", letterSpacing: 2, textTransform: "uppercase", marginBottom: 4 }}>{c.label}</div>
                  <div style={{ fontSize: 20, fontWeight: "bold", color: c.color }}>{c.value}</div>
                </div>
              ))}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 24 }}>
              <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 20 }}>
                <div style={{ fontSize: 13, color: "#a02818", marginBottom: 16, letterSpacing: 1 }}>📊 PENJUALAN HARIAN</div>
                {salesChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={salesChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0e8e0" />
                      <XAxis dataKey="date" stroke="#c87860" fontSize={11} />
                      <YAxis stroke="#c87860" fontSize={11} tickFormatter={v => "Rp" + (v / 1000) + "k"} />
                      <Tooltip contentStyle={{ background: "#faf8f5", border: "1px solid #e8d5c8", color: "#2c1008", fontSize: 12 }} formatter={v => formatRp(v)} />
                      <Line type="monotone" dataKey="revenue" stroke="#a02818" strokeWidth={2} dot={{ fill: "#a02818" }} name="Penjualan" />
                      <Line type="monotone" dataKey="laba" stroke="#7aab5a" strokeWidth={2} dot={{ fill: "#7aab5a" }} name="Laba" />
                    </LineChart>
                  </ResponsiveContainer>
                ) : <div style={{ height: 200, display: "flex", alignItems: "center", justifyContent: "center", color: "#c8a898", fontSize: 13 }}>Belum ada data penjualan</div>}
              </div>

              <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 20 }}>
                <div style={{ fontSize: 13, color: "#a02818", marginBottom: 16, letterSpacing: 1 }}>📉 MARGIN PER MENU</div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={marginByMenu} barSize={28}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0e8e0" />
                    <XAxis dataKey="menuShort" stroke="#c87860" fontSize={10} />
                    <YAxis stroke="#c87860" fontSize={11} unit="%" />
                    <Tooltip contentStyle={{ background: "#faf8f5", border: "1px solid #e8d5c8", color: "#2c1008", fontSize: 12 }} formatter={v => v + "%"} />
                    <Bar dataKey="margin" fill="#a02818" name="Margin" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 20 }}>
              <div style={{ fontSize: 13, color: "#a02818", marginBottom: 16, letterSpacing: 1 }}>🏆 PERFORMA PER MENU</div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #e8d5c8" }}>
                      {["Menu", "HPP", "Harga Jual", "Margin", "Terjual", "Revenue", "Laba"].map(h => (
                        <th key={h} style={{ padding: "8px 12px", textAlign: "left", color: "#c87860", fontWeight: "normal", letterSpacing: 1, fontSize: 11 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {MENUS.map((m) => {
                      const d = salesByMenu.find(s => s.menu === m) || { total: 0, revenue: 0, cost: 0, laba: 0 };
                      const mgHpp = hpp[m] || 0;
                      const mgHarga = harga[m] || 0;
                      const margin = mgHarga > 0 ? parseFloat((((mgHarga - mgHpp) / mgHarga) * 100).toFixed(1)) : 0;
                      return (
                        <tr key={m} style={{ borderBottom: "1px solid #f2e8e0" }}>
                          <td style={{ padding: "10px 12px", color: "#7a1e0e" }}>{MENU_ICONS[m]} {m}</td>
                          <td style={{ padding: "10px 12px", color: "#5a3020" }}>{hpp[m] ? formatRp(hpp[m]) : <span style={{ color: "#c8a898" }}>—</span>}</td>
                          <td style={{ padding: "10px 12px", color: "#5a3020" }}>{harga[m] ? formatRp(harga[m]) : <span style={{ color: "#c8a898" }}>—</span>}</td>
                          <td style={{ padding: "10px 12px" }}>
                            <span style={{ color: margin > 50 ? "#2d6a1e" : margin > 30 ? "#a05010" : "#c83020", fontWeight: "bold" }}>{margin}%</span>
                          </td>
                          <td style={{ padding: "10px 12px", color: "#2c1008" }}>{d.total || 0}</td>
                          <td style={{ padding: "10px 12px", color: "#a02818" }}>{d.revenue ? formatRp(d.revenue) : "Rp 0"}</td>
                          <td style={{ padding: "10px 12px", color: d.laba >= 0 ? "#7aab5a" : "#e05c5c" }}>{d.laba ? formatRp(d.laba) : "Rp 0"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* === HPP & HARGA === */}
        {tab === "hpp" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
              <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 24 }}>
                <div style={{ fontSize: 14, color: "#a02818", marginBottom: 20, letterSpacing: 1 }}>✏️ INPUT / UPDATE HPP</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <label style={labelStyle}>Menu</label>
                    <select value={hppForm.menu} onChange={e => setHppForm(f => ({ ...f, menu: e.target.value }))} style={inputStyle}>
                      {MENUS.map(m => <option key={m} value={m}>{MENU_ICONS[m]} {m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={labelStyle}>HPP (Rp)</label>
                    <input type="number" placeholder="contoh: 8000" value={hppForm.hpp} onChange={e => setHppForm(f => ({ ...f, hpp: e.target.value }))} style={inputStyle} />
                  </div>
                  <div>
                    <label style={labelStyle}>Harga Jual (Rp)</label>
                    <input type="number" placeholder="contoh: 22000" value={hppForm.harga} onChange={e => setHppForm(f => ({ ...f, harga: e.target.value }))} style={inputStyle} />
                  </div>
                  {hppForm.hpp && hppForm.harga && (
                    <div style={{ background: "#faf8f5", borderRadius: 8, padding: 12, fontSize: 13 }}>
                      <div style={{ color: "#c87860" }}>Preview:</div>
                      <div style={{ color: "#a02818", marginTop: 4 }}>
                        Margin: <strong style={{ color: "#7aab5a" }}>{(((hppForm.harga - hppForm.hpp) / hppForm.harga) * 100).toFixed(1)}%</strong>
                        &nbsp;| Laba/cup: <strong style={{ color: "#7aab5a" }}>{formatRp(hppForm.harga - hppForm.hpp)}</strong>
                      </div>
                    </div>
                  )}
                  <button onClick={saveHpp} style={btnStyle}>💾 Simpan HPP</button>
                </div>
              </div>

              <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 24 }}>
                <div style={{ fontSize: 14, color: "#a02818", marginBottom: 20, letterSpacing: 1 }}>📋 HPP SAAT INI</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {MENUS.map(m => {
                    const h = hpp[m];
                    const j = harga[m];
                    const margin = j > 0 ? (((j - h) / j) * 100).toFixed(1) : null;
                    return (
                      <div key={m} style={{ background: "#faf8f5", borderRadius: 8, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <div style={{ fontSize: 14, color: "#7a1e0e", marginBottom: 2 }}>{MENU_ICONS[m]} {m}</div>
                          <div style={{ fontSize: 12, color: "#9a6050" }}>
                            HPP: <span style={{ color: "#5a3020" }}>{h ? formatRp(h) : "—"}</span>
                            &nbsp;| Jual: <span style={{ color: "#5a3020" }}>{j ? formatRp(j) : "—"}</span>
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          {margin && <div style={{ fontSize: 18, fontWeight: "bold", color: margin > 50 ? "#2d6a1e" : margin > 30 ? "#a05010" : "#c83020" }}>{margin}%</div>}
                          <div style={{ fontSize: 10, color: "#c8a898" }}>margin</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {hppHistory.length > 0 && (
              <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 24, marginTop: 20 }}>
                <div style={{ fontSize: 14, color: "#a02818", marginBottom: 16, letterSpacing: 1 }}>📅 RIWAYAT PERUBAHAN HPP</div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #e8d5c8" }}>
                      {["Tanggal", "Menu", "HPP", "Harga Jual", "Margin"].map(h => (
                        <th key={h} style={{ padding: "8px 12px", textAlign: "left", color: "#c87860", fontWeight: "normal", fontSize: 11 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...hppHistory].reverse().map((r, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid #f2e8e0" }}>
                        <td style={{ padding: "8px 12px", color: "#c87860" }}>{r.date}</td>
                        <td style={{ padding: "8px 12px", color: "#7a1e0e" }}>{r.menu}</td>
                        <td style={{ padding: "8px 12px", color: "#5a3020" }}>{formatRp(r.hpp)}</td>
                        <td style={{ padding: "8px 12px", color: "#5a3020" }}>{formatRp(r.harga)}</td>
                        <td style={{ padding: "8px 12px", color: "#7aab5a" }}>{(((r.harga - r.hpp) / r.harga) * 100).toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* === PENJUALAN === */}
        {tab === "penjualan" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "380px 1fr", gap: 24 }}>
              <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 24 }}>
                <div style={{ fontSize: 14, color: "#a02818", marginBottom: 20, letterSpacing: 1 }}>➕ CATAT PENJUALAN</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <label style={labelStyle}>Tanggal</label>
                    <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} style={inputStyle} />
                  </div>
                  <div>
                    <label style={labelStyle}>Menu</label>
                    <select value={form.menu} onChange={e => setForm(f => ({ ...f, menu: e.target.value, harga: harga[e.target.value] || 0 }))} style={inputStyle}>
                      {MENUS.map(m => <option key={m} value={m}>{MENU_ICONS[m]} {m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={labelStyle}>Jumlah (cup)</label>
                    <input type="number" min="1" placeholder="contoh: 5" value={form.qty} onChange={e => setForm(f => ({ ...f, qty: e.target.value }))} style={inputStyle} />
                  </div>
                  <div style={{ background: "#faf8f5", borderRadius: 8, padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 12, color: "#c87860" }}>Harga Jual</span>
                    <span style={{ fontSize: 15, color: "#a02818", fontWeight: "bold" }}>{formatRp(harga[form.menu] || 0)}</span>
                  </div>
                  {form.qty && harga[form.menu] > 0 && (
                    <div style={{ background: "#faf8f5", borderRadius: 8, padding: 12, fontSize: 13 }}>
                      <div style={{ color: "#a02818" }}>Total: <strong>{formatRp(form.qty * harga[form.menu])}</strong></div>
                      {hpp[form.menu] > 0 && <div style={{ color: "#7aab5a", marginTop: 2 }}>Laba: <strong>{formatRp(form.qty * harga[form.menu] - form.qty * hpp[form.menu])}</strong></div>}
                    </div>
                  )}
                  <button onClick={addSale} style={btnStyle}>💾 Catat & Simpan</button>
                </div>
              </div>

              <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 24 }}>
                <div style={{ fontSize: 14, color: "#a02818", marginBottom: 16, letterSpacing: 1 }}>📋 RIWAYAT PENJUALAN</div>
                {sales.length === 0 ? (
                  <div style={{ height: 200, display: "flex", alignItems: "center", justifyContent: "center", color: "#c8a898", fontSize: 13 }}>Belum ada data penjualan</div>
                ) : (
                  <div style={{ overflowY: "auto", maxHeight: 400 }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #e8d5c8" }}>
                          {["Tanggal", "Menu", "Qty", "Harga", "Total", "Laba", ""].map(h => (
                            <th key={h} style={{ padding: "8px 10px", textAlign: "left", color: "#c87860", fontWeight: "normal", fontSize: 11 }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[...sales].reverse().map((s) => {
                          const laba = s.qty * s.harga - s.qty * (hpp[s.menu] || 0);
                          return (
                            <tr key={s.id} style={{ borderBottom: "1px solid #f2e8e0" }}>
                              <td style={{ padding: "8px 10px", color: "#c87860" }}>{s.date}</td>
                              <td style={{ padding: "8px 10px", color: "#7a1e0e" }}>{MENU_ICONS[s.menu]} {s.menu}</td>
                              <td style={{ padding: "8px 10px", color: "#2c1008" }}>{s.qty}</td>
                              <td style={{ padding: "8px 10px", color: "#5a3020" }}>{formatRp(s.harga)}</td>
                              <td style={{ padding: "8px 10px", color: "#a02818" }}>{formatRp(s.qty * s.harga)}</td>
                              <td style={{ padding: "8px 10px", color: laba >= 0 ? "#7aab5a" : "#e05c5c" }}>{hpp[s.menu] ? formatRp(laba) : "—"}</td>
                              <td style={{ padding: "8px 10px" }}>
                                <button onClick={() => deleteSale(s.id)} style={{ background: "none", border: "none", color: "#c8a898", cursor: "pointer", fontSize: 14 }}>✕</button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* === LAPORAN === */}
        {tab === "laporan" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 24 }}>
              {[
                { label: "Total Revenue", value: formatRp(totalPenjualan), sub: "Semua penjualan", color: "#a02818" },
                { label: "Total HPP", value: formatRp(totalHPP), sub: "Biaya produksi", color: "#d4896a" },
                { label: "Laba Kotor", value: formatRp(totalLaba), sub: `Margin ${totalPenjualan > 0 ? ((totalLaba / totalPenjualan) * 100).toFixed(1) : 0}%`, color: totalLaba >= 0 ? "#7aab5a" : "#e05c5c" },
              ].map((c, i) => (
                <div key={i} style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 20 }}>
                  <div style={{ fontSize: 11, color: "#c87860", letterSpacing: 2, textTransform: "uppercase", marginBottom: 8 }}>{c.label}</div>
                  <div style={{ fontSize: 24, fontWeight: "bold", color: c.color, marginBottom: 4 }}>{c.value}</div>
                  <div style={{ fontSize: 12, color: "#c8a898" }}>{c.sub}</div>
                </div>
              ))}
            </div>

            <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 24, marginBottom: 20 }}>
              <div style={{ fontSize: 14, color: "#a02818", marginBottom: 16, letterSpacing: 1 }}>📊 REVENUE vs HPP vs LABA PER MENU</div>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={salesByMenu}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0e8e0" />
                  <XAxis dataKey="menuShort" stroke="#c87860" fontSize={11} />
                  <YAxis stroke="#c87860" fontSize={11} tickFormatter={v => "Rp" + (v / 1000) + "k"} />
                  <Tooltip contentStyle={{ background: "#faf8f5", border: "1px solid #e8d5c8", color: "#2c1008", fontSize: 12 }} formatter={v => formatRp(v)} />
                  <Legend wrapperStyle={{ color: "#c87860", fontSize: 12 }} />
                  <Bar dataKey="revenue" fill="#a02818" name="Revenue" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="cost" fill="#e8c0b0" name="HPP" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="laba" fill="#7aab5a" name="Laba" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div style={{ background: "#ffffff", border: "1px solid #e8d5c8", borderRadius: 12, padding: 24 }}>
              <div style={{ fontSize: 14, color: "#a02818", marginBottom: 16, letterSpacing: 1 }}>📋 LAPORAN DETAIL PER MENU</div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #e8d5c8" }}>
                    {["Menu", "Terjual", "Revenue", "Total HPP", "Laba Kotor", "Margin %"].map(h => (
                      <th key={h} style={{ padding: "10px 12px", textAlign: "left", color: "#c87860", fontWeight: "normal", fontSize: 11, letterSpacing: 1 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {salesByMenu.map((d) => {
                    const margin = d.revenue > 0 ? ((d.laba / d.revenue) * 100).toFixed(1) : 0;
                    return (
                      <tr key={d.menu} style={{ borderBottom: "1px solid #f2e8e0" }}>
                        <td style={{ padding: "12px", color: "#7a1e0e" }}>{MENU_ICONS[d.menu]} {d.menu}</td>
                        <td style={{ padding: "12px", color: "#2c1008" }}>{d.total} cup</td>
                        <td style={{ padding: "12px", color: "#a02818" }}>{formatRp(d.revenue)}</td>
                        <td style={{ padding: "12px", color: "#d4896a" }}>{formatRp(d.cost)}</td>
                        <td style={{ padding: "12px", color: d.laba >= 0 ? "#7aab5a" : "#e05c5c", fontWeight: "bold" }}>{formatRp(d.laba)}</td>
                        <td style={{ padding: "12px" }}>
                          <span style={{
                            padding: "3px 10px", borderRadius: 20, fontSize: 12,
                            background: margin > 50 ? "#e8f5e0" : margin > 30 ? "#fef5e0" : "#fde8e8",
                            color: margin > 50 ? "#2d6a1e" : margin > 30 ? "#a05010" : "#c83020"
                          }}>{margin}%</span>
                        </td>
                      </tr>
                    );
                  })}
                  <tr style={{ borderTop: "2px solid #e8d5c8", background: "#faf8f5" }}>
                    <td style={{ padding: "12px", color: "#a02818", fontWeight: "bold" }}>TOTAL</td>
                    <td style={{ padding: "12px", color: "#2c1008", fontWeight: "bold" }}>{salesByMenu.reduce((a, d) => a + d.total, 0)} cup</td>
                    <td style={{ padding: "12px", color: "#a02818", fontWeight: "bold" }}>{formatRp(totalPenjualan)}</td>
                    <td style={{ padding: "12px", color: "#d4896a", fontWeight: "bold" }}>{formatRp(totalHPP)}</td>
                    <td style={{ padding: "12px", color: totalLaba >= 0 ? "#7aab5a" : "#e05c5c", fontWeight: "bold" }}>{formatRp(totalLaba)}</td>
                    <td style={{ padding: "12px", color: "#a02818", fontWeight: "bold" }}>{totalPenjualan > 0 ? ((totalLaba / totalPenjualan) * 100).toFixed(1) : 0}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const labelStyle = { fontSize: 11, color: "#c87860", letterSpacing: 1, textTransform: "uppercase", display: "block", marginBottom: 6 };
const inputStyle = {
  width: "100%", background: "#fdf5ee", border: "1px solid #e8d5c8", borderRadius: 8,
  color: "#2c1008", padding: "10px 12px", fontSize: 14, fontFamily: "'Georgia', serif",
  outline: "none", boxSizing: "border-box"
};
const btnStyle = {
  background: "linear-gradient(135deg, #7a1e0e, #c83020)", border: "none", borderRadius: 8,
  color: "#ffffff", padding: "12px 20px", fontSize: 14, fontWeight: "bold", cursor: "pointer",
  fontFamily: "'Georgia', serif", letterSpacing: 1,
};
