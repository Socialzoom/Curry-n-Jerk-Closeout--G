"use client";

import React, { useState, useEffect } from 'react';
import { Wine, Plus, DollarSign, User, Calendar, CheckCircle2, Package, Tag, ArrowRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function BottleRoomPage() {
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  // Data
  const [bottles, setBottles] = useState<any[]>([]);
  const [bottleSales, setBottleSales] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({ business_day_offset: 4 });

  // Filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Form States: Add Stock
  const [addName, setAddName] = useState('');
  const [addCost, setAddCost] = useState('');
  const [addQty, setAddQty] = useState('');
  const [isAddingStock, setIsAddingStock] = useState(false);

  // Form States: Log Sale
  const [saleStaff, setSaleStaff] = useState('');
  const [saleBottle, setSaleBottle] = useState('');
  const [paymentType, setPaymentType] = useState('Cash');
  const [selectedBank, setSelectedBank] = useState('');
  const [saleAmount, setSaleAmount] = useState('');
  const [isLoggingSale, setIsLoggingSale] = useState(false);

  const fetchData = async () => {
    try {
      const [
        { data: botRes },
        { data: salesRes },
        { data: staffRes },
        { data: usersRes },
        { data: setRes },
        { data: banksRes }
      ] = await Promise.all([
        supabase.from('bottles').select('*').order('name', { ascending: true }),
        supabase.from('bottle_sales').select('*').order('created_at', { ascending: false }),
        supabase.from('staff').select('*'),
        supabase.from('users').select('*'),
        supabase.from('settings').select('*').eq('id', 1).single(),
        supabase.from('banks').select('*')
      ]);

      if (botRes) setBottles(botRes);
      if (salesRes) setBottleSales(salesRes);
      if (staffRes) setStaff(staffRes);
      if (usersRes) setUsers(usersRes);
      if (setRes) setSettings(setRes);
      if (banksRes) setBanks(banksRes);

    } catch (err) {
      console.error(err);
      showNotification("Error loading bottle data.");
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

  // Derived filtered data
  const filteredSales = bottleSales.filter(sale => {
    return sale.business_date >= startDate && sale.business_date <= endDate;
  });

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseInt(addQty, 10);
    const cost = parseFloat(addCost);

    if (!addName.trim() || isNaN(qty) || isNaN(cost)) {
      return showNotification("Please fill all inventory fields correctly.");
    }

    setIsAddingStock(true);
    const searchName = addName.trim().toLowerCase();
    const existing = bottles.find(b => b.name.toLowerCase() === searchName);

    if (existing) {
      const { error } = await supabase.from('bottles').update({
        current_stock: existing.current_stock + qty,
        cost_price: cost
      }).eq('id', existing.id);

      if (error) showNotification(error.message);
      else showNotification(`Successfully restocked ${existing.name}!`);
    } else {
      const { error } = await supabase.from('bottles').insert({
        name: addName.trim(),
        cost_price: cost,
        current_stock: qty
      });

      if (error) showNotification(error.message);
      else showNotification("New bottle added to inventory!");
    }

    setAddName('');
    setAddCost('');
    setAddQty('');
    fetchData();
    setIsAddingStock(false);
  };

  const handleLogSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(saleAmount);

    if (!saleStaff || !saleBottle || isNaN(amount)) {
      return showNotification("Please select staff, bottle, and valid amount.");
    }
    
    if (paymentType === 'Cash' && !selectedBank) {
      return showNotification("Please select a bank to deposit the cash into.");
    }

    setIsLoggingSale(true);

    const selBottle = bottles.find(b => b.id === saleBottle);
    if (!selBottle) {
      setIsLoggingSale(false);
      return showNotification("Error locating bottle.");
    }
    
    if (selBottle.current_stock <= 0) {
      setIsLoggingSale(false);
      return showNotification("Error: That bottle is out of stock!");
    }

    // Calc precise business date for the sale record
    const d = new Date();
    const offset = settings?.business_day_offset ?? 4;
    if (d.getHours() < offset) d.setDate(d.getDate() - 1);
    const pad = (n: number) => n.toString().padStart(2, '0');
    const bizDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    // Get current manager
    const authUserName = sessionStorage.getItem('cnj-auth-user');
    const mgr = users.find(u => u.full_name === authUserName || (authUserName === 'Master Admin' && u.role === 'admin'));

    const managerId = mgr?.id || null;

    // 1. Insert Sale
    const { error: saleError } = await supabase.from('bottle_sales').insert({
      bottle_id: saleBottle,
      server_id: saleStaff,
      payment_type: paymentType,
      amount_paid: amount,
      manager_id: managerId,
      business_date: bizDate
    });

    if (saleError) {
      setIsLoggingSale(false);
      return showNotification(saleError.message);
    }

    // 2. Subtract Stock
    await supabase.from('bottles').update({
      current_stock: selBottle.current_stock - 1
    }).eq('id', saleBottle);

    // 3. Cash Flow Bridge
    if (paymentType === 'Cash') {
      const { error: txError } = await supabase.from('transactions').insert({
        type: 'pay_in',
        expense_category: 'Bottle Sale',
        expense_note: selBottle.name,
        payment_method: 'cash',
        actual_amount: amount,
        bank_id: selectedBank,
        staff_id: saleStaff,
        server_id: saleStaff,
        manager_id: managerId,
        business_date: bizDate
      });
      if (txError) return showNotification("Sale logged but cash bridge failed: " + txError.message);
    }

    showNotification("Bottle sale securely logged!");
    setSaleAmount('');
    setPaymentType('Cash');
    setSelectedBank('');
    setSaleBottle('');
    fetchData();
    setIsLoggingSale(false);
  };

  if (loading) return <div className="p-10 text-center font-semibold text-slate-500 animate-pulse">Loading Bottle Room...</div>;

  return (
    <div className="space-y-6 animate-in fade-in duration-300 p-4 md:p-8">
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-800 text-white px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5">
           <span className="font-medium">{notification}</span>
        </div>
      )}

      {/* Header Container */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-4">
          <Wine size={28} className="text-rose-600 hidden md:block" />
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Bottle Service</h2>
          <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm font-medium ml-2">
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
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* SECTION 1: INVENTORY MANAGEMENT */}
        <div className="flex flex-col gap-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500"></div>
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <Package className="text-blue-500" /> Add Bottle Stock
            </h3>
            <form onSubmit={handleAddStock} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Bottle Name</label>
                <input 
                  type="text" 
                  value={addName} 
                  onChange={(e) => setAddName(e.target.value)} 
                  placeholder="e.g. Casamigos Reposado" 
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-blue-500" 
                  required
                />
                <p className="text-xs text-slate-400 mt-1">If the name perfectly matches an existing bottle, it will add to its stock.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Cost Price ($)</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <DollarSign className="h-4 w-4 text-slate-400" />
                    </div>
                    <input
                      type="text" 
                      value={addCost} 
                      onChange={(e) => setAddCost(e.target.value.replace(/[^0-9.]/g, ''))}
                      className="w-full border border-slate-300 rounded-lg py-2.5 pl-8 outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                      placeholder="0.00" 
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Quantity Adding</label>
                  <input
                    type="number" 
                    min="1"
                    value={addQty} 
                    onChange={(e) => setAddQty(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                    placeholder="1" 
                    required
                  />
                </div>
              </div>
              <button 
                type="submit" 
                disabled={isAddingStock} 
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-bold py-3 rounded-lg transition-colors shadow-sm flex justify-center items-center gap-2 mt-2"
              >
                <Plus size={18} /> {isAddingStock ? 'Updating...' : 'Add to Inventory'}
              </button>
            </form>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col flex-1">
            <h3 className="text-lg font-bold text-slate-800 mb-4">Current Inventory</h3>
            <div className="overflow-y-auto max-h-[300px] border border-slate-100 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-slate-50 sticky top-0">
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="px-4 py-3 font-medium">Bottle</th>
                    <th className="px-4 py-3 font-medium text-right">Cost</th>
                    <th className="px-4 py-3 font-medium text-center">In Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bottles.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-slate-400 italic">No bottles in inventory.</td>
                    </tr>
                  ) : (
                    bottles.map(b => (
                      <tr key={b.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 font-semibold text-slate-700">{b.name}</td>
                        <td className="px-4 py-3 text-right text-slate-500">${Number(b.cost_price || 0).toFixed(2)}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${b.current_stock > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                            {b.current_stock}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* SECTION 2: LOG A SALE */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col relative overflow-hidden h-fit">
          <div className="absolute top-0 left-0 w-1 h-full bg-rose-500"></div>
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <Tag className="text-rose-500" /> Log Bottle Sale
          </h3>
          <form onSubmit={handleLogSale} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1 flex items-center gap-1">
                <User size={12}/> Selling Employee
              </label>
              <select 
                value={saleStaff} 
                onChange={(e) => setSaleStaff(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-rose-500 bg-white shadow-sm font-medium"
                required
              >
                <option value="" disabled>Select Staff Member</option>
                {staff.filter(s => s.is_active).map(emp => (
                  <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.role})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1 flex items-center gap-1">
                <Wine size={12}/> Bottle Selected
              </label>
              <select 
                value={saleBottle} 
                onChange={(e) => setSaleBottle(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-rose-500 bg-white shadow-sm font-medium"
                required
              >
                <option value="" disabled>Select a Bottle from Stock</option>
                {bottles.map(b => (
                  <option key={b.id} value={b.id} disabled={b.current_stock <= 0}>
                    {b.name} — {b.current_stock > 0 ? `(${b.current_stock} in stock)` : '(OUT OF STOCK)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Payment Type</label>
                <select 
                  value={paymentType} 
                  onChange={(e) => setPaymentType(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-rose-500 bg-white shadow-sm font-medium text-slate-800"
                >
                  <option value="Cash">Cash</option>
                  <option value="CashApp">CashApp</option>
                  <option value="Apple Pay">Apple Pay</option>
                  <option value="Credit Card">Credit Card</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Amount Paid ($)</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <DollarSign className="h-5 w-5 text-slate-400" />
                  </div>
                  <input
                    type="text" 
                    value={saleAmount} 
                    onChange={(e) => setSaleAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full border border-slate-300 rounded-lg p-3 pl-9 outline-none focus:ring-2 focus:ring-rose-500 shadow-sm font-bold text-slate-800"
                    placeholder="0.00" 
                    required
                  />
                </div>
              </div>
            </div>

            {paymentType === 'Cash' && (
              <div className="animate-in fade-in slide-in-from-top-1">
                <label className="block text-[10px] font-bold text-emerald-600 uppercase tracking-wide mb-1 flex items-center gap-1">
                  <DollarSign size={12}/> Deposit Cash Into:
                </label>
                <select 
                  value={selectedBank} 
                  onChange={(e) => setSelectedBank(e.target.value)}
                  className="w-full border border-emerald-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50 shadow-sm font-medium text-emerald-900"
                  required
                >
                  <option value="" disabled>Select Drawer or Safe</option>
                  {banks.map(b => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 mt-6">
              <button 
                type="submit" 
                disabled={isLoggingSale} 
                className="w-full bg-rose-600 hover:bg-rose-700 disabled:bg-slate-400 text-white font-bold py-4 rounded-xl transition-all shadow-md active:scale-95 flex justify-center items-center gap-2"
              >
                <CheckCircle2 size={20} /> {isLoggingSale ? 'Processing...' : 'Confirm Bottle Sale'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* SECTION 3: RECENT SALES */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mt-6">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
          <h3 className="text-lg font-semibold text-slate-800">Filtered Sales Ledger</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-sm text-slate-500">
                <th className="px-6 py-4 font-medium">Log Time</th>
                <th className="px-6 py-4 font-medium">Employee</th>
                <th className="px-6 py-4 font-medium">Payment Type</th>
                <th className="px-6 py-4 font-medium">Bottle Sold</th>
                <th className="px-6 py-4 font-medium text-right bg-emerald-50/50 text-emerald-700">Amount Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500 italic">No bottle sales matched the date range.</td>
                </tr>
              ) : (
                filteredSales.map((sale) => {
                  const emp = staff.find(s => s.id === sale.server_id);
                  const bot = bottles.find(b => b.id === sale.bottle_id);
                  const mgr = users.find(u => u.id === sale.manager_id);
                  
                  return (
                    <tr key={sale.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap text-slate-500">
                        {new Date(sale.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-semibold text-slate-800 block">{emp?.full_name || 'Unknown Staff'}</span>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400">Logged by: {mgr?.full_name}</span>
                      </td>
                      <td className="px-6 py-4 text-slate-700 font-medium">
                        {sale.payment_type}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <Wine size={14} className="text-rose-400"/> 
                          <span className="font-medium text-slate-700">{bot?.name || 'Unknown Bottle'}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-md border border-emerald-100">
                          ${Number(sale.amount_paid).toFixed(2)}
                        </span>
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
