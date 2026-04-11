"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function ManagerLogin() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [managerName, setManagerName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Device-Level Auth
  useEffect(() => {
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.replace('/login');
      }
    };
    checkSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        router.replace('/login');
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  // Auto-submit when PIN reaches 4 digits
  useEffect(() => {
    if (pin.length === 4) {
      verifyPin(pin);
    }
  }, [pin]);

  const verifyPin = async (enteredPin: string) => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: dbError } = await supabase
        .from("users")
        .select("full_name")
        .eq("pin_code", enteredPin)
        .single();

      if (dbError) {
        if (dbError.code === "PGRST116") {
          setError("Error: User not found in database");
        } else {
          setError(dbError.message || dbError.details || "Unknown database error");
        }
        setPin("");
      } else if (!data) {
        setError("Error: User not found in database");
        setPin(""); // Clear dots
      } else {
        setManagerName(data.full_name);
        sessionStorage.setItem('cnj-auth-user', data.full_name);
        setTimeout(() => {
          router.push('/dashboard');
        }, 1200); // give it a moment to show the success message
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred. Please test your connection.");
      setPin("");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (num: string) => {
    if (pin.length < 4 && !managerName && !loading) {
      setPin((prev) => prev + num);
      setError(null); // Clear error on new input
    }
  };

  const handleDelete = () => {
    if (pin.length > 0 && !managerName && !loading) {
      setPin((prev) => prev.slice(0, -1));
    }
  };

  const handleClear = () => {
    if (!managerName && !loading) {
      setPin("");
      setError(null);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 selection:bg-teal-500/30 font-sans">
      <div className="w-full max-w-md mx-auto flex flex-col items-center">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl tracking-tight mb-2 text-white/90 font-light">
            Curry <span className="text-amber-500 font-semibold text-5xl mx-1">&amp;</span> Jerk
          </h1>
          <h2 className="text-xl font-medium tracking-widest text-slate-400 uppercase mt-4">
            Closeout Terminal
          </h2>
        </div>

        {/* Success State */}
        {managerName ? (
          <div className="flex flex-col items-center justify-center w-full bg-emerald-500/5 border border-emerald-500/20 rounded-3xl p-12 transition-all duration-500 ease-out animate-in zoom-in-95 fade-in">
            <div className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center mb-6 shadow-[0_0_40px_rgba(16,185,129,0.3)]">
              <svg className="w-10 h-10 text-slate-950" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h3 className="text-2xl font-medium text-emerald-400 mb-2">Welcome,</h3>
            <p className="text-4xl font-bold text-white text-center pb-4 tracking-tight">{managerName}!</p>
            <p className="text-slate-400 mt-4 text-sm font-medium animate-pulse">Initializing dashboard...</p>
          </div>
        ) : (
          <div className="w-full flex flex-col items-center transition-all duration-300">
            
            {/* PIN Dots Indicator */}
            <div className="flex items-center justify-center space-x-6 mb-10 h-8">
              {[0, 1, 2, 3].map((index) => (
                <div
                  key={index}
                  className={`w-6 h-6 rounded-full border-2 transition-all duration-300 ease-out ${
                    index < pin.length
                      ? "bg-amber-400 border-amber-400 scale-110 shadow-[0_0_15px_rgba(251,191,36,0.4)]"
                      : "bg-transparent border-slate-700"
                  }`}
                />
              ))}
            </div>

            {/* Error Message Space (keeps height consistent) */}
            <div className="h-10 flex items-center justify-center w-full mb-4">
              {error && (
                <p className="text-amber-400 font-medium text-[15px] sm:text-base tracking-wide bg-amber-500/10 px-6 py-2 rounded-full border border-amber-500/20">
                  {error}
                </p>
              )}
            </div>

            {/* PIN Pad Component */}
            <div className="grid grid-cols-3 gap-5 w-full max-w-[340px]">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                <button
                  key={num}
                  onClick={() => handleKeyPress(num.toString())}
                  disabled={loading}
                  className="flex items-center justify-center h-24 w-full text-4xl font-medium rounded-3xl bg-slate-900 border border-slate-800 shadow-sm active:scale-95 active:bg-slate-800 transition-all duration-150 text-slate-200 hover:bg-slate-800/80 hover:border-slate-700 disabled:opacity-50"
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  {num}
                </button>
              ))}
              
              {/* Clear button */}
              <button
                onClick={handleClear}
                disabled={loading}
                className="flex items-center justify-center h-24 w-full text-lg font-medium rounded-3xl bg-slate-900/40 border border-slate-800/50 active:scale-95 active:bg-slate-800 transition-all duration-150 text-slate-400 hover:text-white disabled:opacity-50"
              >
                CLEAR
              </button>
              
              {/* Zero button */}
              <button
                onClick={() => handleKeyPress("0")}
                disabled={loading}
                className="flex items-center justify-center h-24 w-full text-4xl font-medium rounded-3xl bg-slate-900 border border-slate-800 shadow-sm active:scale-95 active:bg-slate-800 transition-all duration-150 text-slate-200 hover:bg-slate-800/80 hover:border-slate-700 disabled:opacity-50"
              >
                0
              </button>
              
              {/* Delete / Backspace button */}
              <button
                onClick={handleDelete}
                disabled={loading}
                className="flex items-center justify-center h-24 w-full rounded-3xl bg-slate-900/40 border border-slate-800/50 active:scale-95 active:bg-slate-800 transition-all duration-150 text-slate-400 hover:text-white disabled:opacity-50"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Z"/>
                  <path d="m18 9-6 6"/>
                  <path d="m12 9 6 6"/>
                </svg>
              </button>
            </div>
            
          </div>
        )}
      </div>
    </main>
  );
}
