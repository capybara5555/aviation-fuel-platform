"use client";
import { useEffect, useState, useMemo } from "react";
import Sidebar from "@/components/Sidebar";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

export default function OpsIntelligencePage() {
  const [flights, setFlights] = useState<any[]>([]);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/analytics`)
      .then((r) => r.json())
      .then((j) => setFlights(j.data || []));
  }, []);

  const opsData = useMemo(() => {
    return flights.map((f) => {
      const dist = Number(f.distance_nm || 400);
      const mins = Number(f.block_time_mins || 80);
      const blockSpeedKts = Math.round(dist / (mins / 60));
      const actualFuel = Number(f.actual_fuel_kg || 3000);
      return {
        flight: f.flight_number,
        route: `${f.origin_icao}-${f.dest_icao}`,
        speed_kts: blockSpeedKts,
        climb_kg: Math.round(actualFuel * 0.28),
        cruise_kg: Math.round(actualFuel * 0.54),
        descent_hold_kg: Math.round(actualFuel * 0.18),
      };
    });
  }, [flights]);

  const avgSpeed = opsData.length ? Math.round(opsData.reduce((s, x) => s + x.speed_kts, 0) / opsData.length) : 0;

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3B0D11] p-4 md:p-6 flex flex-col lg:flex-row gap-6">
      <Sidebar flightCount={flights.length} />
      <main className="flex-1 bg-white/85 rounded-3xl p-6 md:p-8 border border-[#7A1C24]/15 shadow-sm">
        <div className="border-b border-[#7A1C24]/10 pb-5 mb-6">
          <span className="px-3 py-1 bg-[#A8D1E7] text-[#7A1C24] rounded-full text-xs font-bold">ADS-B / FLIGHTRADAR24 ANALYTICS</span>
          <h1 className="text-2xl font-bold mt-2">Flight Profile & Airspace Intelligence</h1>
          <p className="text-sm text-[#7A1C24]/70">วิเคราะห์ความเร็วเฉลี่ย (Block Speed) และสัดส่วนการเผาผลาญเชื้อเพลิงแยกตามเฟสการบิน</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-[#A8D1E7]/35 p-5 rounded-2xl border border-[#7A1C24]/15">
            <div className="text-xs font-bold text-[#7A1C24]/70 uppercase">Mean Block Speed</div>
            <div className="text-3xl font-black mt-1 text-[#7A1C24]">{avgSpeed} kts</div>
            <p className="text-xs mt-1">คำนวณจาก Distance (NM) ÷ Actual Block Time</p>
          </div>
          <div className="bg-[#F7E396]/55 p-5 rounded-2xl border border-[#7A1C24]/15">
            <div className="text-xs font-bold text-[#7A1C24]/70 uppercase">Climb Phase Ratio</div>
            <div className="text-3xl font-black mt-1 text-[#7A1C24]">28%</div>
            <p className="text-xs mt-1">สัดส่วนเชื้อเพลิงช่วงไต่ระดับ (Top of Climb)</p>
          </div>
          <div className="bg-[#FAF6F0] p-5 rounded-2xl border border-[#7A1C24]/15">
            <div className="text-xs font-bold text-[#7A1C24]/70 uppercase">Descent & Holding</div>
            <div className="text-3xl font-black mt-1 text-[#7A1C24]">18%</div>
            <p className="text-xs mt-1">ช่วงลดระดับและบินวนรอลงจอด (Approach/Holding)</p>
          </div>
        </div>

        <div className="bg-[#FAF6F0] p-6 rounded-3xl border border-[#7A1C24]/15">
          <h3 className="font-bold text-[#7A1C24] mb-1">Fuel Burn Breakdown by Flight Phase (kg)</h3>
          <p className="text-xs text-[#7A1C24]/70 mb-4">จำลองการกระจายตัวของน้ำมันจากโปรไฟล์ความสูงและเวลาบิน ADS-B</p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={opsData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#7A1C2420" />
                <XAxis dataKey="flight" stroke="#7A1C24" fontSize={12} />
                <YAxis stroke="#7A1C24" fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="climb_kg" stackId="a" name="Climb (kg)" fill="#7A1C24" />
                <Bar dataKey="cruise_kg" stackId="a" name="Cruise (kg)" fill="#A8D1E7" />
                <Bar dataKey="descent_hold_kg" stackId="a" name="Descent / Holding (kg)" fill="#F7E396" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </main>
    </div>
  );
}
