"use client";
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Sidebar from "@/components/Sidebar";
import { ComposedChart, Bar, Line, LineChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

export default function DashboardPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState("");
  const [flights, setFlights] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const paretoRef = useRef<HTMLDivElement>(null);
  const forecastRef = useRef<HTMLDivElement>(null);
  const defaultForm = { flight_number: "FL305", flight_date: "2026-12-03", tail_number: "HS-TBA", origin_icao: "VTBS", dest_icao: "VTSP", block_time_mins: 85, distance_nm: 380, payload_kg: 15200, planned_fuel_kg: 3200, actual_fuel_kg: 3450, fuel_price_per_kg: 28.9 };
  const [schedMins, setSchedMins] = useState(65);
  const [burnStd, setBurnStd] = useState(2400);
  const [formData, setFormData] = useState(defaultForm);
  const fetchAnalytics = useCallback(async () => {
    try { const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/analytics`); const j = await r.json(); setFlights(j.data || []); } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.push("/login"); return; }
      setUserEmail(session.user.email ?? "ops"); fetchAnalytics();
    });
  }, [router, fetchAnalytics]);

  const paretoData = useMemo(() => {
    const m: Record<string, number> = {};
    flights.forEach((f) => { m[f.tail_number] = (m[f.tail_number] || 0) + Math.max(0, Number(f.fuel_variance_kg)); });
    const s = Object.entries(m).map(([tail, excess_kg]) => ({ tail, excess_kg })).sort((a, b) => b.excess_kg - a.excess_kg);
    const tot = s.reduce((a, b) => a + b.excess_kg, 0); let c = 0;
    return s.map((i) => { c += i.excess_kg; return { ...i, cumulative_pct: tot > 0 ? Math.round((c / tot) * 100) : 0 }; });
  }, [flights]);

  const trendForecastData = useMemo(() => {
    const s = [...flights].sort((a, b) => a.flight_date.localeCompare(b.flight_date)); const n = s.length; if (!n) return [];
    let sx = 0, sy = 0, sxy = 0, sxx = 0; s.forEach((f, i) => { const y = Number(f.burn_rate_kg_hr); sx += i; sy += y; sxy += i * y; sxx += i * i; });
    const sl = n > 1 ? (n * sxy - sx * sy) / (n * sxx - sx * sx) : 0; const ic = (sy - sl * sx) / n;
    const h = s.map((f, i) => ({ label: `${f.flight_number}`, actual_burn: Number(f.burn_rate_kg_hr), forecast_burn: Math.round(ic + sl * i) }));
    const fut = [1, 2, 3].map((k) => ({ label: `Forecast +${k}`, actual_burn: null, forecast_burn: Math.max(0, Math.round(ic + sl * (n - 1 + k))) }));
    return [...h, ...fut];
  }, [flights]);
  const handleSubmitFlight = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmitting(true); setFormError("");
    try {
      const url = editingId ? `${process.env.NEXT_PUBLIC_API_URL}/api/flights/${editingId}` : `${process.env.NEXT_PUBLIC_API_URL}/api/flights`;
      const r = await fetch(url, { method: editingId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...formData, uploaded_by: userEmail }) });
      const res = await r.json();
      if (!r.ok) setFormError(typeof res.detail === "string" ? res.detail : JSON.stringify(res.detail));
      else { setShowForm(false); setEditingId(null); setFormData(defaultForm); fetchAnalytics(); }
    } catch { setFormError("API Error"); } finally { setSubmitting(false); }
  };

  const handleEditClick = (f: any) => {
    setEditingId(f.flight_id);
    setFormData({ flight_number: f.flight_number, flight_date: f.flight_date, tail_number: f.tail_number, origin_icao: f.origin_icao, dest_icao: f.dest_icao, block_time_mins: Number(f.block_time_mins || 85), distance_nm: Number(f.distance_nm || 380), payload_kg: Number(f.payload_kg || 15000), planned_fuel_kg: Number(f.planned_fuel_kg || 3000), actual_fuel_kg: Number(f.actual_fuel_kg || 3100), fuel_price_per_kg: Number(f.fuel_price_per_kg || 28.5) });
    setShowForm(true); window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteClick = async (id: string, num: string) => {
    if (!confirm(`Delete ${num}?`)) return;
    await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/flights/${id}`, { method: "DELETE" }); fetchAnalytics();
  };

  const exportToCSV = () => {
    const h = ["Date","Flight","Tail","Origin","Dest","Planned","Actual","Var_kg","Var_Pct","BurnRate","Cost","Anomaly"];
    const r = flights.map((f) => [f.flight_date,f.flight_number,f.tail_number,f.origin_icao,f.dest_icao,f.planned_fuel_kg,f.actual_fuel_kg,f.fuel_variance_kg,f.variance_percent,f.burn_rate_kg_hr,f.total_fuel_cost,f.anomaly_flag]);
    const a = document.createElement("a"); a.href = encodeURI("data:text/csv;charset=utf-8," + [h.join(","), ...r.map((e) => e.join(","))].join("\n")); a.download = "fuel_report.csv"; a.click();
  };

  const exportChartAsPNG = (ref: any, name: string) => {
    const svg = ref.current?.querySelector("svg"); if (!svg) return;
    const c = document.createElement("canvas"); const sz = svg.getBoundingClientRect(); c.width = sz.width * 2; c.height = sz.height * 2;
    const ctx = c.getContext("2d"); const img = new Image();
    img.onload = () => { if (ctx) { ctx.fillStyle = "#ffffff"; ctx.fillRect(0,0,c.width,c.height); ctx.drawImage(img,0,0,c.width,c.height); const a = document.createElement("a"); a.download = `${name}.png`; a.href = c.toDataURL("image/png"); a.click(); } };
    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(new XMLSerializer().serializeToString(svg))));
  };
  const totalCost = flights.reduce((s, f) => s + Number(f.total_fuel_cost), 0);
  const anomalies = flights.filter((f) => f.anomaly_flag).length;

  return (
    <div className="min-h-screen min-h-screen bg-[#FAF6F0] text-[#3B0D11] p-4 md:p-6 flex flex-col lg:flex-row gap-6 print:bg-white print:text-black">
      <Sidebar flightCount={flights.length} />
      <main className="flex-1 bg-white/90 rounded-3xl p-6 md:p-8 border border-[#7A1C24]/15 shadow-sm overflow-hidden">
      <header className="flex flex-wrap justify-between items-center border-b border-[#7A1C24]/15 pb-6 mb-8 gap-4">
        <div><h1 className="text-2xl font-bold text-[#7A1C24] print:text-black">Aviation Fleet Fuel Analytics</h1><p className="text-sm text-zinc-500">Logged in as: {userEmail}</p></div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button onClick={() => { setEditingId(null); setFormData(defaultForm); setShowForm(!showForm); }} className="px-4 py-2 bg-sky-600 rounded-2xl text-sm font-medium">{showForm ? "Close Form" : "+ Log Flight Data"}</button>
          <button onClick={exportToCSV} className="px-3 py-2 bg-emerald-700 rounded-2xl text-sm font-medium">Export CSV</button>
          <button onClick={() => window.print()} className="px-3 py-2 bg-indigo-700 rounded-2xl text-sm font-medium">Export PDF</button>
          <button onClick={async () => { await supabase.auth.signOut(); router.push("/login"); }} className="px-3 py-2 bg-white shadow-xs border border-[#7A1C24]/15 rounded-2xl text-sm">Sign Out</button>
        </div>
      </header>
      {showForm && (
        <div className="bg-white shadow-xs border border-[#7A1C24]/15 rounded-2xl p-6 mb-8 print:hidden">
          <h2 className="text-lg font-semibold text-[#7A1C24] mb-4">{editingId ? `Edit: ${formData.flight_number}` : "Log Flight Telemetry"}</h2>
          {formError && <div className="mb-4 p-3 bg-rose-950 border border-rose-700 text-rose-300 text-sm rounded">{formError}</div>}
          <div className="flex flex-wrap gap-2 mb-4 p-3 bg-[#FAF6F0] rounded-2xl border border-[#7A1C24]/15 items-center text-xs">
            <span className="text-[#7A1C24] font-semibold">FR24 / FlightAware Auto-Calc:</span>
            <select value={burnStd} onChange={(e) => setBurnStd(Number(e.target.value))} className="p-1.5 bg-white shadow-xs border border-[#7A1C24]/15 rounded">
              <option value={2400}>A320 (2,400 kg/hr)</option>
              <option value={2700}>A321 (2,700 kg/hr)</option>
              <option value={2500}>B737-800 (2,500 kg/hr)</option>
              <option value={2200}>B737 MAX 8 (2,200 kg/hr)</option>
            </select>
            <span>Sched Mins:</span>
            <input type="number" value={schedMins} onChange={(e) => setSchedMins(Number(e.target.value))} className="w-16 p-1 bg-white shadow-xs border border-[#7A1C24]/15 rounded text-center" />
            <button type="button" onClick={() => setFormData({ ...formData, planned_fuel_kg: Math.round((schedMins / 60) * burnStd), actual_fuel_kg: Math.round((formData.block_time_mins / 60) * burnStd) })} className="px-3 py-1 bg-white hover:bg-[#FAF6F0] text-zinc-800 border border-[#7A1C24]/15 rounded text-white font-medium">Calculate Fuel from Mins</button>
          </div>
          <form onSubmit={handleSubmitFlight} className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
            <div><label className="block text-zinc-500 mb-1">Flight No.</label><input type="text" required value={formData.flight_number} onChange={(e) => setFormData({ ...formData, flight_number: e.target.value })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded" /></div>
            <div><label className="block text-zinc-500 mb-1">Date</label><input type="date" required value={formData.flight_date} onChange={(e) => setFormData({ ...formData, flight_date: e.target.value })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded" /></div>
            <div><label className="block text-zinc-500 mb-1">Tail</label><input type="text" required value={formData.tail_number} onChange={(e) => setFormData({ ...formData, tail_number: e.target.value.toUpperCase() })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded uppercase" /></div>
            <div><label className="block text-zinc-500 mb-1">Actual Mins</label><input type="number" required value={formData.block_time_mins} onChange={(e) => setFormData({ ...formData, block_time_mins: Number(e.target.value) })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded" /></div>
            <div><label className="block text-zinc-500 mb-1">Origin</label><input type="text" maxLength={4} required value={formData.origin_icao} onChange={(e) => setFormData({ ...formData, origin_icao: e.target.value.toUpperCase() })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded uppercase" /></div>
            <div><label className="block text-zinc-500 mb-1">Dest</label><input type="text" maxLength={4} required value={formData.dest_icao} onChange={(e) => setFormData({ ...formData, dest_icao: e.target.value.toUpperCase() })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded uppercase" /></div>
            <div><label className="block text-zinc-500 mb-1">Planned (kg)</label><input type="number" required value={formData.planned_fuel_kg} onChange={(e) => setFormData({ ...formData, planned_fuel_kg: Number(e.target.value) })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded" /></div>
            <div><label className="block text-zinc-500 mb-1">Actual (kg)</label><input type="number" required value={formData.actual_fuel_kg} onChange={(e) => setFormData({ ...formData, actual_fuel_kg: Number(e.target.value) })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded" /></div>
            <div><label className="block text-zinc-500 mb-1">Distance (NM)</label><input type="number" required value={formData.distance_nm} onChange={(e) => setFormData({ ...formData, distance_nm: Number(e.target.value) })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded" /></div>
            <div><label className="block text-zinc-500 mb-1">Fuel Price (THB/kg)</label><input type="number" step="0.01" required value={formData.fuel_price_per_kg} onChange={(e) => setFormData({ ...formData, fuel_price_per_kg: Number(e.target.value) })} className="w-full p-2 bg-[#FAF6F0] border border-[#7A1C24]/15 rounded" /></div>
            <div className="md:col-span-4 flex justify-end gap-2 mt-2">
              {editingId && <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="px-4 py-2 bg-[#FAF6F0] hover:bg-zinc-200 text-zinc-800 rounded">Cancel</button>}
              <button type="submit" disabled={submitting} className="px-6 py-2 bg-[#7A1C24] text-white rounded font-medium">{submitting ? "Saving..." : "Save Record"}</button>
            </div>
          </form>
        </div>
      )}
            <div className="bg-gradient-to-r from-[#7A1C24] to-[#521117] text-[#FAF6F0] p-6 rounded-3xl mb-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
        <div>
          <span className="px-3 py-1 bg-[#F7E396] text-[#7A1C24] rounded-full text-[11px] font-bold tracking-wider uppercase">LIVE FLEET TELEMETRY HUD</span>
          <h2 className="text-xl font-bold mt-2">Active Corridor: {flights[0]?.origin_icao || "VTBS"} ➔ {flights[0]?.dest_icao || "VTSP"}</h2>
          <p className="text-xs text-[#A8D1E7] mt-1">Lead Aircraft: {flights[0]?.tail_number || "HS-TBA"} • Burn Rate: {flights[0]?.burn_rate_kg_hr || 2400} kg/hr</p>
        </div>
        <div className="flex items-center gap-4 bg-white/10 px-5 py-3 rounded-2xl border border-white/15">
          <svg width="56" height="36" style={{width:56,height:36}} className="text-[#F7E396]" viewBox="0 0 64 40" fill="currentColor">
            <path d="M62 20c0-1.7-2.5-3-6-3H40L24 3h-5l8 14H13l-5-6H4l3 9-3 9h4l5-6h14l-8 14h5l16-14h16c3.5 0 6-1.3 6-3z"/>
          </svg>
          <div className="text-xs">
            <div className="text-[#A8D1E7] font-semibold">Fuel Efficiency Index</div>
            <div className="text-lg font-black text-[#F7E396]">{anomalies === 0 ? "OPTIMAL (98.4%)" : "ADVISORY CHECK"}</div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white shadow-xs p-6 rounded-2xl border border-[#7A1C24]/15"><p className="text-zinc-500 text-sm">Tracked Sectors</p><p className="text-3xl font-bold mt-2">{flights.length}</p></div>
        <div className="bg-white shadow-xs p-6 rounded-2xl border border-[#7A1C24]/15"><p className="text-zinc-500 text-sm">Total Fuel Cost</p><p className="text-3xl font-bold mt-2 text-[#7A1C24]">{totalCost.toLocaleString()} THB</p></div>
        <div className="bg-white shadow-xs p-6 rounded-2xl border border-[#7A1C24]/15"><p className="text-zinc-500 text-sm">{"Anomalies (>5%)"}</p><p className="text-3xl font-bold mt-2 text-red-700">{anomalies}</p></div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div ref={paretoRef} className="bg-white shadow-xs p-6 rounded-2xl border border-[#7A1C24]/15">
          <div className="flex justify-between items-center mb-4"><h3 className="font-semibold text-[#7A1C24]">Pareto: Excess Fuel by Tail</h3><button onClick={() => exportChartAsPNG(paretoRef, "pareto")} className="px-2 py-1 bg-[#FAF6F0] hover:bg-zinc-200 text-zinc-800 text-xs rounded border border-[#7A1C24]/15 print:hidden">Export PNG</button></div>
          <div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={paretoData}><CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" /><XAxis dataKey="tail" stroke="#52525B" /><YAxis yAxisId="left" stroke="#7A1C24" /><YAxis yAxisId="right" orientation="right" stroke="#f59e0b" domain={[0, 100]} /><Tooltip /><Legend /><Bar yAxisId="left" dataKey="excess_kg" name="Excess (kg)" fill="#7A1C24" /><Line yAxisId="right" type="monotone" dataKey="cumulative_pct" name="Cumulative (%)" stroke="#f59e0b" /></ComposedChart></ResponsiveContainer></div>
        </div>
        <div ref={forecastRef} className="bg-white shadow-xs p-6 rounded-2xl border border-[#7A1C24]/15">
          <div className="flex justify-between items-center mb-4"><h3 className="font-semibold text-[#7A1C24]">Burn Rate Trend & Forecast</h3><button onClick={() => exportChartAsPNG(forecastRef, "forecast")} className="px-2 py-1 bg-[#FAF6F0] hover:bg-zinc-200 text-zinc-800 text-xs rounded border border-[#7A1C24]/15 print:hidden">Export PNG</button></div>
          <div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={trendForecastData}><CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" /><XAxis dataKey="label" stroke="#52525B" /><YAxis stroke="#52525B" /><Tooltip /><Legend /><Line type="monotone" dataKey="actual_burn" name="Actual (kg/hr)" stroke="#7A1C24" /><Line type="monotone" dataKey="forecast_burn" name="Forecast (kg/hr)" stroke="#6BA3C2" strokeDasharray="5 5" /></LineChart></ResponsiveContainer></div>
        </div>
      </div>
      <div className="bg-white shadow-xs rounded-2xl border border-[#7A1C24]/15 overflow-x-auto">
        <div className="p-4 border-b border-[#7A1C24]/15 font-semibold">Flight Telemetry & Fuel Variance</div>
        {loading ? <p className="p-6 text-zinc-500">Loading...</p> : (
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FAF6F0] text-zinc-500"><tr><th className="p-4">Date</th><th className="p-4">Flight</th><th className="p-4">Tail</th><th className="p-4">Route</th><th className="p-4">Burn Rate</th><th className="p-4">Variance</th><th className="p-4">Status</th><th className="p-4 print:hidden">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-800">
              {flights.map((f) => (
                <tr key={f.flight_id} className="hover:bg-[#FAF6F0] hover:bg-zinc-200 text-zinc-800/40">
                  <td className="p-4 text-zinc-500">{f.flight_date}</td><td className="p-4 font-medium">{f.flight_number}</td><td className="p-4">{f.tail_number}</td><td className="p-4">{f.origin_icao} → {f.dest_icao}</td><td className="p-4">{f.burn_rate_kg_hr}</td>
                  <td className={`p-4 font-semibold ${f.variance_percent > 5 ? "text-red-700" : "text-emerald-700"}`}>{f.variance_percent > 0 ? `+${f.variance_percent}%` : `${f.variance_percent}%`}</td>
                  <td className="p-4">{f.anomaly_flag ? <span className="px-2 py-1 bg-rose-950 text-red-700 rounded text-xs">Investigate</span> : <span className="px-2 py-1 bg-emerald-950 text-emerald-700 rounded text-xs">Normal</span>}</td>
                  <td className="p-4 flex gap-2 print:hidden"><button onClick={() => handleEditClick(f)} className="px-2 py-1 bg-[#FAF6F0] hover:bg-zinc-200 text-zinc-800 text-[#7A1C24] rounded text-xs">Edit</button><button onClick={() => handleDeleteClick(f.flight_id, f.flight_number)} className="px-2 py-1 bg-[#FAF6F0] hover:bg-zinc-200 text-zinc-800 text-rose-300 rounded text-xs">Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      </main>
    </div>
  );
}
