"use client";

import React, { useState, useEffect } from 'react';
import { Wallet, Users, Lock, Plus, DollarSign, Pencil } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function ManagePage() {
  // --- Notifications ---
  const [notification, setNotification] = useState<string | null>(null);

  const showNotification = (message: string) => {
    setNotification(message);
    setTimeout(() => setNotification(null), 3000);
  };

  // --- Drawers, Time & Reporting (Settings Setup) ---
  const [localD1, setLocalD1] = useState("200");
  const [localD2, setLocalD2] = useState("200");
  const [localSafe, setLocalSafe] = useState("500");
  const [localOffset, setLocalOffset] = useState("4");
  const [localOwnerEmail, setLocalOwnerEmail] = useState("");
  const [localAccEmail, setLocalAccEmail] = useState("");
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const pullEndingBalances = () => {
    alert("Math coming soon!");
  };

  const fetchSettings = async () => {
    const { data, error } = await supabase.from('settings').select('*').eq('id', 1).single();
    if (error) {
      console.error("Error fetching settings:", error);
      // Suppress missing row errors if they haven't run migration yet, but ideally log it
    } else if (data) {
      setLocalD1(data.drawer1_starting?.toString() || "200");
      setLocalD2(data.drawer2_starting?.toString() || "200");
      setLocalSafe(data.safe_starting?.toString() || "500");
      setLocalOffset(data.business_day_offset?.toString() || "4");
      setLocalOwnerEmail(data.owner_email || "");
      setLocalAccEmail(data.accountant_email || "");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    const { error } = await supabase.from('settings').update({
      drawer1_starting: parseFloat(localD1 || "0"),
      drawer2_starting: parseFloat(localD2 || "0"),
      safe_starting: parseFloat(localSafe || "0"),
      business_day_offset: parseFloat(localOffset || "0"),
      owner_email: localOwnerEmail,
      accountant_email: localAccEmail
    }).eq('id', 1);

    if (error) {
      console.error("Error saving settings:", error);
      showNotification(error.message || JSON.stringify(error));
    } else {
      showNotification('Settings saved successfully!');
    }
    setIsSavingSettings(false);
  };

  // --- Admin/Manager Setup ---
  const [managers, setManagers] = useState<any[]>([]);
  const [newManagerName, setNewManagerName] = useState('');
  const [newManagerPin, setNewManagerPin] = useState('');
  const [editingManagerId, setEditingManagerId] = useState<string | null>(null);

  const fetchManagers = async () => {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('role', 'manager');
    
    if (error) {
      console.error("Error fetching managers:", error);
      showNotification(error.message || JSON.stringify(error));
    } else if (data) {
      // Filter out admin just in case
      const managerList = data.filter((u: any) => u.role !== 'admin');
      setManagers(managerList);
    }
  };

  const handleAddManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newManagerName.trim() || newManagerPin.length < 4) return;
    
    if (editingManagerId) {
      const { error } = await supabase.from('users').update({
        full_name: newManagerName.trim(),
        pin_code: newManagerPin.trim()
      }).eq('id', editingManagerId);

      if (error) {
        console.error("Error updating manager:", error);
        showNotification(error.message || JSON.stringify(error));
      } else {
        cancelEditManager();
        showNotification(`Manager ${newManagerName} updated successfully!`);
        fetchManagers();
      }
    } else {
      const { error } = await supabase.from('users').insert([{
        full_name: newManagerName.trim(),
        pin_code: newManagerPin.trim(),
        role: 'manager'
      }]);

      if (error) {
        console.error("Error saving manager:", error);
        showNotification(error.message || JSON.stringify(error));
      } else {
        setNewManagerName('');
        setNewManagerPin('');
        showNotification(`Manager ${newManagerName} added successfully!`);
        fetchManagers();
      }
    }
  };

  const handleEditManager = (mgr: any) => {
    setEditingManagerId(mgr.id);
    setNewManagerName(mgr.full_name);
    setNewManagerPin(mgr.pin_code || '');
  };

  const cancelEditManager = () => {
    setEditingManagerId(null);
    setNewManagerName('');
    setNewManagerPin('');
  };

  const removeManager = async (id: string) => {
    const { error } = await supabase.from('users').delete().eq('id', id);
    if (error) {
      console.error("Error removing manager:", error);
      showNotification(error.message || JSON.stringify(error));
    } else {
      if (editingManagerId === id) cancelEditManager();
      showNotification("Manager removed.");
      fetchManagers();
    }
  };

  // --- Staff Setup ---
  const [staffList, setStaffList] = useState<any[]>([]);
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpRole, setNewEmpRole] = useState('server');
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);

  const fetchStaff = async () => {
    const { data, error } = await supabase
      .from('staff')
      .select('*')
      .order('created_at', { ascending: true });
      
    if (error) {
      console.error("Error fetching staff:", error);
      showNotification(error.message || JSON.stringify(error));
    } else if (data) {
      setStaffList(data);
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmpName.trim()) return;

    if (editingStaffId) {
      const { error } = await supabase.from('staff').update({
        full_name: newEmpName.trim(),
        role: newEmpRole.toLowerCase()
      }).eq('id', editingStaffId);

      if (error) {
        console.error("Error updating employee:", error);
        showNotification(error.message || JSON.stringify(error));
      } else {
        cancelEditStaff();
        showNotification(`${newEmpName} updated successfully!`);
        fetchStaff();
      }
    } else {
      const { error } = await supabase.from('staff').insert([{
        full_name: newEmpName.trim(),
        role: newEmpRole.toLowerCase()
      }]);

      if (error) {
        console.error("Error saving employee:", error);
        showNotification(error.message || JSON.stringify(error));
      } else {
        setNewEmpName('');
        showNotification(`${newEmpName} added successfully!`);
        fetchStaff();
      }
    }
  };

  const handleEditStaff = (emp: any) => {
    setEditingStaffId(emp.id);
    setNewEmpName(emp.full_name);
    setNewEmpRole(emp.role); // Role comes in from DB as lowercase
  };

  const cancelEditStaff = () => {
    setEditingStaffId(null);
    setNewEmpName('');
    setNewEmpRole('server');
  };

  const removeEmployee = async (id: string) => {
    const { error } = await supabase.from('staff').delete().eq('id', id);
    if (error) {
      console.error("Error removing employee:", error);
      showNotification(error.message || JSON.stringify(error));
    } else {
      if (editingStaffId === id) cancelEditStaff();
      showNotification("Employee removed.");
      fetchStaff();
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchManagers();
    fetchStaff();
  }, []);

  return (
    <div className="space-y-8 animate-in fade-in duration-300 max-w-6xl mx-auto p-4 md:p-8">
      
      {/* Fixed Notification Overlay */}
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-800 text-white px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3 animate-in slide-in-from-bottom-5 fade-in duration-300">
           <span className="font-medium">{notification}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Settings / Daily Setup */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 h-max">
          <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
            <Wallet className="text-orange-500" /> Drawers, Time & Reporting
          </h3>
          
          <button 
            type="button" 
            onClick={pullEndingBalances}
            className="w-full mb-5 bg-blue-50 text-blue-600 border border-blue-200 font-semibold py-2 px-4 rounded-lg hover:bg-blue-100 transition-colors text-sm"
          >
            Pull Yesterday's Ending Balances
          </button>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Starting Cash: Drawer 1</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <DollarSign className="h-4 w-4 text-slate-400" />
                </div>
                <input
                  type="number" step="0.01" value={localD1} onChange={(e) => setLocalD1(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 pl-9 outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Starting Cash: Drawer 2</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <DollarSign className="h-4 w-4 text-slate-400" />
                </div>
                <input
                  type="number" step="0.01" value={localD2} onChange={(e) => setLocalD2(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 pl-9 outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Starting Cash: Cash on Hand (Safe)</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <DollarSign className="h-4 w-4 text-slate-400" />
                </div>
                <input
                  type="number" step="0.01" value={localSafe} onChange={(e) => setLocalSafe(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 pl-9 outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>
            <div className="border-t border-slate-100 pt-4 mt-4">
              <label className="block text-sm font-medium text-slate-700 mb-1">End of Business Day (AM)</label>
              <input
                type="number" min="0" max="12" value={localOffset} onChange={(e) => setLocalOffset(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-orange-500"
              />
              <p className="text-xs text-slate-500 mt-1">Example: "4" means 4:00 AM. Checkouts before this time count towards yesterday.</p>
            </div>

            <div className="border-t border-slate-100 pt-4 mt-4">
              <label className="block text-sm font-medium text-slate-700 mb-1">Owner Email (For Reports)</label>
              <input
                type="email" value={localOwnerEmail} onChange={(e) => setLocalOwnerEmail(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-orange-500"
                placeholder="owner@email.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Accountant Email</label>
              <input
                type="email" value={localAccEmail} onChange={(e) => setLocalAccEmail(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-orange-500"
                placeholder="accountant@email.com"
              />
            </div>

            <button disabled={isSavingSettings} type="submit" className="w-full bg-slate-800 hover:bg-slate-900 text-white font-medium py-3 px-4 rounded-lg transition-colors mt-4">
              {isSavingSettings ? 'Saving...' : 'Save Settings'}
            </button>
          </form>
        </div>

        {/* Employee Management */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
            <Users className="text-orange-500" /> Manage Staff
          </h3>
          <form onSubmit={handleAddEmployee} className="flex flex-col gap-3 mb-6">
            <input
              type="text" placeholder="Employee Name" value={newEmpName} onChange={(e) => setNewEmpName(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-blue-500" required
            />
            <div className="flex gap-2">
              <select 
                value={newEmpRole} onChange={(e) => setNewEmpRole(e.target.value)}
                className="flex-1 border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="server">Server</option>
                <option value="bartender">Bartender</option>
                <option value="support">Support</option>
                <option value="kitchen">Kitchen</option>
              </select>
              
              {editingStaffId ? (
                <div className="flex gap-1 items-center">
                  <button type="submit" className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-colors font-medium text-sm">
                    Update
                  </button>
                  <button type="button" onClick={cancelEditStaff} className="text-slate-500 hover:text-slate-700 text-xs px-2 underline">
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="submit" className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-lg transition-colors">
                  <Plus size={20} />
                </button>
              )}
            </div>
          </form>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-2">
            {staffList.length === 0 ? <p className="text-sm text-slate-500 text-center py-4">No staff added yet.</p> : 
              staffList.map(emp => (
                <div key={emp.id} className={`flex justify-between items-center p-3 rounded-lg border ${editingStaffId === emp.id ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-100'}`}>
                  <div>
                    <p className="font-semibold text-slate-800">{emp.full_name}</p>
                    <p className="text-xs text-slate-500 capitalize">{emp.role}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => handleEditStaff(emp)} className="text-blue-500 hover:text-blue-700 text-sm font-medium p-2 hover:bg-blue-100 rounded transition-colors" title="Edit">
                      <Pencil size={16} />
                    </button>
                    <button onClick={() => removeEmployee(emp.id)} className="text-red-500 hover:text-red-700 text-sm font-medium p-2 hover:bg-red-50 rounded transition-colors" title="Remove">Remove</button>
                  </div>
                </div>
              ))
            }
          </div>
        </div>

        {/* Manager Management */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
            <Lock className="text-orange-500" /> Manager PINs
          </h3>
          <form onSubmit={handleAddManager} className="flex flex-col gap-3 mb-6">
            <input
              type="text" placeholder="Manager Name" value={newManagerName} onChange={(e) => setNewManagerName(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-blue-500" required
            />
            <div className="flex gap-2">
              <input 
                type="text" placeholder="4-Digit PIN" maxLength={4} value={newManagerPin} onChange={(e) => setNewManagerPin(e.target.value.replace(/[^0-9]/g, ''))}
                className="flex-1 border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-blue-500 tracking-widest text-center" required
              />
              
              {editingManagerId ? (
                 <div className="flex gap-1 items-center">
                   <button type="submit" className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-colors font-medium text-sm">
                     Update
                   </button>
                   <button type="button" onClick={cancelEditManager} className="text-slate-500 hover:text-slate-700 text-xs px-2 underline">
                     Cancel
                   </button>
                 </div>
              ) : (
                <button type="submit" className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg transition-colors">
                  <Plus size={20} />
                </button>
              )}
            </div>
          </form>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-2">
            {managers.length === 0 ? <p className="text-sm text-slate-500 text-center py-4">No extra managers added.</p> : 
              managers.map(mgr => (
                <div key={mgr.id} className={`flex justify-between items-center p-3 rounded-lg border ${editingManagerId === mgr.id ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-100'}`}>
                  <div>
                    <p className="font-semibold text-slate-800">{mgr.full_name}</p>
                    <p className="text-xs text-slate-500 tracking-widest">PIN: ****</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => handleEditManager(mgr)} className="text-blue-500 hover:text-blue-700 text-sm font-medium p-2 hover:bg-blue-100 rounded transition-colors" title="Edit">
                      <Pencil size={16} />
                    </button>
                    <button onClick={() => removeManager(mgr.id)} className="text-red-500 hover:text-red-700 text-sm font-medium p-2 hover:bg-red-50 rounded transition-colors" title="Remove">Remove</button>
                  </div>
                </div>
              ))
            }
          </div>
        </div>

      </div>
    </div>
  );
}
