"use client";
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { ComposedChart, Bar, Line, LineChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

interface FlightMetric {
  flight_id: string; flight_number: string; flight_date: string; tail_number: string; aircraft_type: string;
  origin_icao: string; dest_icao: string; block_time_mins: number; payload_kg: number; planned_fuel_kg: number;
  actual_fuel_kg: number; fuel_price_per_kg: number; fuel_variance_kg: number; variance_percent: number;
  burn_rate_kg_hr: number; total_fuel_cost: number; anomaly_flag: boolean;
}

export default function DashboardPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState("");
  const [flights, setFlights] = useState<FlightMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const paretoRef = useRef<HTMLDivElement>(null);
  const forecastRef = useRef<HTMLDivElement>(null);
  const defaultForm = { flight_number: "FL305", flight_date: "2026-12-03", tail_number: "HS-TBA", origin_icao: "VTBS", dest_icao: "VTSP", block_time_mins: 85, payload_kg: 15200, planned_fuel_kg: 3200, actual_fuel_kg: 3450, fuel_price_per_kg: 28.9 };
  const [formData, setFormData] = useState(defaultForm);
}  const fetchAnalytics = useCallback(async () => {
    try { const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/analytics`); const json = await res.json(); setFlights(json.data || []); } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.push("/login"); return; }
      setUserEmail(session.user.email ?? "ops_engineer"); fetchAnalytics();
    });
  }, [router, fetchAnalytics]);

  const paretoData = useMemo(() => {
    const map: Record<string, number> = {};
    flights.forEach((f) => { map[f.tail_number] = (map[f.tail_number] || 0) + Math.max(0, Number(f.fuel_variance_kg)); });
    const sorted = Object.entries(map).map(([tail, excess_kg]) => ({ tail, excess_kg })).sort((a, b) => b.excess_kg - a.excess_kg);
    const total = sorted.reduce((s, i) => s + i.excess_kg, 0); let cum = 0;
    return sorted.map((i) => { cum += i.excess_kg; return { ...i, cumulative_pct: total > 0 ? Math.round((cum / total) * 100) : 0 }; });
  }, [flights]);

  const trendForecastData = useMemo(() => {
    const sorted = [...flights].sort((a, b) => a.flight_date.localeCompare(b.flight_date)); const n = sorted.length; if (n === 0) return [];
    let sx = 0, sy = 0, sxy = 0, sxx = 0; sorted.forEach((f, i) => { const y = Number(f.burn_rate_kg_hr); sx += i; sy += y; sxy += i * y; sxx += i * i; });
    const slope = n > 1 ? (n * sxy - sx * sy) / (n * sxx - sx * sx) : 0; const intercept = (sy - slope * sx) / n;
    const hist = sorted.map((f, i) => ({ label: `${f.flight_number} (${f.flight_date.slice(5)})`, actual_burn: Number(f.burn_rate_kg_hr), forecast_burn: Math.round(intercept + slope * i) }));
    const fut = [1, 2, 3].map((s) => ({ label: `Forecast +${s}`, actual_burn: null, forecast_burn: Math.max(0, Math.round(intercept + slope * (n - 1 + s))) }));
    return [...hist, ...fut];
  }, [flights]);

  const handleSubmitFlight = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmitting(true); setFormError("");
    try {
      const url = editingId ? `${process.env.NEXT_PUBLIC_API_URL}/api/flights/${editingId}` : `${process.env.NEXT_PUBLIC_API_URL}/api/flights`;
      const res = await fetch(url, { method: editingId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...formData, uploaded_by: userEmail }) });
      const result = await res.json();
      if (!res.ok) setFormError(typeof result.detail === "string" ? result.detail : JSON.stringify(result.detail));
      else { setShowForm(false); setEditingId(null); setFormData(defaultForm); fetchAnalytics(); }
    } catch { setFormError("Connection failed"); } finally { setSubmitting(false); }
  };

  const handleEditClick = (f: FlightMetric) => {
    setEditingId(f.flight_id);
    setFormData({ flight_number: f.flight_number, flight_date: f.flight_date, tail_number: f.tail_number, origin_icao: f.origin_icao, dest_icao: f.dest_icao, block_time_mins: Number(f.block_time_mins || 85), payload_kg: Number(f.payload_kg || 15000), planned_fuel_kg: Number(f.planned_fuel_kg || 3000), actual_fuel_kg: Number(f.actual_fuel_kg || 3100), fuel_price_per_kg: Number(f.fuel_price_per_kg || 28.5) });
    setShowForm(true); window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteClick = async (id: string, num: string) => {
    if (!confirm(`Delete ${num}?`)) return;
    await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/flights/${id}`, { method: "DELETE" }); fetchAnalytics();
  };

  const exportToCSV = () => {
    const h = ["Date","Flight","Tail","Type","Origin","Dest","Planned_kg","Actual_kg","Var_kg","Var_Pct","BurnRate","Cost_THB","Anomaly"];
    const r = flights.map((f) => [f.flight_date,f.flight_number,f.tail_number,f.aircraft_type,f.origin_icao,f.dest_icao,f.planned_fuel_kg,f.actual_fuel_kg,f.fuel_variance_kg,f.variance_percent,f.burn_rate_kg_hr,f.total_fuel_cost,f.anomaly_flag]);
    const a = document.createElement("a"); a.href = encodeURI("data:text/csv;charset=utf-8," + [h.join(","), ...r.map((e) => e.join(","))].join("\n")); a.download = `fuel_report_${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };

  const exportChartAsPNG = (ref: React.RefObject<HTMLDivElement | null>, name: string) => {
    const svg = ref.current?.querySelector("svg"); if (!svg) return;
    const canvas = document.createElement("canvas"); const sz = svg.getBoundingClientRect(); canvas.width = sz.width * 2; canvas.height = sz.height * 2;
    const ctx = canvas.getContext("2d"); const img = new Image();
    img.onload = () => { if (ctx) { ctx.fillStyle = "#0f172a"; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(img,0,0,canvas.width,canvas.height); const a = document.createElement("a"); a.download = `${name}.png`; a.href = canvas.toDataURL("image/png"); a.click(); } };
    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(new XMLSerializer().serializeToString(svg))));
  };

  const totalCost = flights.reduce((s, f) => s + Number(f.total_fuel_cost), 0);
  const anomalies = flights.filter((f) => f.anomaly_flag).length;
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10 print:bg-white print:text-black">
      <header className="flex flex-wrap justify-between items-center border-b border-slate-800 pb-6 mb-8 gap-4">
        <div><h1 className="text-2xl font-bold text-sky-400 print:text-black">Aviation Fleet Fuel Analytics</h1><p className="text-sm text-slate-400">Logged in as: {userEmail}</p></div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button onClick={() => { setEditingId(null); setFormData(defaultForm); setShowForm(!showForm); }} className="px-4 py-2 bg-sky-600 hover:bg-sky-500 rounded-lg text-sm font-medium">{showForm ? "Close Form" : "+ Log Flight Data"}</button>
          <button onClick={exportToCSV} className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg text-sm font-medium">Export CSV</button>
          <button onClick={() => window.print()} className="px-3 py-2 bg-indigo-700 hover:bg-indigo-600 rounded-lg text-sm font-medium">Export PDF</button>
          <button onClick={async () => { await supabase.auth.signOut(); router.push("/login"); }} className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm">Sign Out</button>
        </div>
      </header>

      {showForm && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 mb-8 print:hidden">
          <h2 className="text-lg font-semibold text-sky-400 mb-4">{editingId ? `Edit Flight: ${formData.flight_number}` : "Record New Flight Telemetry"}</h2>
          {formError && <div className="mb-4 p-3 bg-rose-950/70 border border-rose-700 text-rose-300 text-sm rounded-lg">{formError}</div>}
          <form onSubmit={handleSubmitFlight} className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
            <div><label className="block text-slate-400 mb-1">Flight No.</label><input type="text" required value={formData.flight_number} onChange={(e) => setFormData({ ...formData, flight_number: e.target.value })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Date</label><input type="date" required value={formData.flight_date} onChange={(e) => setFormData({ ...formData, flight_date: e.target.value })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Tail Number</label><input type="text" required value={formData.tail_number} onChange={(e) => setFormData({ ...formData, tail_number: e.target.value.toUpperCase() })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase" /></div>
            <div><label className="block text-slate-400 mb-1">Block Time (mins)</label><input type="number" required value={formData.block_time_mins} onChange={(e) => setFormData({ ...formData, block_time_mins: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Origin ICAO</label><input type="text" maxLength={4} required value={formData.origin_icao} onChange={(e) => setFormData({ ...formData, origin_icao: e.target.value.toUpperCase() })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase" /></div>
            <div><label className="block text-slate-400 mb-1">Destination ICAO</label><input type="text" maxLength={4} required value={formData.dest_icao} onChange={(e) => setFormData({ ...formData, dest_icao: e.target.value.toUpperCase() })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase" /></div>
            <div><label className="block text-slate-400 mb-1">Planned Fuel (kg)</label><input type="number" required value={formData.planned_fuel_kg} onChange={(e) => setFormData({ ...formData, planned_fuel_kg: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Actual Fuel (kg)</label><input type="number" required value={formData.actual_fuel_kg} onChange={(e) => setFormData({ ...formData, actual_fuel_kg: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div className="md:col-span-4 flex justify-end gap-2 mt-2">
              {editingId && <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="px-4 py-2 bg-slate-800 rounded-lg">Cancel</button>}
              <button type="submit" disabled={submitting} className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-medium">{submitting ? "Saving..." : editingId ? "Update Record" : "Submit Record"}</button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800"><p className="text-slate-400 text-sm">Tracked Flight Sectors</p><p className="text-3xl font-bold mt-2">{flights.length}</p></div>
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800"><p className="text-slate-400 text-sm">Total Fuel Expenditure</p><p className="text-3xl font-bold mt-2 text-sky-400">{totalCost.toLocaleString()} THB</p></div>
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800"><p className="text-slate-400 text-sm">{"Fuel Burn Anomalies (>5%)"}</p><p className="text-3xl font-bold mt-2 text-amber-400">{anomalies}</p></div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div ref={paretoRef} className="bg-slate-900 p-6 rounded-xl border border-slate-800">
          <div className="flex justify-between items-center mb-4">
            <div><h3 className="font-semibold text-sky-400">Pareto Analysis: Excess Fuel by Tail</h3><p className="text-xs text-slate-400">80/20 Root-cause identification (kg & cumulative %)</p></div>
            <button onClick={() => exportChartAsPNG(paretoRef, "pareto_excess_fuel")} className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-xs rounded border border-slate-700 print:hidden">Export PNG</button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={paretoData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" /><XAxis dataKey="tail" stroke="#94a3b8" fontSize={12} /><YAxis yAxisId="left" stroke="#38bdf8" fontSize={12} /><YAxis yAxisId="right" orientation="right" stroke="#f59e0b" domain={[0, 100]} fontSize={12} /><Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} /><Legend />
                <Bar yAxisId="left" dataKey="excess_kg" name="Excess Fuel (kg)" fill="#0284c7" radius={[4, 4, 0, 0]} /><Line yAxisId="right" type="monotone" dataKey="cumulative_pct" name="Cumulative (%)" stroke="#f59e0b" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div ref={forecastRef} className="bg-slate-900 p-6 rounded-xl border border-slate-800">
          <div className="flex justify-between items-center mb-4">
            <div><h3 className="font-semibold text-sky-400">Fuel Burn Rate Trend & Linear Forecast</h3><p className="text-xs text-slate-400">Actual kg/hr vs. 3-sector predictive regression</p></div>
            <button onClick={() => exportChartAsPNG(forecastRef, "fuel_burn_forecast")} className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-xs rounded border border-slate-700 print:hidden">Export PNG</button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendForecastData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" /><XAxis dataKey="label" stroke="#94a3b8" fontSize={11} /><YAxis stroke="#94a3b8" fontSize={12} /><Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} /><Legend />
                <Line type="monotone" dataKey="actual_burn" name="Actual Burn (kg/hr)" stroke="#10b981" strokeWidth={2} dot={{ r: 4 }} /><Line type="monotone" dataKey="forecast_burn" name="Trend / Forecast (kg/hr)" stroke="#a855f7" strokeDasharray="5 5" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-x-auto">
        <div className="p-4 border-b border-slate-800 font-semibold">Flight Telemetry & Fuel Variance</div>
        {loading ? <p className="p-6 text-slate-400">Loading flight data...</p> : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950 text-slate-400">
              <tr><th className="p-4">Date</th><th className="p-4">Flight</th><th className="p-4">Aircraft</th><th className="p-4">Route</th><th className="p-4">Burn Rate (kg/hr)</th><th className="p-4">Variance</th><th className="p-4">Status</th><th className="p-4 print:hidden">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {flights.map((f) => (
                <tr key={f.flight_id} className="hover:bg-slate-800/40">
                  <td className="p-4 text-slate-400">{f.flight_date}</td><td className="p-4 font-medium">{f.flight_number}</td><td className="p-4">{f.tail_number} ({f.aircraft_type})</td><td className="p-4">{f.origin_icao} → {f.dest_icao}</td><td className="p-4">{f.burn_rate_kg_hr}</td>
                  <td className={`p-4 font-semibold ${f.variance_percent > 5 ? "text-rose-400" : "text-emerald-400"}`}>{f.variance_percent > 0 ? `+${f.variance_percent}%` : `${f.variance_percent}%`}</td>
                  <td className="p-4">{f.anomaly_flag ? <span className="px-2 py-1 bg-rose-950 text-rose-400 border border-rose-800 rounded text-xs">Investigate</span> : <span className="px-2 py-1 bg-emerald-950 text-emerald-400 border border-emerald-800 rounded text-xs">Normal</span>}</td>
                  <td className="p-4 flex gap-2 print:hidden">
                    <button onClick={() => handleEditClick(f)} className="px-2.5 py-1 bg-slate-800 hover:bg-sky-900 text-sky-300 border border-slate-700 rounded text-xs">Edit</button>
                    <button onClick={() => handleDeleteClick(f.flight_id, f.flight_number)} className="px-2.5 py-1 bg-slate-800 hover:bg-rose-950 text-rose-300 border border-slate-700 rounded text-xs">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
          {formError && <div className="mb-4 p-3 bg-rose-950/70 border border-rose-700 text-rose-300 text-sm rounded-lg">{formError}</div>}
          <form onSubmit={handleSubmitFlight} className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
            <div><label className="block text-slate-400 mb-1">Flight No.</label><input type="text" required value={formData.flight_number} onChange={(e) => setFormData({ ...formData, flight_number: e.target.value })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Date</label><input type="date" required value={formData.flight_date} onChange={(e) => setFormData({ ...formData, flight_date: e.target.value })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Tail Number</label><input type="text" required value={formData.tail_number} onChange={(e) => setFormData({ ...formData, tail_number: e.target.value.toUpperCase() })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase" /></div>
            <div><label className="block text-slate-400 mb-1">Block Time (mins)</label><input type="number" required value={formData.block_time_mins} onChange={(e) => setFormData({ ...formData, block_time_mins: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Origin ICAO</label><input type="text" maxLength={4} required value={formData.origin_icao} onChange={(e) => setFormData({ ...formData, origin_icao: e.target.value.toUpperCase() })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase" /></div>
            <div><label className="block text-slate-400 mb-1">Destination ICAO</label><input type="text" maxLength={4} required value={formData.dest_icao} onChange={(e) => setFormData({ ...formData, dest_icao: e.target.value.toUpperCase() })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase" /></div>
            <div><label className="block text-slate-400 mb-1">Planned Fuel (kg)</label><input type="number" required value={formData.planned_fuel_kg} onChange={(e) => setFormData({ ...formData, planned_fuel_kg: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Actual Fuel (kg)</label><input type="number" required value={formData.actual_fuel_kg} onChange={(e) => setFormData({ ...formData, actual_fuel_kg: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div className="md:col-span-4 flex justify-end gap-2 mt-2">
              {editingId && <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="px-4 py-2 bg-slate-800 rounded-lg">Cancel</button>}
              <button type="submit" disabled={submitting} className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-medium">{submitting ? "Saving..." : editingId ? "Update Record" : "Submit Record"}</button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800"><p className="text-slate-400 text-sm">Tracked Flight Sectors</p><p className="text-3xl font-bold mt-2">{flights.length}</p></div>
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800"><p className="text-slate-400 text-sm">Total Fuel Expenditure</p><p className="text-3xl font-bold mt-2 text-sky-400">{totalCost.toLocaleString()} THB</p></div>
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800"><p className="text-slate-400 text-sm">{"Fuel Burn Anomalies (>5%)"}</p><p className="text-3xl font-bold mt-2 text-amber-400">{anomalies}</p></div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div ref={paretoRef} className="bg-slate-900 p-6 rounded-xl border border-slate-800">
          <div className="flex justify-between items-center mb-4">
            <div><h3 className="font-semibold text-sky-400">Pareto Analysis: Excess Fuel by Tail</h3><p className="text-xs text-slate-400">80/20 Root-cause identification (kg & cumulative %)</p></div>
            <button onClick={() => exportChartAsPNG(paretoRef, "pareto_excess_fuel")} className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-xs rounded border border-slate-700 print:hidden">Export PNG</button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={paretoData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" /><XAxis dataKey="tail" stroke="#94a3b8" fontSize={12} /><YAxis yAxisId="left" stroke="#38bdf8" fontSize={12} /><YAxis yAxisId="right" orientation="right" stroke="#f59e0b" domain={[0, 100]} fontSize={12} /><Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} /><Legend />
                <Bar yAxisId="left" dataKey="excess_kg" name="Excess Fuel (kg)" fill="#0284c7" radius={[4, 4, 0, 0]} /><Line yAxisId="right" type="monotone" dataKey="cumulative_pct" name="Cumulative (%)" stroke="#f59e0b" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div ref={forecastRef} className="bg-slate-900 p-6 rounded-xl border border-slate-800">
          <div className="flex justify-between items-center mb-4">
            <div><h3 className="font-semibold text-sky-400">Fuel Burn Rate Trend & Linear Forecast</h3><p className="text-xs text-slate-400">Actual kg/hr vs. 3-sector predictive regression</p></div>
            <button onClick={() => exportChartAsPNG(forecastRef, "fuel_burn_forecast")} className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-xs rounded border border-slate-700 print:hidden">Export PNG</button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendForecastData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" /><XAxis dataKey="label" stroke="#94a3b8" fontSize={11} /><YAxis stroke="#94a3b8" fontSize={12} /><Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} /><Legend />
                <Line type="monotone" dataKey="actual_burn" name="Actual Burn (kg/hr)" stroke="#10b981" strokeWidth={2} dot={{ r: 4 }} /><Line type="monotone" dataKey="forecast_burn" name="Trend / Forecast (kg/hr)" stroke="#a855f7" strokeDasharray="5 5" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-x-auto">
        <div className="p-4 border-b border-slate-800 font-semibold">Flight Telemetry & Fuel Variance</div>
        {loading ? <p className="p-6 text-slate-400">Loading flight data...</p> : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950 text-slate-400">
              <tr><th className="p-4">Date</th><th className="p-4">Flight</th><th className="p-4">Aircraft</th><th className="p-4">Route</th><th className="p-4">Burn Rate (kg/hr)</th><th className="p-4">Variance</th><th className="p-4">Status</th><th className="p-4 print:hidden">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {flights.map((f) => (
                <tr key={f.flight_id} className="hover:bg-slate-800/40">
                  <td className="p-4 text-slate-400">{f.flight_date}</td><td className="p-4 font-medium">{f.flight_number}</td><td className="p-4">{f.tail_number} ({f.aircraft_type})</td><td className="p-4">{f.origin_icao} → {f.dest_icao}</td><td className="p-4">{f.burn_rate_kg_hr}</td>
                  <td className={`p-4 font-semibold ${f.variance_percent > 5 ? "text-rose-400" : "text-emerald-400"}`}>{f.variance_percent > 0 ? `+${f.variance_percent}%` : `${f.variance_percent}%`}</td>
                  <td className="p-4">{f.anomaly_flag ? <span className="px-2 py-1 bg-rose-950 text-rose-400 border border-rose-800 rounded text-xs">Investigate</span> : <span className="px-2 py-1 bg-emerald-950 text-emerald-400 border border-emerald-800 rounded text-xs">Normal</span>}</td>
                  <td className="p-4 flex gap-2 print:hidden">
                    <button onClick={() => handleEditClick(f)} className="px-2.5 py-1 bg-slate-800 hover:bg-sky-900 text-sky-300 border border-slate-700 rounded text-xs">Edit</button>
                    <button onClick={() => handleDeleteClick(f.flight_id, f.flight_number)} className="px-2.5 py-1 bg-slate-800 hover:bg-rose-950 text-rose-300 border border-slate-700 rounded text-xs">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
