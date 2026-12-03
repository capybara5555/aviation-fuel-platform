"use client";
import { useEffect, useState, useMemo } from "react";
import Sidebar from "@/components/Sidebar";

export default function ReportsPage() {
  const [flights, setFlights] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/analytics`)
      .then((r) => r.json())
      .then((j) => setFlights(j.data || []))
      .finally(() => setLoading(false));
  }, []);

  const insight = useMemo(() => {
    if (!flights.length) return null;
    const map: Record<string, number> = {};
    flights.forEach((f) => { map[f.tail_number] = (map[f.tail_number] || 0) + Math.max(0, Number(f.fuel_variance_kg)); });
    const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
    const topTail = sorted[0]?.[0] || "-";
    const topExcess = sorted[0]?.[1] || 0;
    const totalExcess = sorted.reduce((s, x) => s + x[1], 0);
    const topPct = totalExcess > 0 ? Math.round((topExcess / totalExcess) * 100) : 0;
    const avgBurn = Math.round(flights.reduce((s, f) => s + Number(f.burn_rate_kg_hr), 0) / flights.length);
    const totalNm = flights.reduce((s, f) => s + Number(f.distance_nm || 400), 0);
    const totalFuel = flights.reduce((s, f) => s + Number(f.actual_fuel_kg || 3000), 0);
    const kgPerNm = totalNm > 0 ? (totalFuel / totalNm).toFixed(2) : "0";
    return { topTail, topExcess, topPct, avgBurn, kgPerNm, anomalyCount: flights.filter((f) => f.anomaly_flag).length };
  }, [flights]);

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3B0D11] p-4 md:p-6 flex flex-col lg:flex-row gap-6">
      <Sidebar flightCount={flights.length} />
      <main className="flex-1 bg-white/85 rounded-3xl p-6 md:p-8 border border-[#7A1C24]/15 shadow-sm">
        <div className="flex flex-wrap justify-between items-center border-b border-[#7A1C24]/10 pb-5 mb-6 gap-4">
          <div>
            <span className="px-3 py-1 bg-[#F7E396] text-[#7A1C24] rounded-full text-xs font-bold">DIAGNOSTIC INTELLIGENCE</span>
            <h1 className="text-2xl font-bold mt-2">Engineering Chart Interpretation</h1>
            <p className="text-sm text-[#7A1C24]/70">แปลความหมายจากกราฟ Pareto และแนวโน้มอัตราสิ้นเปลืองเชื้อเพลิงอัตโนมัติ</p>
          </div>
          <button onClick={() => window.print()} className="px-4 py-2 bg-[#7A1C24] text-[#FAF6F0] rounded-2xl text-sm font-medium print:hidden">Export Report PDF</button>
        </div>

        {loading || !insight ? <p className="text-sm">Analyzing telemetry data...</p> : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-[#FAF6F0] p-5 rounded-2xl border border-[#7A1C24]/15">
                <div className="text-xs font-bold text-[#7A1C24]/70 uppercase">Primary Variance Driver</div>
                <div className="text-2xl font-black mt-1 text-[#7A1C24]">{insight.topTail} ({insight.topPct}%)</div>
                <p className="text-xs mt-1 text-[#3B0D11]/80">สร้างส่วนต่างน้ำมันเกินแผนรวม {insight.topExcess.toLocaleString()} kg</p>
              </div>
              <div className="bg-[#A8D1E7]/35 p-5 rounded-2xl border border-[#7A1C24]/15">
                <div className="text-xs font-bold text-[#7A1C24]/70 uppercase">Specific Range Burn</div>
                <div className="text-2xl font-black mt-1 text-[#7A1C24]">{insight.kgPerNm} kg/NM</div>
                <p className="text-xs mt-1 text-[#3B0D11]/80">อัตราสิ้นเปลืองเฉลี่ยต่อไมล์ทะเลทั้งฝูงบิน</p>
              </div>
              <div className="bg-[#F7E396]/50 p-5 rounded-2xl border border-[#7A1C24]/15">
                <div className="text-xs font-bold text-[#7A1C24]/70 uppercase">Mean Fleet Burn Rate</div>
                <div className="text-2xl font-black mt-1 text-[#7A1C24]">{insight.avgBurn.toLocaleString()} kg/hr</div>
                <p className="text-xs mt-1 text-[#3B0D11]/80">พบเที่ยวบินผิดปกติ (>5%) จำนวน {insight.anomalyCount} เที่ยว</p>
              </div>
            </div>

            <div className="bg-[#FAF6F0] p-6 rounded-3xl border border-[#7A1C24]/15 space-y-4">
              <h2 className="font-bold text-lg text-[#7A1C24]">1. Pareto Chart Analysis (กฎ 80/20 หาสาเหตุหลัก)</h2>
              <p className="text-sm leading-relaxed">
                จากกราฟ Pareto พบว่าเครื่องบินทะเบียน <strong>{insight.topTail}</strong> คิดเป็นสัดส่วนถึง <strong>{insight.topPct}%</strong> ของปริมาณน้ำมันส่วนเกินทั้งหมดในฝูงบิน หากฝ่ายวิศวกรรมเข้าตรวจสอบและแก้ไขเฉพาะเครื่องบินลำนี้ได้สำเร็จ จะสามารถลดต้นทุนน้ำมันส่วนเกินได้ทันที <strong>{insight.topExcess.toLocaleString()} kg</strong>
              </p>
              <h2 className="font-bold text-lg text-[#7A1C24] pt-2">2. Engineering Action Plan (ข้อเสนอแนะเชิงปฏิบัติการ)</h2>
              <ul className="list-disc pl-5 text-sm space-y-2">
                <li><strong>Engine & Airframe Check:</strong> ตรวจสอบค่า EGT Margin และความสะอาดของใบพัด Compressor บนเครื่อง <strong>{insight.topTail}</strong> รวมถึงตรวจสอบซีลยางประตู/แฟริ่งที่อาจเพิ่มแรงต้านอากาศ (Aerodynamic Drag)</li>
                <li><strong>OFP Fuel Bias Adjustment:</strong> ปรับค่า Performance Factor (PF) ในระบบวางแผนการบินสำหรับรุ่นเครื่องบินที่มีค่าเบี่ยงเบนเกิน +5% เพื่อให้การคำนวณ Trip Fuel แม่นยำขึ้น</li>
                <li><strong>ATC & Holding Review:</strong> ตรวจสอบเที่ยวบินที่เกินเกณฑ์ว่าเกิดจากสภาพอากาศ Headwind หรือการบินวนรอลงจอด (Holding) ที่สนามบินปลายทาง</li>
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
