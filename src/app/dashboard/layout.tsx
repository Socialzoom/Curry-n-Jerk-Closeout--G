"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChefHat, Menu, X, Cloud, CloudOff, LayoutDashboard, CreditCard, Settings, LogOut, Wine, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [authUser, setAuthUser] = useState<string | null>(null);
  const pathname = usePathname();
  const router = useRouter();

  // Temporary UI flag until we sync this fully to Supabase
  const isSyncActive = true; 

  useEffect(() => {
    const checkAuth = async () => {
      // 1. Device Authorization Check
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.replace('/login');
        return;
      }

      // 2. Terminal PIN Check
      const user = sessionStorage.getItem('cnj-auth-user');
      if (!user) {
        router.push('/');
      } else {
        setAuthUser(user);
      }
    };
    
    checkAuth();
  }, [router]);

  const handleLogout = () => {
    sessionStorage.removeItem('cnj-auth-user');
    router.push('/');
  };

  const handleLockDevice = async () => {
    await supabase.auth.signOut();
    sessionStorage.removeItem('cnj-auth-user');
    router.replace('/login');
  };

  // Avoid flashing unauthenticated state
  if (!authUser) return null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row font-sans text-slate-900">
      
      {/* Mobile Header */}
      <div className="md:hidden bg-slate-900 text-white p-4 flex justify-between items-center relative z-50">
        <div className="flex items-center gap-2 font-bold text-xl tracking-tight text-orange-400">
          <ChefHat size={28} className="text-white"/> Curry n Jerk
        </div>
        <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}>
          {isMobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
        </button>
      </div>

      {/* Sidebar Navigation */}
      <nav className={`${isMobileMenuOpen ? 'flex' : 'hidden'} md:flex absolute md:relative w-full md:w-64 bg-slate-900 text-slate-300 h-[calc(100vh-68px)] top-[68px] md:top-0 md:min-h-screen flex-shrink-0 transition-all z-40 flex-col`}>
        <div className="p-6 hidden md:flex items-center gap-3 mb-2">
          <ChefHat size={32} className="text-white"/>
          <div>
            <h1 className="font-bold text-xl tracking-tight text-white leading-tight">Curry n Jerk</h1>
            <span className="text-orange-400 text-xs font-semibold uppercase tracking-wider">Closeout App</span>
          </div>
        </div>
        
        {/* Database Status Indicator */}
        <div className="px-6 pb-6 pt-2">
          {isSyncActive ? (
            <div className="flex items-center gap-2 text-xs font-medium text-green-400 bg-green-400/10 p-2 rounded-lg border border-green-400/20">
              <Cloud size={14} /> Supabase Sync Active
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-medium text-amber-400 bg-amber-400/10 p-2 rounded-lg border border-amber-400/20">
              <CloudOff size={14} /> Offline Mode
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 px-4 py-4 md:py-0 flex-1">
          <Link 
            href="/dashboard"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-left ${pathname === '/dashboard' ? 'bg-orange-500 text-white font-medium' : 'hover:bg-slate-800 hover:text-white'}`}
          >
            <LayoutDashboard size={20} /> Dashboard
          </Link>
          <Link 
            href="/dashboard/closeout"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-left ${pathname === '/dashboard/closeout' ? 'bg-orange-500 text-white font-medium' : 'hover:bg-slate-800 hover:text-white'}`}
          >
            <CreditCard size={20} /> New Closeout
          </Link>
          <Link 
            href="/dashboard/bottles"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-left ${pathname === '/dashboard/bottles' ? 'bg-orange-500 text-white font-medium' : 'hover:bg-slate-800 hover:text-white'}`}
          >
            <Wine size={20} /> Bottle Service
          </Link>
          <Link 
            href="/dashboard/manage"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-left ${pathname === '/dashboard/manage' ? 'bg-orange-500 text-white font-medium' : 'hover:bg-slate-800 hover:text-white'}`}
          >
            <Settings size={20} /> Settings & Staff
          </Link>
        </div>

        {/* Logout Button */}
        <div className="p-4 mt-auto">
          <div className="text-center mb-3 text-xs text-slate-500">Logged in as {authUser}</div>
          <button 
            onClick={handleLogout}
            className="w-full flex justify-center items-center gap-2 px-4 py-3 rounded-lg border border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors mb-2"
          >
            <LogOut size={16} /> Close Terminal
          </button>
          <button 
            onClick={handleLockDevice}
            className="w-full flex justify-center items-center gap-2 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-colors"
          >
            <Lock size={16} /> Lock Device
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 p-4 md:p-8 overflow-y-auto relative bg-slate-50">
        {children}
      </main>
    </div>
  );
}
