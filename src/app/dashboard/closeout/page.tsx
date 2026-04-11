"use client";

import React, { useState, useEffect } from 'react';
import { Calendar, Wallet, DollarSign, Smartphone, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

const getLocalDateTimeString = (dateObj?: Date) => {
  const d = dateObj ? new Date(dateObj) : new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function CloseoutPage() {
  const [notification, setNotification] = useState<string | null>(null);

  const showNotification = (message: string) => {
    setNotification(message);
    setTimeout(() => setNotification(null), 3000);
  };

  const [closeoutType, setCloseoutType] = useState('payout'); // 'payout' or 'pay_in'
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [cashInput, setCashInput] = useState('');
  const [applePayInput, setApplePayInput] = useState('');
  const [cashAppInput, setCashAppInput] = useState('');
  const [selectedDrawer, setSelectedDrawer] = useState('Drawer 1'); 
  const [txDate, setTxDate] = useState(() => getLocalDateTimeString());
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Data
  const [staff, setStaff] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({ business_day_offset: 4 });
  const [transactions, setTransactions] = useState<any[]>([]);
  const [managerId, setManagerId] = useState<string | null>(null);
  const [managerName, setManagerName] = useState('Unknown Manager');

  const fetchData = async () => {
    const [
      { data: staffData },
      { data: bankData },
      { data: setRes },
      { data: txRes }
    ] = await Promise.all([
      supabase.from('staff').select('*').eq('is_active', true).order('full_name'),
      supabase.from('banks').select('*'),
      supabase.from('settings').select('*').eq('id', 1).single(),
      supabase.from('transactions').select('*')
    ]);

    if (staffData) setStaff(staffData);
    if (bankData) setBanks(bankData);
    if (setRes) setSettings(setRes);
    if (txRes) setTransactions(txRes);
  };

  useEffect(() => {
    fetchData();

    const fetchManagerId = async () => {
      const authUser = sessionStorage.getItem('cnj-auth-user');
      if (authUser) {
        setManagerName(authUser);
        if (authUser === 'Master Admin') {
          const { data } = await supabase.from('users').select('id').eq('role', 'admin').limit(1).single();
          if (data) setManagerId(data.id);
        } else {
          const { data } = await supabase.from('users').select('id').eq('full_name', authUser).limit(1).single();
          if (data) setManagerId(data.id);
        }
      }
    };
    fetchManagerId();
  }, []);

  const handleInput = (val: string, setter: (v: string) => void) => { 
    setter(val.replace(/[^0-9.]/g, '')); 
  };

  const numCash = parseFloat(cashInput || "0");
  const numApplePay = parseFloat(applePayInput || "0");
  const numCashApp = parseFloat(cashAppInput || "0");
  const numTotal = numCash + numApplePay + numCashApp;

  // Determine current Business Date to filter transactions today securely
  const txDtCheck = new Date(txDate);
  const offset = settings?.business_day_offset ?? 4;
  if (txDtCheck.getHours() < offset) txDtCheck.setDate(txDtCheck.getDate() - 1);
  const pad = (n: number) => n.toString().padStart(2, '0');
  const targetBusinessDate = `${txDtCheck.getFullYear()}-${pad(txDtCheck.getMonth() + 1)}-${pad(txDtCheck.getDate())}`;

  // Filter Transactions for this Business Date to aggregate MATH!
  const todaysTx = transactions.filter(tx => tx.business_date === targetBusinessDate);

  const getBankId = (searchName: string) => banks.find((b: any) => b.name === searchName)?.id;

  const getDrawerMetrics = (bankId: string) => {
    if (!bankId) return { paid: 0, drop: 0, exp: 0, in: 0 };
    let paid = 0, drop = 0, exp = 0, payin = 0;
    todaysTx.forEach(tx => {
      if (tx.bank_id === bankId) {
        const a = Number(tx.actual_amount);
        if (tx.type === 'payout' || !tx.type) paid += a; // Closeouts
        if (tx.type === 'foh_drop') drop += a;
        if (tx.type === 'expense') exp += a;
        if (tx.type === 'pay_in') payin += a;
      }
    });
    return { paid, drop, exp, in: payin };
  };

  const d1Id = getBankId('Drawer 1');
  const d2Id = getBankId('Drawer 2');
  const safeId = getBankId('Safe');

  const d1Metrics = getDrawerMetrics(d1Id!);
  const d2Metrics = getDrawerMetrics(d2Id!);
  const safeMetrics = getDrawerMetrics(safeId!);

  // Mathematical Live Balances
  const liveDrawer1 = Number(settings?.drawer1_starting || 0) - d1Metrics.paid - d1Metrics.drop - d1Metrics.exp + d1Metrics.in;
  const liveDrawer2 = Number(settings?.drawer2_starting || 0) - d2Metrics.paid - d2Metrics.drop - d2Metrics.exp + d2Metrics.in;
  const liveSafe = Number(settings?.safe_starting || 0) - safeMetrics.paid - safeMetrics.drop - safeMetrics.exp + safeMetrics.in;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee) { showNotification("Please select an employee first!"); return; }
    if (numTotal <= 0) return showNotification("Please enter at least one payout/pay-in amount.");
    if (!managerId) return showNotification("Error: Manager ID not found. Ensure you are safely logged in.");

    // Retrieve active bank and check proper balance!
    let activeBankId = null;
    let liveTargetBalance = 0;
    
    if (selectedDrawer === 'Drawer 1') { activeBankId = d1Id; liveTargetBalance = liveDrawer1; }
    if (selectedDrawer === 'Drawer 2') { activeBankId = d2Id; liveTargetBalance = liveDrawer2; }
    if (selectedDrawer === 'Safe') { activeBankId = safeId; liveTargetBalance = liveSafe; }
    
    // Check balances strictly for payout
    if (numCash > 0 && closeoutType === 'payout' && activeBankId) {
       if (numCash > liveTargetBalance) {
         return showNotification(`Not enough funds in ${selectedDrawer}. Live Balance is $${liveTargetBalance.toFixed(2)}`);
       }
    }

    setIsSubmitting(true);

    const txRecords = [];

    if (numCash > 0) {
      if (!activeBankId) {
        setIsSubmitting(false);
        return showNotification(`Error: Bank for ${selectedDrawer} not found. Check Settings.`);
      }
      txRecords.push({
        business_date: targetBusinessDate,
        manager_id: managerId,
        staff_id: selectedEmployee,
        server_id: selectedEmployee,
        bank_id: activeBankId,
        type: closeoutType,
        actual_amount: numCash,
        payment_method: 'cash',
        created_at: new Date(txDate).toISOString()
      });
    }

    if (numApplePay > 0) {
      const appleBank = getBankId('Apple Pay');
      if (!appleBank) {
         setIsSubmitting(false);
         return showNotification("Error: Apple Pay account not found in the banks table.");
      }
      txRecords.push({
        business_date: targetBusinessDate,
        manager_id: managerId,
        staff_id: selectedEmployee,
        server_id: selectedEmployee,
        bank_id: appleBank,
        type: closeoutType,
        actual_amount: numApplePay,
        payment_method: 'apple_pay',
        created_at: new Date(txDate).toISOString()
      });
    }

    if (numCashApp > 0) {
      const cashappBank = getBankId('CashApp');
      if (!cashappBank) {
         setIsSubmitting(false);
         return showNotification("Error: CashApp account not found in the banks table.");
      }
      txRecords.push({
        business_date: targetBusinessDate,
        manager_id: managerId,
        staff_id: selectedEmployee,
        server_id: selectedEmployee,
        bank_id: cashappBank,
        type: closeoutType,
        actual_amount: numCashApp,
        payment_method: 'cashapp',
        created_at: new Date(txDate).toISOString()
      });
    }

    const { error } = await supabase.from('transactions').insert(txRecords);

    if (error) {
       console.error("Error submitting transactions:", error);
       showNotification(error.message || JSON.stringify(error));
    } else {
       showNotification(`Successfully completed ${closeoutType === 'pay_in' ? 'Pay-In' : 'Payout'}. Records saved!`);
       setCashInput('');
       setApplePayInput('');
       setCashAppInput('');
       setSelectedEmployee('');
       await fetchData();
    }
    
    setIsSubmitting(false);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300 p-4 md:p-8">
      
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-800 text-white px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3 animate-in slide-in-from-bottom-5 fade-in duration-300">
           <span className="font-medium">{notification}</span>
        </div>
      )}

      <div className="max-w-2xl mx-auto space-y-6">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-slate-800">
            Employee Closeout
          </h2>
          <p className="text-slate-500 mt-2">Logged in as: <span className="font-semibold text-slate-700">{managerName}</span></p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white p-6 md:p-8 rounded-xl shadow-sm border border-slate-100">
          <div className="space-y-8">

            {/* Toggle: Payout vs Pay-In */}
            <div className="flex p-1 bg-slate-100 rounded-lg">
              <button 
                type="button"
                onClick={() => setCloseoutType('payout')}
                className={`flex-1 py-3 text-sm font-bold rounded-md transition-all ${closeoutType === 'payout' ? 'bg-orange-500 text-white shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
              >
                House Owes Employee (Payout)
              </button>
              <button 
                type="button"
                onClick={() => setCloseoutType('pay_in')}
                className={`flex-1 py-3 text-sm font-bold rounded-md transition-all ${closeoutType === 'pay_in' ? 'bg-emerald-500 text-white shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Employee Owes House (Pay-In)
              </button>
            </div>

            {/* Transaction Date & Time */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-2">
                <Calendar size={14}/> Transaction Date & Time
              </label>
              <input 
                type="datetime-local" 
                value={txDate} 
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-blue-500 bg-white font-medium"
                required
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Select Employee</label>
              <select 
                value={selectedEmployee} 
                onChange={(e) => setSelectedEmployee(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 bg-white"
                required
              >
                <option value="" disabled>Select Server / Bartender</option>
                {staff.map(emp => (
                  <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.role})</option>
                ))}
              </select>
              {staff.length === 0 && (
                <p className="text-sm text-red-500 mt-2">No active employees found. Please verify standard staffing.</p>
              )}
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-5">
              <h4 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-2">
                {closeoutType === 'payout' ? 'Payout Amounts' : 'Amounts Collected'}
              </h4>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                  <Wallet size={16} className={closeoutType === 'pay_in' ? 'text-emerald-600' : 'text-green-600'}/> Cash
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <DollarSign className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    type="text"
                    value={cashInput}
                    onChange={(e) => handleInput(e.target.value, setCashInput)}
                    className="w-full border border-slate-300 rounded-lg py-2 pl-9 outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {numCash > 0 && (
                <div className={`ml-0 md:ml-6 pl-0 md:pl-4 border-l-2 space-y-3 pt-2 ${closeoutType === 'pay_in' ? 'border-emerald-200' : 'border-orange-200'}`}>
                  <label className="block text-xs font-medium text-slate-500 uppercase">
                    {closeoutType === 'payout' ? 'Take Cash From:' : 'Put Cash Into:'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedDrawer('Drawer 1')}
                      className={`p-3 rounded-xl border text-center transition-all shadow-sm ${
                        selectedDrawer === 'Drawer 1' 
                          ? (closeoutType === 'pay_in' ? 'border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-200' : 'border-orange-500 bg-orange-50 text-orange-700 ring-2 ring-orange-200')
                          : 'border-slate-200 hover:border-slate-300 text-slate-600 bg-white'
                      }`}
                    >
                      <div className="font-semibold text-sm">Drawer 1</div>
                      <div className="text-xs mt-1 font-medium">Bal: ${liveDrawer1.toFixed(2)}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedDrawer('Drawer 2')}
                      className={`p-3 rounded-xl border text-center transition-all shadow-sm ${
                        selectedDrawer === 'Drawer 2' 
                          ? (closeoutType === 'pay_in' ? 'border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-200' : 'border-orange-500 bg-orange-50 text-orange-700 ring-2 ring-orange-200')
                          : 'border-slate-200 hover:border-slate-300 text-slate-600 bg-white'
                      }`}
                    >
                      <div className="font-semibold text-sm">Drawer 2</div>
                      <div className="text-xs mt-1 font-medium">Bal: ${liveDrawer2.toFixed(2)}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedDrawer('Safe')}
                      className={`p-3 rounded-xl border text-center transition-all shadow-sm ${
                        selectedDrawer === 'Safe' 
                          ? (closeoutType === 'pay_in' ? 'border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-200' : 'border-green-500 bg-green-50 text-green-700 ring-2 ring-green-200')
                          : 'border-slate-200 hover:border-slate-300 text-slate-600 bg-white'
                      }`}
                    >
                      <div className="font-semibold text-sm">Safe</div>
                      <div className="text-xs mt-1 font-medium">Bal: ${liveSafe.toFixed(2)}</div>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center border-t border-slate-200 pt-5">
                <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                  <Smartphone size={16} className="text-slate-800"/> Apple Pay
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <DollarSign className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    type="text"
                    value={applePayInput}
                    onChange={(e) => handleInput(e.target.value, setApplePayInput)}
                    className="w-full border border-slate-300 rounded-lg py-2 pl-9 outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                  <Smartphone size={16} className="text-green-600"/> CashApp
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <DollarSign className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    type="text"
                    value={cashAppInput}
                    onChange={(e) => handleInput(e.target.value, setCashAppInput)}
                    className="w-full border border-slate-300 rounded-lg py-2 pl-9 outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="0.00"
                  />
                </div>
              </div>
            </div>

            <div className={`flex justify-between items-center text-white rounded-xl p-4 ${closeoutType === 'pay_in' ? 'bg-emerald-700' : 'bg-slate-800'}`}>
              <span className="font-medium text-white/80">
                {closeoutType === 'payout' ? 'Total Checkout' : 'Total Collected'}
              </span>
              <span className="text-2xl font-bold">${numTotal.toFixed(2)}</span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full text-white font-bold py-4 px-4 rounded-xl transition-colors shadow-none flex justify-center items-center gap-2 mt-4 ${isSubmitting ? 'bg-slate-400 cursor-not-allowed' : closeoutType === 'pay_in' ? 'bg-emerald-500 hover:bg-emerald-600 shadow-md' : 'bg-orange-500 hover:bg-orange-600 shadow-md'}`}
            >
              <CheckCircle2 size={20} />
              {isSubmitting ? 'Processing...' : closeoutType === 'pay_in' ? 'Confirm Pay-In' : 'Confirm Payout'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
