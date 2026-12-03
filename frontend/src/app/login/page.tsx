"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const loginWithAccount = async (userEmail: string, userPass: string) => {
    setLoading(true);
    setError("");
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: userEmail, password: userPass });
    if (authError) { setError(authError.message); setLoading(false); }
    else if (data.session) { router.push("/dashboard"); }
  };

  return (
    <div className="min-h-screen bg-[#F1F3F5] flex items-center justify-center p-4 text-zinc-900 font-sans">
      <div className="w-full max-w-md bg-white border border-zinc-300 rounded shadow-sm overflow-hidden">
        <div className="bg-[#0F2942] px-6 py-4 text-white border-b border-zinc-300">
          <div className="text-[11px] font-mono uppercase tracking-widest text-sky-300">FLIGHT OPERATIONS ENGINEERING</div>
          <h1 className="text-lg font-semibold tracking-tight mt-0.5">Fuel Efficiency & Telemetry System</h1>
        </div>
        <div className="p-6">
          {error && <div className="mb-4 p-2.5 bg-red-50 border-l-4 border-red-600 text-red-800 text-xs font-mono">{error}</div>}
          <form onSubmit={(e) => { e.preventDefault(); loginWithAccount(email, password); }} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">Dispatcher / Engineer ID</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-sm focus:outline-none focus:border-[#0F2942] font-mono text-sm" placeholder="ops@airline.com" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">Access Key</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-sm focus:outline-none focus:border-[#0F2942]" placeholder="••••••••" />
            </div>
            <button type="submit" disabled={loading} className="w-full py-2.5 bg-[#0F2942] hover:bg-[#193E63] text-white rounded-sm font-medium text-sm transition">
              {loading ? "VERIFYING CREDENTIALS..." : "SIGN IN TO WORKSPACE"}
            </button>
          </form>
          <div className="mt-6 pt-5 border-t border-zinc-200">
            <div className="text-[11px] text-zinc-500 uppercase tracking-wider mb-2 text-center">Evaluator / Recruiter Quick Access</div>
            <button type="button" disabled={loading} onClick={() => loginWithAccount("demo@airline-ops.com", "DemoFlight2026!")} className="w-full py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-300 rounded-sm text-xs font-mono font-semibold transition">
              {loading ? "LOADING SESSION..." : "LAUNCH DEMO ENVIRONMENT →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
