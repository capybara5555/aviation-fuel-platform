"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Sidebar({ flightCount = 0 }: { flightCount?: number }) {
  const pathname = usePathname();
  const router = useRouter();
  const nav = [
    { name: "Overview", href: "/dashboard", badge: flightCount },
    { name: "Engineering Report", href: "/dashboard/reports", badge: "AI" },
    { name: "FR24 Ops Analytics", href: "/dashboard/ops-intelligence", badge: "NEW" },
  ];

  return (
    <aside className="w-full lg:w-64 bg-[#7A1C24] text-[#FAF6F0] p-6 flex flex-col justify-between rounded-3xl shrink-0 print:hidden">
      <div>
        <div className="flex items-center gap-3 mb-8 px-2">
          <div className="w-9 h-9 rounded-xl bg-[#F7E396] text-[#7A1C24] flex items-center justify-center font-black text-lg">✈</div>
          <div><div className="font-bold text-lg leading-none">AeroPulse</div><div className="text-[11px] text-[#A8D1E7] mt-1">Flight Ops Telemetry</div></div>
        </div>
        <nav className="space-y-2">
          {nav.map((item) => {
            const active = pathname === item.href;
            return (
              <Link key={item.href} href={item.href} className={`flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-medium transition ${active ? "bg-[#FAF6F0] text-[#7A1C24] font-semibold shadow-sm" : "text-[#FAF6F0]/80 hover:bg-white/10"}`}>
                <span>{item.name}</span>
                <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${active ? "bg-[#F7E396] text-[#7A1C24]" : "bg-[#A8D1E7] text-[#7A1C24]"}`}>{item.badge}</span>
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="mt-8 space-y-4">
        <div className="bg-[#F7E396] text-[#7A1C24] p-4 rounded-2xl">
          <div className="text-xs font-bold uppercase tracking-wider">ADS-B Ready</div>
          <p className="text-xs mt-1 opacity-90">วิเคราะห์เชื้อเพลิงและ Delay จาก Flightradar24</p>
        </div>
        <button onClick={async () => { await supabase.auth.signOut(); router.push("/login"); }} className="w-full py-2.5 bg-white/10 hover:bg-white/20 rounded-2xl text-xs font-semibold">Sign Out</button>
      </div>
    </aside>
  );
}
