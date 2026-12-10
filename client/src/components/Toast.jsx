import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useDock } from '../context/DockContext';

export default function Toast() {
  const { toast } = useDock();

  if (!toast) return null;

  const isSuccess = toast.type === 'success';
  const isError = toast.type === 'error';

  return (
    <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900 border border-slate-700/80 text-white shadow-2xl animate-in slide-in-from-bottom-5 duration-300">
      {isSuccess && <CheckCircle2 className="text-emerald-400 shrink-0" size={18} />}
      {isError && <AlertCircle className="text-rose-400 shrink-0" size={18} />}
      {!isSuccess && !isError && <Info className="text-blue-400 shrink-0" size={18} />}
      <span className="text-xs font-semibold">{toast.message}</span>
    </div>
  );
}

