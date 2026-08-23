import React, { useState, useEffect, useRef } from 'react';
import { useSync } from './hooks/useSync';
import { useAction } from './hooks/useAction';
import { useToast } from './hooks/useToast';
import { formatIST, inr } from './utils/format';
import { compressImage } from './utils/compressor';
import { Hammer, Plus, LogOut, RefreshCw, Camera, Loader2, AlertCircle, Trash2, CheckCircle2, ArrowRight, Undo2, DollarSign } from 'lucide-react';

const ADMIN_ROSTER = ['Admin 1', 'Admin 2', 'Admin 3', 'Admin 4', 'Admin 5'];
const FALLBACK_PHOTO = 'https://images.unsplash.com/photo-1530629013299-6cb10d168419?auto=format&fit=crop&w=400&q=80';

export default function App() {
  const [authedAdmin, setAuthedAdmin] = useState(null);
  const [selectedAdmin, setSelectedAdmin] = useState('Admin 1');
  const [passcode, setPasscode] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [tab, setTab] = useState('workshop');
  const { data, loading, syncing, refetch, setData } = useSync(authedAdmin);
  const { toasts, toast } = useToast();
  const act = useAction(refetch, setData, toast);

  // Modals state
  const [showNewItem, setShowNewItem] = useState(false);
  const [dispatchItem, setDispatchItem] = useState(null);
  const [saleItem, setSaleItem] = useState(null);
  const [payRecord, setPayRecord] = useState(null);
  
  // Photo state
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (data.currentAdmin) setAuthedAdmin(data.currentAdmin);
  }, [data.currentAdmin]);

  useEffect(() => {
    const onExpired = () => { setAuthedAdmin(null); toast("Session expired. Please login.", "error"); };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [toast]);

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: selectedAdmin, passcode }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setPasscode('');
      setAuthedAdmin(selectedAdmin);
      refetch();
    } catch (err) { setLoginErr(err.message); }
  };

  const handleLogout = async () => {
    await fetch('/api/logout', { method: 'POST' });
    setAuthedAdmin(null);
  };

  const handleCameraUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      const blob = await compressImage(file, 1024 * 1024);
      const fd = new FormData();
      fd.append("file", blob, "photo.jpg");
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setPhotoUrl(d.url);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setPhotoBusy(false);
      e.target.value = '';
    }
  };

  const advanceStep = async (item) => {
    const last = item.current_step >= item.total_steps;
    await act('ADVANCE_STEP', { id: item.id }, (prev) => {
      const updated = structuredClone(prev);
      const it = updated.items.find(i => i.id === item.id);
      if (it) {
        it.current_step = last ? it.total_steps : it.current_step + 1;
        it.status = last ? 'in_inventory' : 'in_workshop';
        it.updated_at = Date.now();
      }
      return updated;
    }, last ? `${item.name} moved to inventory!` : `Step completed!`);
  };

  if (!authedAdmin) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl w-full max-w-md shadow-2xl text-slate-100">
          <div className="flex justify-center mb-4 text-purple-400"><Hammer className="h-12 w-12" /></div>
          <h1 className="text-2xl font-bold text-center mb-1">CraftFlow Studio Portal</h1>
          <p className="text-sm text-slate-400 text-center mb-6">Shared Studio Ledger for 5 Co-Owners</p>
          <form onSubmit={handleLogin} className="space-y-4">
            <select value={selectedAdmin} onChange={e => setSelectedAdmin(e.target.value)} className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white outline-none focus:border-purple-500">
              {ADMIN_ROSTER.map(a => <option key={a}>{a}</option>)}
            </select>
            <input type="password" required placeholder="Passcode" value={passcode} onChange={e => setPasscode(e.target.value)} className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white outline-none focus:border-purple-500" />
            {loginErr && <p className="text-xs text-rose-400 flex items-center gap-1"><AlertCircle className="h-3 w-3" />{loginErr}</p>}
            <button className="w-full bg-purple-600 hover:bg-purple-700 font-semibold py-3 rounded-xl transition">Access Studio</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row">
      <aside className="md:w-64 md:h-screen md:sticky md:top-0 bg-slate-900 border-b md:border-b-0 md:border-r border-slate-800 p-4 flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-1"><Hammer className="h-7 w-7 text-purple-400" /><span className="font-bold text-lg">Studio Hub</span></div>
          <nav className="space-y-1">
            {[{id:'workshop',l:'Workshop',i:Hammer},{id:'inventory',l:'Inventory',i:Hammer},{id:'showroom',l:'Showrooms',i:Hammer},{id:'payments',l:'Payments',i:DollarSign},{id:'history',l:'Audit Logs',i:Hammer}].map(t => (
              <button key={t.id} onClick={() => setTab(t.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${tab === t.id ? 'bg-purple-600 text-white' : 'text-slate-400 hover:bg-slate-800'}`}>
                <t.i className="h-4 w-4" /> {t.l}
              </button>
            ))}
          </nav>
        </div>
        <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
          <button onClick={() => refetch()} className="text-slate-400 hover:text-white p-2 text-xs flex items-center gap-1"><RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} /> Sync</button>
          <button onClick={handleLogout} className="text-slate-400 hover:text-rose-400 p-2 text-xs flex items-center gap-1"><LogOut className="h-3.5 w-3.5" /> Logout</button>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <div className="flex justify-between items-center mb-8">
          <div><h2 className="text-2xl font-bold capitalize">{tab} Section</h2><p className="text-sm text-slate-400">Logged in as {authedAdmin}</p></div>
          {tab === 'workshop' && <button onClick={() => setShowNewItem(true)} className="bg-purple-600 hover:bg-purple-700 text-white flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition"><Plus className="h-4 w-4" /> New Piece</button>}
        </div>

        {loading ? <div className="flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-purple-400" /></div> : (
          <>
            {tab === 'workshop' && (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.items.filter(i => i.status === 'in_workshop').map(item => (
                  <div key={item.id} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
                    <img src={item.photo_url || FALLBACK_PHOTO} alt={item.name} className="h-48 w-full object-cover" />
                    <div className="p-4 space-y-3">
                      <div className="flex justify-between"><h3 className="font-semibold text-lg">{item.name}</h3><span className="font-bold">{inr(item.price)}</span></div>
                      <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden"><div className="bg-purple-500 h-full" style={{ width: `${(item.current_step / item.total_steps) * 100}%` }} /></div>
                      <button onClick={() => advanceStep(item)} className="w-full mt-2 bg-slate-800 hover:bg-purple-600 text-white py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2">
                        {item.current_step >= item.total_steps ? 'Finish & Move to Inventory' : `Complete Step ${item.current_step}`} <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'inventory' && (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.items.filter(i => i.status === 'in_inventory').map(item => (
                  <div key={item.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
                    <div className="flex justify-between"><h3 className="font-semibold text-lg">{item.name}</h3><span className="font-bold">{inr(item.price)}</span></div>
                    <div className="flex gap-2">
                      <button onClick={() => setDispatchItem(item)} className="flex-1 bg-slate-800 hover:bg-slate-700 text-xs py-2 rounded-xl">To Showroom</button>
                      <button onClick={() => setSaleItem(item)} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-xs py-2 rounded-xl">Sell</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'showroom' && (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.items.filter(i => i.status === 'in_showroom').map(item => (
                  <div key={item.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
                    <div className="flex justify-between"><h3 className="font-semibold text-lg">{item.name}</h3><span className="font-bold">{inr(item.price)}</span></div>
                    <button onClick={() => act('RETURN_FROM_SHOWROOM', { id: item.id }, null, 'Returned to stock!')} className="flex-1 bg-slate-800 hover:bg-slate-700 text-xs py-2 rounded-xl flex items-center justify-center gap-1"><Undo2 className="h-3.5 w-3.5"/> Return to Inventory</button>
                  </div>
                ))}
              </div>
            )}

            {tab === 'payments' && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-800/60 text-slate-400 uppercase text-xs"><tr><th className="p-4">Client</th><th className="p-4">Item</th><th className="p-4">Paid</th><th className="p-4">Balance</th><th className="p-4 text-right">Action</th></tr></thead>
                  <tbody className="divide-y divide-slate-800">
                    {data.payments.map(p => (
                      <tr key={p.id} className="hover:bg-slate-800/30">
                        <td className="p-4"><div className="font-medium">{p.client_name}</div><div className="text-xs text-slate-500">{p.client_phone}</div></td>
                        <td className="p-4">{p.item_name}</td>
                        <td className="p-4 text-emerald-400">{inr(p.paid_amount)}</td>
                        <td className="p-4 font-bold text-rose-400">{inr(p.balance_due)}</td>
                        <td className="p-4 text-right">
                          {p.balance_due > 0 ? <button onClick={() => setPayRecord(p)} className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 py-1.5 rounded-lg">Collect Due</button> : <CheckCircle2 className="h-4 w-4 text-emerald-400 inline" />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'history' && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
                {data.logs.slice(0, 50).map(log => (
                  <div key={log.id} className="flex items-start justify-between border-b border-slate-800/80 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-purple-400 bg-purple-950 px-2 py-0.5 rounded border border-purple-800">{log.admin_name}</span>
                        <span className="font-medium text-slate-200">{log.event.replace(/_/g, ' ')}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{log.item_name} • {log.source_location} → {log.destination_location}</p>
                    </div>
                    <div className="text-right text-xs text-slate-500">{formatIST(log.timestamp)}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* New Item Modal */}
      {showNewItem && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4">
            <h3 className="font-bold text-lg">Add New Furniture Project</h3>
            <form onSubmit={async e => {
              e.preventDefault();
              const f = new FormData(e.target);
              const ok = await act('CREATE_ITEM', {
                name: f.get('name'), category: f.get('category'), price: Number(f.get('price')), cost: Number(f.get('cost')), photo_url: photoUrl || FALLBACK_PHOTO
              }, null, 'Piece created!');
              if (ok) { setShowNewItem(false); setPhotoUrl(''); }
            }} className="space-y-3">
              <input required name="name" placeholder="Piece Name" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <select name="category" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm">
                  <option>Table</option><option>Sofa</option><option>Chair</option><option>Console</option>
                </select>
                <input required name="price" type="number" placeholder="Price ₹" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm" />
              </div>
              <div>
                <input type="file" accept="image/*" capture="environment" ref={fileRef} onChange={handleCameraUpload} className="hidden" />
                <button type="button" disabled={photoBusy} onClick={() => fileRef.current?.click()} className="w-full bg-slate-800 border border-slate-700 rounded-xl py-3 flex items-center justify-center gap-2 text-sm font-medium">
                  {photoBusy ? <Loader2 className="h-4 w-4 animate-spin text-purple-400" /> : <Camera className="h-4 w-4 text-purple-400" />}
                  {photoBusy ? 'Compressing...' : 'Take Photo'}
                </button>
                {photoUrl && <img src={photoUrl} alt="Preview" className="mt-3 rounded-xl h-24 w-full object-cover border border-slate-700" />}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowNewItem(false)} className="px-4 py-2 bg-slate-800 rounded-xl text-xs">Cancel</button>
                <button type="submit" disabled={photoBusy} className="px-4 py-2 bg-purple-600 rounded-xl text-xs font-semibold">Save Piece</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dispatch Modal */}
      {dispatchItem && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-sm space-y-4">
            <h3 className="font-bold text-lg">Send to Showroom</h3>
            <div className="space-y-2">
              {data.showrooms.map(s => (
                <button key={s.id} onClick={async () => {
                  if (await act('DISPATCH_TO_SHOWROOM', { id: dispatchItem.id, showroomId: s.id }, null, `Dispatched to ${s.name}`)) setDispatchItem(null);
                }} className="w-full text-left p-3 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs">
                  <div className="font-bold text-slate-200">{s.name}</div>
                  <div className="text-slate-500 mt-0.5">{s.contact_person}</div>
                </button>
              ))}
            </div>
            <button onClick={() => setDispatchItem(null)} className="w-full py-2 bg-slate-800 rounded-xl text-xs">Cancel</button>
          </div>
        </div>
      )}

      {/* Sale Modal */}
      {saleItem && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4">
            <h3 className="font-bold text-lg">Record Sale</h3>
            <form onSubmit={async e => {
              e.preventDefault();
              const f = new FormData(e.target);
              const ok = await act('COMPLETE_SALE', {
                id: saleItem.id, itemName: saleItem.name, totalAmount: Number(f.get('totalAmount')), advancePaid: Number(f.get('advancePaid') || 0), clientName: f.get('clientName'), clientPhone: f.get('clientPhone')
              }, null, 'Sale recorded!');
              if (ok) setSaleItem(null);
            }} className="space-y-3">
              <input required name="clientName" placeholder="Client Name" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm" />
              <input required name="clientPhone" placeholder="Client Phone" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-slate-500">Total Amount ₹</label><input required name="totalAmount" type="number" defaultValue={saleItem.price} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm" /></div>
                <div><label className="text-xs text-slate-500">Advance Paid ₹</label><input name="advancePaid" type="number" defaultValue="0" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm" /></div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSaleItem(null)} className="px-4 py-2 bg-slate-800 rounded-xl text-xs">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 rounded-xl text-xs font-semibold">Confirm Sale</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {payRecord && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-sm space-y-4">
            <h3 className="font-bold text-lg">Collect Outstanding Due</h3>
            <p className="text-xs text-slate-400">Client: {payRecord.client_name} • Due: <b className="text-rose-400">{inr(payRecord.balance_due)}</b></p>
            <form onSubmit={async e => {
              e.preventDefault();
              const f = new FormData(e.target);
              const ok = await act('RECORD_INSTALLMENT', { paymentId: payRecord.id, amount: Number(f.get('amount')) }, null, 'Payment collected!');
              if (ok) setPayRecord(null);
            }} className="space-y-3">
              <input required type="number" name="amount" max={payRecord.balance_due} placeholder="Amount ₹" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPayRecord(null)} className="px-4 py-2 bg-slate-800 rounded-xl text-xs">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 rounded-xl text-xs font-semibold">Record Collection</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="fixed bottom-5 right-5 z-[60] space-y-2 max-w-xs">
        {toasts.map(t => (
          <div key={t.id} className={`px-4 py-3 rounded-xl text-sm font-semibold shadow-2xl border-l-4 bg-slate-900 text-slate-100 ${t.type === 'error' ? 'border-rose-500' : 'border-emerald-500'}`}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}