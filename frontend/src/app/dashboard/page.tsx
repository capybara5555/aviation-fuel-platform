"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface FlightMetric {
  flight_id: string;
  flight_number: string;
  flight_date: string;
  tail_number: string;
  aircraft_type: string;
  origin_icao: string;
  dest_icao: string;
  fuel_variance_kg: number;
  variance_percent: number;
  burn_rate_kg_hr: number;
  total_fuel_cost: number;
  anomaly_flag: boolean;
}

export default function DashboardPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string>("");
  const [flights, setFlights] = useState<FlightMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    flight_number: "FL301",
    flight_date: "2026-12-02",
    tail_number: "HS-TBA",
    origin_icao: "VTBS",
    dest_icao: "VTSP",
    block_time_mins: 85,
    payload_kg: 15200,
    planned_fuel_kg: 3200,
    actual_fuel_kg: 3450,
    fuel_price_per_kg: 28.9,
  });

  const fetchAnalytics = useCallback(async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/analytics`);
      const json = await res.json();
      setFlights(json.data || []);
    } catch (err) {
      console.error("Failed to fetch:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push("/login");
        return;
      }
      setUserEmail(session.user.email ?? "ops_engineer");
      fetchAnalytics();
    };
    checkAuth();
  }, [router, fetchAnalytics]);

  const handleCreateFlight = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError("");
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/flights`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, uploaded_by: userEmail }),
      });
      const result = await res.json();
      if (!res.ok) {
        setFormError(typeof result.detail === "string" ? result.detail : JSON.stringify(result.detail));
      } else {
        setShowForm(false);
        fetchAnalytics();
      }
    } catch {
      setFormError("ไม่สามารถเชื่อมต่อ FastAPI Back-end ได้");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const totalCost = flights.reduce((sum, f) => sum + Number(f.total_fuel_cost), 0);
  const anomalies = flights.filter((f) => f.anomaly_flag).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <header className="flex flex-wrap justify-between items-center border-b border-slate-800 pb-6 mb-8 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sky-400">Aviation Fleet Fuel Analytics</h1>
          <p className="text-sm text-slate-400">Logged in as: {userEmail}</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 rounded-lg text-sm font-medium transition"
          >
            {showForm ? "Close Form" : "+ Log Flight Data"}
          </button>
          <button
            onClick={handleLogout}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-sm"
          >
            Sign Out
          </button>
        </div>
      </header>

      {showForm && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 mb-8">
          <h2 className="text-lg font-semibold text-sky-400 mb-4">Record New Flight Telemetry (with Pydantic Validation)</h2>
          {formError && (
            <div className="mb-4 p-3 bg-rose-950/70 border border-rose-700 text-rose-300 text-sm rounded-lg">
              Validation Error: {formError}
            </div>
          )}
          <form onSubmit={handleCreateFlight} className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
            <div>
              <label className="block text-slate-400 mb-1">Flight No.</label>
              <input type="text" required value={formData.flight_number} onChange={(e) => setFormData({ ...formData, flight_number: e.target.value })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Date</label>
              <input type="date" required value={formData.flight_date} onChange={(e) => setFormData({ ...formData, flight_date: e.target.value })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Tail Number (เลือกหรือพิมพ์ใหม่)</label>
              <input
                type="text"
                list="tail-options"
                required
                placeholder="เช่น HS-TBA หรือ HS-TBD"
                value={formData.tail_number}
                onChange={(e) => setFormData({ ...formData, tail_number: e.target.value.toUpperCase() })}
                className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase"
              />
              <datalist id="tail-options">
                <option value="HS-TBA">A320-214</option>
                <option value="HS-TBB">A321-111</option>
                <option value="HS-TBC">B737-8 MAX</option>
              </datalist>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Block Time (mins)</label>
              <input type="number" required value={formData.block_time_mins} onChange={(e) => setFormData({ ...formData, block_time_mins: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Origin ICAO (4 ตัวอักษร)</label>
              <input
                type="text"
                list="airport-options"
                maxLength={4}
                required
                placeholder="เช่น VTBS, WSSS"
                value={formData.origin_icao}
                onChange={(e) => setFormData({ ...formData, origin_icao: e.target.value.toUpperCase() })}
                className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Destination ICAO (4 ตัวอักษร)</label>
              <input
                type="text"
                list="airport-options"
                maxLength={4}
                required
                placeholder="เช่น VTSP, RJTT"
                value={formData.dest_icao}
                onChange={(e) => setFormData({ ...formData, dest_icao: e.target.value.toUpperCase() })}
                className="w-full p-2 bg-slate-950 border border-slate-800 rounded uppercase"
              />
              <datalist id="airport-options">
                <option value="VTBS">Suvarnabhumi (BKK)</option>
                <option value="VTBD">Don Mueang (DMK)</option>
                <option value="VTCC">Chiang Mai (CNX)</option>
                <option value="VTSP">Phuket (HKT)</option>
                <option value="WSSS">Singapore Changi (SIN)</option>
                <option value="RJTT">Tokyo Haneda (HND)</option>
              </datalist>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Planned Fuel (kg)</label>
              <input type="number" required value={formData.planned_fuel_kg} onChange={(e) => setFormData({ ...formData, planned_fuel_kg: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Actual Fuel (kg)</label>
              <input type="number" required value={formData.actual_fuel_kg} onChange={(e) => setFormData({ ...formData, actual_fuel_kg: Number(e.target.value) })} className="w-full p-2 bg-slate-950 border border-slate-800 rounded" />
            </div>
            <div className="md:col-span-4 flex justify-end mt-2">
              <button type="submit" disabled={submitting} className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-medium">
                {submitting ? "Validating & Saving..." : "Submit Flight Record"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800">
          <p className="text-slate-400 text-sm">Tracked Flight Sectors</p>
          <p className="text-3xl font-bold mt-2">{flights.length}</p>
        </div>
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800">
          <p className="text-slate-400 text-sm">Total Fuel Expenditure</p>
          <p className="text-3xl font-bold mt-2 text-sky-400">{totalCost.toLocaleString()} THB</p>
        </div>
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800">
          <p className="text-slate-400 text-sm">{"Fuel Burn Anomalies (>5%)"}</p>
          <p className="text-3xl font-bold mt-2 text-amber-400">{anomalies}</p>
        </div>
      </div>

      <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-x-auto">
        <div className="p-4 border-b border-slate-800 font-semibold">Flight Telemetry & Fuel Variance</div>
        {loading ? (
          <div className="p-6 text-center text-slate-400">Loading flight data...</div>
        ) : flights.length === 0 ? (
          <div className="p-6 text-center text-slate-400">No flight data available.</div>
        ) : (
          <table className="min-w-full text-sm">
            <thead className="bg-slate-800">
              <tr>
                <th className="px-4 py-2 text-left">Flight No.</th>
                <th className="px-4 py-2 text-left">Date</th>
                <th className="px-4 py-2 text-left">Tail No.</th>
                <th className="px-4 py-2 text-left">Origin</th>
                <th className="px-4 py-2 text-left">Destination</th>
                <th className="px-4 py-2 text-right">Fuel Variance (kg)</th>
                <th className="px-4 py-2 text
-right">Variance (%)</th>
                <th className="px-4 py-2 text-right">Burn Rate (kg/hr)</th>
                <th className="px-4 py-2 text-right">Total Fuel Cost (THB)</th>
                <th className="px-4 py-2 text-center">Anomaly</th>
              </tr>
            </thead>
            <tbody>
              {flights.map((flight) => (
                <tr key={flight.flight_id} className="border-b border-slate-800 hover:bg-slate-950/50 transition">
                  <td className="px-4 py-2">{flight.flight_number}</td>
                  <td className="px-4 py-2">{flight.flight_date}</td>
                  <td className="px-4 py-2">{flight.tail_number}</td>
                  <td className="px-4 py-2">{flight.origin_icao}</td>
                  <td className="px-4 py-2">{flight.dest_icao}</td>
                  <td className="px-4 py-2 text-right">{flight.fuel_variance_kg.toLocaleString()}</td>
                  <td className="px-4 py-2 text-right">{flight.variance_percent.toFixed(2)}%</td>
                  <td className="px-4 py-2 text-right">{flight.burn_rate_kg_hr.toFixed(2)}</td>
                  <td className="px-4 py-2 text-right">{flight.total_fuel_cost.toLocaleString()}</td>
                  <td className={`px-4 py-2 text-center ${flight.anomaly_flag ? "text-amber-400" : "text-slate-400"}`}>
                    {flight.anomaly_flag ? "⚠️" : "✅"}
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