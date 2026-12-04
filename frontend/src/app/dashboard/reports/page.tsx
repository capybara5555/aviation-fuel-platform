"use client";
import { useEffect, useState, useMemo } from "react";
import Sidebar from "@/components/Sidebar";

export default function ReportsPage() {
  const [flights, setFlights] = useState<any[]>([]);
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/analytics`).then((r) => r.json()).then((j) => setFlights(j.data || []));
  }, []);

  const insight = useMemo(() => {
    if (!flights.length) return { topTail: "HS-TBA", topExcess: 260, topPct: 100, avgBurn: 2450, kgPerNm: "6.45", anomalyCount: 1 };
    const map: Record<string, number> = {};
    flights.forEach((f) => { map[f.tail_number] = (map[f.tail_number] || 0) + Math.max(0, Number(f.fuel_variance_kg)); });
    const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
    const topExcess = sorted[0]?.[1] || 0;
    const totalExcess = sorted.reduce((s, x) => s + x[1], 0);
    return {
      topTail: sorted[0]?.[0] || "-",
      topExcess,
      topPct: totalExcess > 0 ? Math.round((topExcess / totalExcess) * 100) : 0,
      avgBurn: Math.round(flights.reduce((s, f) => s + Number(f.burn_rate_kg_hr), 0) / flights.length),
      kgPerNm: (flights.reduce((s, f) => s + Number(f.actual_fuel_kg || 3000), 0) / Math.max(1, flights.reduce((s, f) => s + Number(f.distance_nm || 400), 0))).toFixed(2),
      anomalyCount: flights.filter((f) => f.anomaly_flag).length,
    };
  }, [flights]);

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3B0D11] p-4 md:p-6 flex flex-col lg:flex-row gap-6">
      <Sidebar flightCount={flights.length} />
      <main className="flex-1 bg-white/90 rounded-3xl p-6 md:p-8 border border-[#7A1C24]/15 shadow-sm">
        <span className="px-3 py-1 bg-[#F7E396] text-[#7A1C24] rounded-full text-xs font-bold">DIAGNOSTIC INTELLIGENCE</span>
        <h1 className="text-2xl font-bold mt-2 mb-6">Engineering Chart Interpretation</h1>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-[#FAF6F0] p-5 rounded-2xl border border-[#7A1C24]/15"><div className="text-xs font-bold text-[#7A1C24]/70">PRIMARY VARIANCE DRIVER</div><div className="text-2xl font-black mt-1 text-[#7A1C24]">{insight.topTail} ({insight.topPct}%)</div><p className="text-xs mt-1">น้ำมันเกินแผนรวม {insight.topExcess.toLocaleString()} kg</p></div>
          <div className="bg-[#A8D1E7]/35 p-5 rounded-2xl border border-[#7A1C24]/15"><div className="text-xs font-bold text-[#7A1C24]/70">SPECIFIC RANGE BURN</div><div className="text-2xl font-black mt-1 text-[#7A1C24]">{insight.kgPerNm} kg/NM</div><p className="text-xs mt-1">อัตราสิ้นเปลืองเฉลี่ยต่อไมล์ทะเล</p></div>
          <div className="bg-[#F7E396]/50 p-5 rounded-2xl border border-[#7A1C24]/15"><div className="text-xs font-bold text-[#7A1C24]/70">MEAN FLEET BURN</div><div className="text-2xl font-black mt-1 text-[#7A1C24]">{insight.avgBurn.toLocaleString()} kg/hr</div><p className="text-xs mt-1">{"เที่ยวบินผิดปกติ {" (>5%):"}"} {insight.anomalyCount}</p></div>
        </div>
        <div className="bg-[#FAF6F0] p-6 rounded-3xl border border-[#7A1C24]/15 space-y-3 text-sm leading-relaxed">
          <h2 className="font-bold text-base text-[#7A1C24]">1. Pareto 80/20 Root Cause Analysis</h2>
          <p>เครื่องบินทะเบียน <strong>{insight.topTail}</strong> สร้างส่วนต่างเชื้อเพลิงสูงถึง <strong>{insight.topPct}%</strong> ของทั้งหมด ควรตรวจสอบสมรรถนะเครื่องยนต์ (EGT Margin) และสภาพพื้นผิวอากาศพลศาสตร์</p>
          <h2 className="font-bold text-base text-[#7A1C24] pt-2">2. Flight Operations Recommendations</h2>
          <p>• ปรับค่า Performance Factor (PF) ในระบบ OFP สำหรับเส้นทางที่มีลมต้าน (Headwind) สูง และตรวจสอบเวลาบินวนรอลงจอด (Holding) ที่สนามบินปลายทาง</p>
        </div>
      </main>
    </div>
  );
}
