"use client";

import React, { useState, useEffect, useRef } from 'react';
import { 
  Calendar, Download, Send, ArrowUpFromLine, ArrowDownToLine, 
  Landmark, Camera, MessageSquare, Pencil, Trash2, X, ImageIcon, DollarSign, CheckCircle2, Plus, Calculator, Paperclip 
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

// Helper for compressing image exactly as prototype requested
const compressImage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
        } else {
          if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
};

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  // Data
  const [settings, setSettings] = useState<any>({ business_day_offset: 4 });
  const [transactions, setTransactions] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  
  const [authUser, setAuthUser] = useState('Unknown');
  const [managerId, setManagerId] = useState<string | null>(null);

  // Filters & State
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  // Form States - Drop
  const [depositAmount, setDepositAmount] = useState('');
  const [depositSource, setDepositSource] = useState('Safe');

  // Form States - Expense
  const [expAmount, setExpAmount] = useState('');
  const [expSource, setExpSource] = useState('Safe');
  const [expCategory, setExpCategory] = useState('Groceries');
  const [expNote, setExpNote] = useState('');
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [viewReceipt, setViewReceipt] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form States - Notes
  const [newNote, setNewNote] = useState('');

  // Form States - Audit
  const [auditBank, setAuditBank] = useState('Drawer 1');
  const [auditActualCount, setAuditActualCount] = useState('');

  // Form States - Calculator Modal
  const [isCalcModalOpen, setIsCalcModalOpen] = useState(false);
  const [calcTarget, setCalcTarget] = useState<'audit' | 'drop' | null>(null);
  const [calcBills, setCalcBills] = useState({ hundreds: '', fifties: '', twenties: '', tens: '', fives: '', ones: '', coins: '' });

  const calcTotal = 
    (parseInt(calcBills.hundreds || '0') * 100) +
    (parseInt(calcBills.fifties || '0') * 50) +
    (parseInt(calcBills.twenties || '0') * 20) +
    (parseInt(calcBills.tens || '0') * 10) +
    (parseInt(calcBills.fives || '0') * 5) +
    (parseInt(calcBills.ones || '0') * 1) +
    (parseFloat(calcBills.coins || '0'));
    
  const applyCalcTotal = () => {
    if (calcTarget === 'audit') setAuditActualCount(calcTotal.toFixed(2));
    if (calcTarget === 'drop') setDepositAmount(calcTotal.toFixed(2));
    setIsCalcModalOpen(false);
    setCalcBills({ hundreds: '', fifties: '', twenties: '', tens: '', fives: '', ones: '', coins: '' });
  };

  const fetchData = async () => {
    try {
      const [
        { data: setRes },
        { data: txRes },
        { data: staffRes },
        { data: bankRes },
        { data: userRes }
      ] = await Promise.all([
        supabase.from('settings').select('*').eq('id', 1).single(),
        supabase.from('transactions').select('*').order('created_at', { ascending: false }),
        supabase.from('staff').select('*'),
        supabase.from('banks').select('*'),
        supabase.from('users').select('*')
      ]);

      const { data: notesData, error: notesError } = await supabase.from('notes').select('*').order('timestamp', { ascending: false }).limit(20);

      if (setRes) setSettings(setRes);
      if (txRes) setTransactions(txRes);
      if (staffRes) setStaff(staffRes);
      if (bankRes) setBanks(bankRes);
      if (userRes) setUsers(userRes);
      if (!notesError && notesData) setNotes(notesData);

      const au = sessionStorage.getItem('cnj-auth-user') || 'Admin';
      setAuthUser(au);
      
      if (userRes) {
        const u = userRes.find(x => x.full_name === au || (au === 'Master Admin' && x.role === 'admin'));
        if (u) setManagerId(u.id);
      }
    } catch (err: any) {
      console.error("Dashboard data load error:", err);
      showNotification("Error loading dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (!startDate && !endDate && settings.business_day_offset !== undefined) {
      const d = new Date();
      if (d.getHours() < settings.business_day_offset) d.setDate(d.getDate() - 1);
      const pad = (n: number) => n.toString().padStart(2, '0');
      const defaultDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      setStartDate(defaultDate);
      setEndDate(defaultDate);
    }
  }, [settings]);

  // Math logic corresponding to business_date matching date range
  const filteredTransactions = transactions.filter(tx => tx.business_date >= startDate && tx.business_date <= endDate);
  const filteredNotes = notes.filter(n => {
    const t = n.timestamp || n.created_at;
    if (!t) return false;
    const d = new Date(t);
    const offset = settings?.business_day_offset ?? 4;
    if (d.getHours() < offset) d.setDate(d.getDate() - 1);
    const pad = (num: number) => num.toString().padStart(2, '0');
    const bizDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    return bizDate >= startDate && bizDate <= endDate;
  });

  let totalPayout = 0;
  let totalCash = 0;
  let totalDigital = 0;
  let totalApplePay = 0;
  let totalCashApp = 0;
  let totalPayIns = 0;
  let totalDeposits = 0;
  let totalExpenses = 0;

  filteredTransactions.forEach(tx => {
    const amt = Number(tx.actual_amount);
    
    if (tx.type === 'payout' || !tx.type) {
      totalPayout += amt;
      if (tx.payment_method === 'cash') totalCash += amt;
      if (tx.payment_method === 'apple_pay') { totalDigital += amt; totalApplePay += amt; }
      if (tx.payment_method === 'cashapp') { totalDigital += amt; totalCashApp += amt; }
    } else if (tx.type === 'pay_in') {
      totalPayIns += amt;
    } else if (tx.type === 'foh_drop') {
      totalDeposits += amt;
    } else if (tx.type === 'expense') {
      totalExpenses += amt;
    }
  });

  const getLiveBalance = (nameQuery: string) => {
    if (nameQuery.toLowerCase().includes('1')) return liveDrawer1;
    if (nameQuery.toLowerCase().includes('2')) return liveDrawer2;
    return liveSafe;
  };

  const getDrawerMetrics = (bankId: string) => {
    if (!bankId) return { paid: 0, drop: 0, exp: 0, in: 0 };
    let paid = 0, drop = 0, exp = 0, payin = 0;
    filteredTransactions.forEach(tx => {
      if (tx.bank_id === bankId) {
        const a = Number(tx.actual_amount);
        if (tx.type === 'payout') paid += a;
        if (tx.type === 'foh_drop') drop += a;
        if (tx.type === 'expense') exp += a;
        if (tx.type === 'pay_in') payin += a;
      }
    });
    return { paid, drop, exp, in: payin };
  };

  const getBankId = (searchName: string) => banks.find((b: any) => b.name === searchName)?.id;

  const d1Id = getBankId('Drawer 1');
  const d2Id = getBankId('Drawer 2');
  const safeId = getBankId('Safe');

  const d1Metrics = getDrawerMetrics(d1Id!);
  const d2Metrics = getDrawerMetrics(d2Id!);
  const safeMetrics = getDrawerMetrics(safeId!);

  const liveDrawer1 = Number(settings?.drawer1_starting || 0) - d1Metrics.paid - d1Metrics.drop - d1Metrics.exp + d1Metrics.in;
  const liveDrawer2 = Number(settings?.drawer2_starting || 0) - d2Metrics.paid - d2Metrics.drop - d2Metrics.exp + d2Metrics.in;
  const liveSafe = Number(settings?.safe_starting || 0) - safeMetrics.paid - safeMetrics.drop - safeMetrics.exp + safeMetrics.in;

  // Action Submits
  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerId) return showNotification("Manager auth failed.");
    const amt = parseFloat(depositAmount || "0");
    if (amt <= 0) return showNotification("Enter a valid drop amount.");

    const sourceId = getBankId(depositSource);
    const bal = getLiveBalance(depositSource);
    if (amt > bal) return showNotification(`Not enough funds. Balance is $${bal.toFixed(2)}`);

    const { error } = await supabase.from('transactions').insert([{
      business_date: endDate,
      manager_id: managerId,
      bank_id: sourceId,
      type: 'foh_drop',
      actual_amount: amt,
      payment_method: 'cash'
    }]);

    if (error) { showNotification(error.message); return; }
    showNotification("FOH drop recorded successfully!");
    setDepositAmount('');
    fetchData();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const fileName = `${Date.now()}-${file.name}`;
      const { error } = await supabase.storage.from('receipts').upload(fileName, file);
      if (error) throw error;
      const { data } = supabase.storage.from('receipts').getPublicUrl(fileName);
      setReceiptUrl(data.publicUrl);
    } catch (err: any) {
      console.error(err);
      showNotification("Error uploading receipt.");
    }
    setIsUploading(false);
  };

  const handleExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerId) return showNotification("Manager auth failed.");
    const amt = parseFloat(expAmount || "0");
    if (amt <= 0) return showNotification("Enter a valid expense amount.");

    const sourceId = getBankId(expSource);
    const bal = getLiveBalance(expSource);
    
    if (amt > bal) return showNotification(`Not enough funds. Balance is $${bal.toFixed(2)}`);

    const notePayload = expNote ? `[${expCategory}] ${expNote}` : `[${expCategory}]`;

    const { error } = await supabase.from('transactions').insert([{
      business_date: endDate,
      manager_id: managerId,
      bank_id: sourceId,
      type: 'expense',
      actual_amount: amt,
      payment_method: 'cash',
      receipt_url: receiptUrl,
      notes: notePayload
    }]);

    if (error) { showNotification(error.message); return; }
    showNotification("Store expense logged successfully!");
    setExpAmount('');
    setExpNote('');
    setReceiptUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    fetchData();
  };

  const handleAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerId) return showNotification("Manager auth failed.");
    const amt = parseFloat(auditActualCount || "0");
    if (isNaN(amt) || amt < 0) return showNotification("Enter a valid actual count.");

    const expected = getLiveBalance(auditBank);
    const variance = Number((amt - expected).toFixed(2));
    
    if (variance === 0) {
      showNotification("Drawer is perfectly balanced!");
      setAuditActualCount('');
      return;
    }

    const sourceId = getBankId(auditBank);
    const isShort = variance < 0;

    const { error } = await supabase.from('transactions').insert([{
      business_date: endDate,
      manager_id: managerId,
      bank_id: sourceId,
      type: isShort ? 'expense' : 'pay_in',
      expense_category: isShort ? 'Audit Shortage' : 'Audit Overage',
      actual_amount: Math.abs(variance),
      payment_method: 'cash',
      expense_note: `Expected: $${expected.toFixed(2)}, Counted: $${amt.toFixed(2)}`
    }]);

    if (error) { showNotification(error.message); return; }
    showNotification(isShort ? 'Audit Shortage Logged!' : 'Audit Overage Logged!');
    setAuditActualCount('');
    fetchData();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    const { error } = await supabase.from('notes').insert({
      text: newNote.trim(),
      manager_name: authUser
    });
    if (error) { 
       showNotification(error.message); 
       return; 
    }
    showNotification('Note added successfully!');
    setNewNote('');
    fetchData();
  };

  const deleteNote = async (id: string) => {
    await supabase.from('notes').delete().eq('id', id);
    fetchData();
  };

  const handleDeleteTx = async (id: string) => {
    if(!window.confirm("Delete record?")) return;
    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if(error) showNotification(error.message);
    else fetchData();
  };

  const exportCSV = () => {
    showNotification("Exporting CSV...");
    const headers = ['Business Date', 'Time', 'Type', 'Employee', 'Manager', 'Category', 'Method', 'Amount', 'Bank', 'Notes'];
    
    // Add BOM so Excel opens CSVs correctly without encoding issues
    const BOM = "\uFEFF";
    
    const rows = filteredTransactions.map(tx => {
       const empId = tx.server_id || tx.staff_id;
       const emp = staff.find(x => x.id === empId);
       const mgr = users.find(x => x.id === tx.manager_id);
       const bank = banks.find(x => x.id === tx.bank_id);
       
       // Handle both standard schema notes and new requested schema columns
       let category = tx.expense_category || '';
       let finalNote = tx.expense_note !== undefined ? tx.expense_note : (tx.notes || '');

       if (!category && finalNote && finalNote.startsWith('[')) {
          const closeBr = finalNote.indexOf(']');
          if (closeBr > -1) {
            category = finalNote.substring(1, closeBr);
            finalNote = finalNote.substring(closeBr + 1).trim();
          }
       }

       const empCol = emp ? `${emp.full_name} (${emp.role})` : '';
       const mgrCol = mgr?.full_name || mgr?.name || '';

       // Time string formatting
       const timeString = tx.created_at ? new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
       
       return [
         tx.business_date || '', 
         timeString, 
         tx.type || '', 
         empCol,
         mgrCol,
         category,
         tx.payment_method || '', 
         tx.actual_amount || '', 
         bank?.name || 'Unknown Bank',
         finalNote
       ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
    });
    
    const csvString = headers.join(',') + "\n" + rows.join('\n');
    const blob = new Blob([BOM + csvString], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `CNJ_Report_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleEndOfDay = () => {
    exportCSV();
    const body = `*** MANAGER: PLEASE ATTACH THE DOWNLOADED CSV TO THIS EMAIL ***

End of Day Report (${startDate} to ${endDate})

Total FOH Drops: $${totalDeposits.toFixed(2)}
Total Expenses: $${totalExpenses.toFixed(2)}
Cash Payouts: $${totalCash.toFixed(2)}
Digital Payouts: $${totalDigital.toFixed(2)}`;

    const subject = `Curry n Jerk End of Day Report - ${startDate} to ${endDate}`;
    
    const ownerEmail = settings?.owner_email || '';
    let mailtoUrl = `mailto:${ownerEmail}?subject=${encodeURIComponent(subject)}`;
    
    if (settings?.accountant_email) {
      mailtoUrl += `&cc=${settings.accountant_email}`;
    }
    
    mailtoUrl += `&body=${encodeURIComponent(body)}`;
    
    window.location.href = mailtoUrl;
  };

  if (loading) return <div className="p-10 text-center font-semibold text-slate-500 animate-pulse">Loading Live Data...</div>;

  return (
    <div className="space-y-6 animate-in fade-in duration-300 p-4 md:p-8">
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-800 text-white px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3 animate-in fade-in">
           <span className="font-medium">{notification}</span>
        </div>
      )}

      {viewReceipt && (
        <div className="fixed inset-0 z-[100] bg-slate-900/90 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in">
           <div className="relative max-w-2xl w-full flex flex-col items-center">
             <button onClick={() => setViewReceipt(null)} className="absolute -top-12 right-0 text-white bg-slate-800 hover:bg-red-500 rounded-full p-2 transition-colors">
               <X size={28}/>
             </button>
             <img src={viewReceipt} className="w-full max-h-[85vh] object-contain rounded-xl shadow-2xl border border-slate-700" alt="Receipt" />
           </div>
        </div>
      )}

      {isCalcModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in">
           <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col">
             <div className="bg-slate-800 text-white p-4 flex justify-between items-center">
               <h3 className="font-bold flex items-center gap-2"><Calculator size={18}/> Cash Calculator</h3>
               <button onClick={() => setIsCalcModalOpen(false)} className="text-slate-300 hover:text-white transition-colors"><X size={20}/></button>
             </div>
             <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
               {[
                 { key: 'hundreds', label: '$100 Bills', val: 100 },
                 { key: 'fifties', label: '$50 Bills', val: 50 },
                 { key: 'twenties', label: '$20 Bills', val: 20 },
                 { key: 'tens', label: '$10 Bills', val: 10 },
                 { key: 'fives', label: '$5 Bills', val: 5 },
                 { key: 'ones', label: '$1 Bills', val: 1 },
                 { key: 'coins', label: 'Coins ($)', val: 1, step: '0.01' }
               ].map(b => (
                 <div key={b.key} className="flex items-center justify-between gap-4">
                   <label className="text-sm font-semibold text-slate-600 flex-1">{b.label}</label>
                   <input 
                     type="number" 
                     min="0" 
                     step={b.step || "1"} 
                     value={calcBills[b.key as keyof typeof calcBills]} 
                     onChange={e => setCalcBills({...calcBills, [b.key]: e.target.value})}
                     className="w-24 border border-slate-300 rounded p-2 outline-none focus:ring-2 focus:ring-blue-500 font-bold text-center bg-slate-50" 
                     placeholder="0"
                   />
                   <span className="text-sm font-bold text-slate-400 w-16 text-right">
                     ${(Number(calcBills[b.key as keyof typeof calcBills] || 0) * b.val).toFixed(2)}
                   </span>
                 </div>
               ))}
             </div>
             <div className="p-4 bg-slate-50 border-t border-slate-100">
               <div className="flex justify-between items-center mb-4">
                 <span className="text-sm font-bold text-slate-600 uppercase">Calculated Total:</span>
                 <span className="text-2xl font-bold text-slate-800">${calcTotal.toFixed(2)}</span>
               </div>
               <button onClick={applyCalcTotal} className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg shadow-sm transition-colors">
                 Apply Total to Form
               </button>
             </div>
           </div>
        </div>
      )}

      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-4">
          <h2 className="text-2xl font-bold text-slate-800">Dashboard</h2>
          <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm font-medium">
            <Calendar size={16} className="text-slate-500" />
            <input 
              type="date" 
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="outline-none text-slate-700 bg-transparent cursor-pointer font-bold"
            />
            <span className="text-slate-400 font-bold mx-1">to</span>
            <input 
              type="date" 
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="outline-none text-slate-700 bg-transparent cursor-pointer font-bold"
            />
          </div>
        </div>
        <div className="flex flex-col sm:flex-row flex-wrap gap-3">
          <button onClick={exportCSV} className="flex items-center gap-2 px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition-colors text-sm font-medium shadow-sm">
            <Download size={16}/> Export CSV
          </button>
          <button onClick={handleEndOfDay} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium shadow-sm">
            <Send size={16}/> Run End of Day
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Total Payouts</p>
              <h3 className="text-2xl font-bold text-slate-800 mt-1">${totalPayout.toFixed(2)}</h3>
            </div>
            <div className="bg-orange-100 p-2 rounded-lg text-orange-600 hidden xl:block"><ArrowUpFromLine size={18} /></div>
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Cash Payouts</p>
              <h3 className="text-2xl font-bold text-orange-600 mt-1">${totalCash.toFixed(2)}</h3>
            </div>
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Digital Payouts</p>
              <h3 className="text-2xl font-bold text-blue-600 mt-1">${totalDigital.toFixed(2)}</h3>
            </div>
          </div>
          <div className="flex justify-between mt-3 text-xs text-slate-500 border-t border-slate-50 pt-2">
            <span>AP: <span className="font-semibold">${totalApplePay.toFixed(2)}</span></span>
            <span>CA: <span className="font-semibold">${totalCashApp.toFixed(2)}</span></span>
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 flex flex-col justify-between border-l-4 border-l-emerald-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Emp. Pay-Ins</p>
              <h3 className="text-2xl font-bold text-emerald-600 mt-1">${totalPayIns.toFixed(2)}</h3>
            </div>
            <div className="bg-emerald-100 p-2 rounded-lg text-emerald-600 hidden xl:block"><ArrowDownToLine size={18} /></div>
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider">FOH Drops</p>
              <h3 className="text-2xl font-bold text-purple-600 mt-1">${totalDeposits.toFixed(2)}</h3>
            </div>
            <div className="bg-purple-100 p-2 rounded-lg text-purple-600 hidden xl:block"><Landmark size={18} /></div>
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Store Expenses</p>
              <h3 className="text-2xl font-bold text-red-500 mt-1">${totalExpenses.toFixed(2)}</h3>
            </div>
            <div className="bg-red-100 p-2 rounded-lg text-red-600 hidden xl:block"><Camera size={18} /></div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-xl p-6 shadow-md text-white">
          <h3 className="text-lg font-semibold mb-4 text-slate-200">Drawer 1 (Main)</h3>
          <p className="text-3xl font-bold mt-1 mb-4">${liveDrawer1.toFixed(2)}</p>
          <div className="grid grid-cols-5 text-xs text-slate-400 border-t border-slate-700 pt-3 gap-1 text-center">
            <div>Start<br/><span className="text-slate-200">${Number(settings.drawer1_starting || 0).toFixed(2)}</span></div>
            <div>Paid<br/><span className="text-slate-200">${d1Metrics.paid.toFixed(2)}</span></div>
            <div>Drop<br/><span className="text-purple-300">${d1Metrics.drop.toFixed(2)}</span></div>
            <div>Exp<br/><span className="text-red-300">${d1Metrics.exp.toFixed(2)}</span></div>
            <div>In<br/><span className="text-emerald-400">+${d1Metrics.in.toFixed(2)}</span></div>
          </div>
        </div>
        <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-xl p-6 shadow-md text-white">
          <h3 className="text-lg font-semibold mb-4 text-slate-200">Drawer 2 (Bar)</h3>
          <p className="text-3xl font-bold mt-1 mb-4">${liveDrawer2.toFixed(2)}</p>
          <div className="grid grid-cols-5 text-xs text-slate-400 border-t border-slate-700 pt-3 gap-1 text-center">
            <div>Start<br/><span className="text-slate-200">${Number(settings.drawer2_starting || 0).toFixed(2)}</span></div>
            <div>Paid<br/><span className="text-slate-200">${d2Metrics.paid.toFixed(2)}</span></div>
            <div>Drop<br/><span className="text-purple-300">${d2Metrics.drop.toFixed(2)}</span></div>
            <div>Exp<br/><span className="text-red-300">${d2Metrics.exp.toFixed(2)}</span></div>
            <div>In<br/><span className="text-emerald-400">+${d2Metrics.in.toFixed(2)}</span></div>
          </div>
        </div>
        <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-xl p-6 shadow-md text-white border border-slate-700">
          <h3 className="text-lg font-semibold mb-4 text-slate-200">Cash on Hand (Safe)</h3>
          <p className="text-3xl font-bold mt-1 mb-4 text-emerald-400">${liveSafe.toFixed(2)}</p>
          <div className="grid grid-cols-5 text-xs text-slate-400 border-t border-slate-700 pt-3 gap-1 text-center">
            <div>Start<br/><span className="text-slate-200">${Number(settings.safe_starting || 0).toFixed(2)}</span></div>
            <div>Paid<br/><span className="text-slate-200">${safeMetrics.paid.toFixed(2)}</span></div>
            <div>Drop<br/><span className="text-purple-300">${safeMetrics.drop.toFixed(2)}</span></div>
            <div>Exp<br/><span className="text-red-300">${safeMetrics.exp.toFixed(2)}</span></div>
            <div>In<br/><span className="text-emerald-400">+${safeMetrics.in.toFixed(2)}</span></div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 mt-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col">
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <Landmark className="text-purple-500" /> Log FOH Drop
          </h3>
          <form onSubmit={handleDeposit} className="space-y-4 flex-1 flex flex-col justify-end">
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase mb-1">Take Funds From</label>
              <select 
                value={depositSource} onChange={(e) => setDepositSource(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-purple-500 bg-white"
              >
                <option value="Safe">Safe (Bal: ${liveSafe.toFixed(2)})</option>
                <option value="Drawer 1">Drawer 1 (Bal: ${liveDrawer1.toFixed(2)})</option>
                <option value="Drawer 2">Drawer 2 (Bal: ${liveDrawer2.toFixed(2)})</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase mb-1">Drop Amount</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <DollarSign className="h-5 w-5 text-slate-400" />
                  </div>
                  <input
                    type="text" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 pl-10 outline-none focus:ring-2 focus:ring-purple-500 text-lg font-semibold"
                    placeholder="0.00" required
                  />
                </div>
                <button type="button" onClick={() => { setCalcTarget('drop'); setIsCalcModalOpen(true); }} className="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-3 rounded-lg text-slate-600 transition-colors flex items-center justify-center">
                  <Calculator size={20}/>
                </button>
              </div>
            </div>
            <button type="submit" className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 rounded-lg transition-colors shadow-sm flex justify-center items-center gap-2 mt-2">
              <CheckCircle2 size={18} /> Record Drop
            </button>
          </form>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col">
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <Camera className="text-red-500" /> Log Store Expense
          </h3>
          <form onSubmit={handleExpense} className="space-y-3 flex-1 flex flex-col justify-end">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Source</label>
                <select 
                  value={expSource} onChange={(e) => setExpSource(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm outline-none focus:ring-2 focus:ring-red-500 bg-white"
                >
                  <option value="Safe">Safe</option>
                  <option value="Drawer 1">Drawer 1</option>
                  <option value="Drawer 2">Drawer 2</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Category</label>
                <select 
                  value={expCategory} onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm outline-none focus:ring-2 focus:ring-red-500 bg-white"
                >
                  <option value="Groceries">Groceries</option>
                  <option value="Supplies">Supplies</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Amount</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                    <DollarSign className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    type="text" value={expAmount} onChange={(e) => setExpAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full border border-slate-300 rounded-md p-2 pl-7 outline-none focus:ring-2 focus:ring-red-500 font-semibold"
                    placeholder="0.00" required
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Receipt Image</label>
                <label className="relative block cursor-pointer">
                  <input type="file" accept="image/*" capture="environment" hidden onChange={handleFileUpload} ref={fileInputRef} />
                  <div className={`w-full border ${receiptUrl ? 'border-green-500 bg-green-50 text-green-700' : 'border-slate-300 bg-slate-50 text-slate-600'} border-dashed rounded-md p-2 flex items-center justify-center gap-2 text-sm font-medium transition-colors hover:bg-slate-100`}>
                    {isUploading ? <span className="animate-pulse">Wait...</span> : receiptUrl ? <><CheckCircle2 size={16}/> Receipt Attached</> : <><Camera size={16}/> Snap</>}
                  </div>
                </label>
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Description (Optional)</label>
              <input type="text" value={expNote} onChange={(e) => setExpNote(e.target.value)} placeholder="e.g. Lemons from Kroger" className="w-full border border-slate-300 rounded-md p-2 text-sm outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <button type="submit" disabled={isUploading} className={`w-full text-white font-bold py-2.5 rounded-lg transition-colors flex justify-center items-center gap-2 mt-2 ${isUploading ? 'bg-slate-400' : 'bg-red-500 hover:bg-red-600'}`}>
              <Plus size={18} /> Add Expense
            </button>
          </form>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col">
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <CheckCircle2 className="text-blue-500" /> Log Drawer Audit
          </h3>
          <form onSubmit={handleAudit} className="space-y-4 flex-1 flex flex-col justify-end">
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase mb-1">Select Bank</label>
              <select 
                value={auditBank} onChange={(e) => setAuditBank(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="Drawer 1">Drawer 1</option>
                <option value="Drawer 2">Drawer 2</option>
                <option value="Safe">Safe</option>
              </select>
            </div>
            
            <div className="grid grid-cols-2 gap-2 text-sm">
               <div className="bg-slate-50 rounded-lg p-2 border border-slate-100 flex flex-col items-center justify-center">
                 <span className="text-[10px] uppercase font-bold text-slate-400">Expected</span>
                 <span className="font-bold text-slate-700">${getLiveBalance(auditBank).toFixed(2)}</span>
               </div>
               <div className={`rounded-lg p-2 border flex flex-col items-center justify-center ${!auditActualCount ? 'bg-slate-50 border-slate-100' : parseFloat(auditActualCount) - getLiveBalance(auditBank) === 0 ? 'bg-blue-50 border-blue-200' : parseFloat(auditActualCount) - getLiveBalance(auditBank) < 0 ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-200'}`}>
                 <span className="text-[10px] uppercase font-bold text-slate-400">Variance</span>
                 <span className={`font-bold ${!auditActualCount ? 'text-slate-400' : parseFloat(auditActualCount) - getLiveBalance(auditBank) === 0 ? 'text-blue-600' : parseFloat(auditActualCount) - getLiveBalance(auditBank) < 0 ? 'text-red-500' : 'text-emerald-500'}`}>
                   {!auditActualCount ? '$0.00' : (parseFloat(auditActualCount) - getLiveBalance(auditBank) > 0 ? '+' : '') + (parseFloat(auditActualCount) - getLiveBalance(auditBank)).toFixed(2)}
                 </span>
               </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase mb-1">Actual Cash Counted</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <DollarSign className="h-5 w-5 text-slate-400" />
                  </div>
                  <input
                    type="text" value={auditActualCount} onChange={(e) => setAuditActualCount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 pl-10 outline-none focus:ring-2 focus:ring-blue-500 text-lg font-semibold"
                    placeholder="0.00" required
                  />
                </div>
                <button type="button" onClick={() => { setCalcTarget('audit'); setIsCalcModalOpen(true); }} className="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-3 rounded-lg text-slate-600 transition-colors flex items-center justify-center">
                  <Calculator size={20}/>
                </button>
              </div>
            </div>
            
            <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg transition-colors shadow-sm flex justify-center items-center gap-2 mt-2">
              <CheckCircle2 size={18} /> Log Audit
            </button>
          </form>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col min-h-[300px]">
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <MessageSquare className="text-blue-500" /> Daily Notes
          </h3>
          <div className="flex-1 overflow-y-auto mb-4 space-y-3 max-h-[250px] pr-2">
            {filteredNotes.length === 0 ? (
              <p className="text-sm text-slate-400 text-center italic mt-10">No notes found for this period.</p>
            ) : (
              [...filteredNotes].reverse().map(n => (
                <div key={n.id} className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-sm relative group">
                  <div className="flex justify-between items-start mb-1">
                    <span className="font-semibold text-slate-700">{n.manager_name}</span>
                    <span className="text-xs text-slate-400">{new Date(n.timestamp || n.created_at).toLocaleTimeString([], {timeStyle: 'short'})}</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed pr-6">{n.text}</p>
                  <button onClick={() => { if(window.confirm("Delete note?")) deleteNote(n.id); }} className="absolute bottom-2 right-2 text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Trash2 size={14}/>
                  </button>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleAddNote} className="flex gap-2 mt-auto pt-2 border-t border-slate-100">
            <input type="text" value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Type a note..." className="flex-1 border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-blue-500 text-sm" />
            <button type="submit" className="bg-blue-500 hover:bg-blue-600 text-white px-4 rounded-lg font-medium transition-colors">Add</button>
          </form>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mt-6">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
          <h3 className="text-lg font-semibold text-slate-800">Recent Transactions</h3>
          <span className="text-xs font-medium text-slate-500 bg-white px-2 py-1 rounded border border-slate-200">
            Business Day cuts off at {settings.business_day_offset === 0 ? '12:00 AM' : `${settings.business_day_offset}:00 AM`}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-sm text-slate-500">
                <th className="px-6 py-4 font-medium">Time</th>
                <th className="px-6 py-4 font-medium">Type</th>
                <th className="px-6 py-4 font-medium">User/Category</th>
                <th className="px-6 py-4 font-medium text-right">Cash Transferred</th>
                <th className="px-6 py-4 font-medium text-right">Digital Out</th>
                <th className="px-6 py-4 font-medium">Method/Note</th>
                <th className="px-6 py-4 font-medium text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-500">No transactions found for this period.</td>
                </tr>
              ) : (
                [...filteredTransactions].map((tx) => {
                  const isDeposit = tx.type === 'foh_drop';
                  const isExpense = tx.type === 'expense';
                  const isPayIn = tx.type === 'pay_in';
                  const isPayout = tx.type === 'payout' || !tx.type;
                  const empId = tx.server_id || tx.staff_id;
                  const emp = staff.find(e => e.id === empId);
                  const mgr = users.find(u => u.id === tx.manager_id);
                  const bank = banks.find(b => b.id === tx.bank_id);
                  
                  let dispCategory = tx.expense_category;
                  if (!dispCategory && tx.notes && tx.notes.startsWith('[')) {
                     const endBr = tx.notes.indexOf(']');
                     if (endBr > -1) dispCategory = tx.notes.substring(1, endBr);
                  }
                  dispCategory = dispCategory || 'Store Expense';

                  const userCategoryLabel = isDeposit ? 'FOH Drop' : isExpense ? dispCategory : (emp ? emp.full_name : 'Unknown Employee');

                  return (
                    <tr key={tx.id} className={`transition-colors ${isDeposit ? 'bg-purple-50/40 hover:bg-purple-50' : isExpense ? 'bg-red-50/40 hover:bg-red-50' : isPayIn ? 'bg-emerald-50/40 hover:bg-emerald-50' : 'hover:bg-slate-50'}`}>
                      <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                        {new Date(tx.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${isDeposit ? 'bg-purple-100 text-purple-700' : isExpense ? 'bg-red-100 text-red-700' : isPayIn ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-700'}`}>
                          {isDeposit ? 'FOH Drop' : isExpense ? 'Expense' : isPayIn ? 'Pay-In' : 'Payout'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-semibold text-slate-800 block">
                          {userCategoryLabel}
                        </span>
                        <span className="text-slate-400 text-[10px] uppercase tracking-wider">
                          By {mgr?.full_name || 'Admin'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right text-slate-800 font-semibold">
                        {isPayIn ? <span className="text-emerald-600">+{Number(tx.actual_amount).toFixed(2)}</span> : tx.payment_method === 'cash' ? `-${Number(tx.actual_amount).toFixed(2)}` : '--'}
                        {tx.payment_method === 'cash' && <span className={`text-[10px] uppercase block ${isExpense ? 'text-red-500' : isDeposit ? 'text-purple-500' : isPayIn ? 'text-emerald-600' : 'text-slate-400'}`}>{bank ? bank.name : ''}</span>}
                      </td>
                      <td className="px-6 py-4 text-right text-blue-600">
                        {(tx.payment_method === 'apple_pay' || tx.payment_method === 'cashapp') ? `$${Number(tx.actual_amount).toFixed(2)}` : '--'}
                      </td>
                      <td className="px-6 py-4">
                        {isDeposit ? <span className="text-slate-400 text-xs italic">FOH Drop</span> : 
                         isExpense ? (
                           <div className="flex flex-col gap-1">
                             <span className="text-slate-600 text-xs italic">{tx.notes || 'No description'}</span>
                             {tx.receipt_url && (
                               <a href={tx.receipt_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[10px] bg-blue-50 text-blue-600 border border-blue-200 px-2 py-1 rounded w-fit hover:bg-blue-100 transition-colors font-medium">
                                 <Paperclip size={12} /> View Receipt
                               </a>
                             )}
                           </div>
                         ) : (
                          <div className="flex gap-1 flex-wrap">
                            {tx.payment_method === 'apple_pay' && <span className="px-2 py-1 rounded text-[10px] font-medium bg-slate-100 text-slate-800 border border-slate-200">Apple Pay</span>}
                            {tx.payment_method === 'cashapp' && <span className="px-2 py-1 rounded text-[10px] font-medium bg-green-100 text-green-800 border border-green-200">CashApp</span>}
                            {tx.payment_method === 'cash' && <span className="px-2 py-1 rounded text-[10px] font-medium bg-orange-100 text-orange-800 border border-orange-200">Cash</span>}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex justify-center gap-1">
                          {isExpense && tx.receipt_url && (
                             <button onClick={() => setViewReceipt(tx.receipt_url)} className="text-emerald-500 hover:text-emerald-700 hover:bg-emerald-50 p-2 rounded-lg transition-colors" title="View Receipt">
                               <ImageIcon size={16} />
                             </button>
                          )}
                          <button onClick={() => handleDeleteTx(tx.id)} className="text-red-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-lg transition-colors" title="Delete Record">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
