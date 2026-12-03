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

  const defaultForm = {
    flight_number: "FL305", flight_date: "2026-12-03", tail_number: "HS-TBA", origin_icao: "VTBS", dest_icao: "VTSP",
    block_time_mins: 85, payload_kg: 15200, planned_fuel_kg: 3200, actual_fuel_kg: 3450, fuel_price_per_kg: 28.9,
  };
  const [formData, setFormData] = useState(defaultForm);

  const fetchAnalytics = useCallback(async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/analytics`);
      const json = await res.json();
      setFlights(json.data || []);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.push("/login"); return; }
      setUserEmail(session.user.email ?? "ops_engineer");
      fetchAnalytics();
    });
  }, [router, fetchAnalytics]);

  const paretoData = useMemo(() => {
    const map: Record<string, number> = {};
    flights.forEach((f) => { map[f.tail_number] = (map[f.tail_number] || 0) + Math.max(0, Number(f.fuel_variance_kg)); });
    const sorted = Object.entries(map).map(([tail, excess_kg]) => ({ tail, excess_kg })).sort((a, b) => b.excess_kg - a.excess_kg);
    const total = sorted.reduce((s, i) => s + i.excess_kg, 0);
    let cum = 0;
    return sorted.map((i) => { cum += i.excess_kg; return { ...i, cumulative_pct: total > 0 ? Math.round((cum / total) * 100) : 0 }; });
  }, [flights]);

  const trendForecastData = useMemo(() => {
    const sorted = [...flights].sort((a, b) => a.flight_date.localeCompare(b.flight_date));
    const n = sorted.length;
    if (n === 0) return [];
    let sx = 0, sy = 0, sxy = 0, sxx = 0;
    sorted.forEach((f, i) => { const y = Number(f.burn_rate_kg_hr); sx += i; sy += y; sxy += i * y; sxx += i * i; });
    const slope = n > 1 ? (n * sxy - sx * sy) / (n * sxx - sx * sx) : 0;
    const intercept = (sy - slope * sx) / n;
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
    if (!confirm(`Delete flight ${num}?`)) return;
    await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/flights/${id}`, { method: "DELETE" });
    fetchAnalytics();
  };

  const exportToCSV = () => {
    const h = ["Date","Flight","Tail","Type","Origin","Dest","Planned_kg","Actual_kg","Var_kg","Var_Pct","BurnRate","Cost_THB","Anomaly"];
    const r = flights.map((f) => [f.flight_date,f.flight_number,f.tail_number,f.aircraft_type,f.origin_icao,f.dest_icao,f.planned_fuel_kg,f.actual_fuel_kg,f.fuel_variance_kg,f.variance_percent,f.burn_rate_kg_hr,f.total_fuel_cost,f.anomaly_flag]);
    const a = document.createElement("a");
    a.href = encodeURI("data:text/csv;charset=utf-8," + [h.join(","), ...r.map((e) => e.join(","))].join("\n"));
    a.download = `fuel_report_${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };

  const exportChartAsPNG = (ref: React.RefObject<HTMLDivElement | null>, name: string) => {
    const svg = ref.current?.querySelector("svg"); if (!svg) return;
    const canvas = document.createElement("canvas"); const sz = svg.getBoundingClientRect();
    canvas.width = sz.width * 2; canvas.height = sz.height * 2;
    const ctx = canvas.getContext("2d"); const img = new Image();
    img.onload = () => { if (ctx) { ctx.fillStyle = "#0f172a"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height); const a = document.createElement("a"); a.download = `${name}.png`; a.href = canvas.toDataURL("image/png"); a.click(); } };
    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(new XMLSerializer().serializeToString(svg))));
  };

  const totalCost = flights.reduce((s, f) => s + Number(f.total_fuel_cost), 0);
  const anomalies = flights.filter((f) => f.anomaly_flag).length;

  return (
    <div>className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10 print:bg-white print:text-black">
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
        <><div> className="bg-slate-900 border border-slate-800 rounded-xl p-6 mb-8 print:hidden"</div><h2 className="text-lg font-semibold text-sky-400 mb-4">{editingId ? `Edit Flight: ${formData.flight_number}` : "Record New Flight Telemetry"}</h2></>
        {formError && <div className="mb-4 p-3 bg-rose-950/70 border border-rose-700 text-rose-300 text-sm rounded-lg">{formError}</div>}
          <form></form> onSubmit={handleSubmitFlight} className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
            <div><label className="block text-slate-400 mb-1">Flight No.</label><input type="text" required value={formData.flight_number} onChange={(e) => setFormData({ ...formData, flight_number: e.target.value })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Date</label><input type="date" required value={formData.flight_date} onChange={(e) => setFormData({ ...formData, flight_date: e.target.value })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>
            <div><label className="block text-slate-400 mb-1">Tail Number</label><input type="text" required value={formData.tail_number} onChange={(e) => setFormData({ ...formData, tail_number: e.target.value.toUpperCase() })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase" /></div>
            <div><label className="block text-slate-400 mb-1">Block Time (mins)</label><input type="number" required value={formData.block_time_mins} onChange={(e) => setFormData({ ...formData, block_time_mins: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" /></div>


            
