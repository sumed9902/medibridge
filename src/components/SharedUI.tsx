import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
  ShieldAlert,
  X,
} from 'lucide-react';

export function MediBridgeLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const iconBox =
    size === 'lg'
      ? 'w-11 h-11 rounded-xl'
      : size === 'sm'
      ? 'w-7 h-7 rounded-lg'
      : 'w-9 h-9 rounded-lg';

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <div
        className={`${iconBox} bg-teal-700 flex items-center justify-center text-white shadow-xs`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          className={size === 'lg' ? 'w-6 h-6' : 'w-5 h-5'}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 16c2.5-5 5.5-8 8-8s5.5 3 8 8" />
          <path d="M12 4v8" />
          <path d="M8 8h8" />
          <circle cx="4" cy="17" r="1.5" fill="currentColor" />
          <circle cx="20" cy="17" r="1.5" fill="currentColor" />
        </svg>
      </div>
      <span
        className={`font-display font-bold tracking-tight text-slate-900 whitespace-nowrap ${
          size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg'
        }`}
      >
        MediBridge <span className="text-teal-700">AI</span>
      </span>
    </div>
  );
}

export function InfoTooltip({ text, label }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onBlur={() => setOpen(false)}
        aria-label={label || 'More information'}
        className="inline-flex items-center justify-center w-5 h-5 rounded text-slate-400 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600 transition-colors"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-50 w-64 p-2.5 rounded-lg bg-slate-900 text-white text-xs leading-relaxed shadow-lg pointer-events-none"
        >
          {text}
        </span>
      )}
    </span>
  );
}

export function StatusLabel({
  tone,
  text,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral' | 'teal';
  text: string;
}) {
  const toneStyles: Record<typeof tone, string> = {
    success: 'text-emerald-700',
    warning: 'text-amber-700',
    danger: 'text-red-700',
    neutral: 'text-slate-600',
    teal: 'text-teal-700',
  };

  const Icon =
    tone === 'success' || tone === 'teal'
      ? CheckCircle2
      : tone === 'warning'
      ? AlertTriangle
      : tone === 'danger'
      ? ShieldAlert
      : Info;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${toneStyles[tone]}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <h3 id="confirm-dialog-title" className="text-lg font-semibold text-slate-900">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">{description}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              destructive
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-teal-700 hover:bg-teal-800'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;

  const styles =
    toast.type === 'error'
      ? 'bg-red-950 text-white border-red-800'
      : toast.type === 'success'
      ? 'bg-slate-900 text-white border-teal-700'
      : 'bg-slate-900 text-white border-slate-700';

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-md">
      <div
        role="status"
        className={`flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium ${styles}`}
      >
        {toast.type === 'error' ? (
          <ShieldAlert className="w-4 h-4 text-red-300 shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
        )}
        <span className="flex-1">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="p-1 text-slate-300 hover:text-white rounded"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function DemoSafetyNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-3 text-xs text-slate-700 flex items-start gap-2.5">
      <Info className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
      <p className="leading-relaxed">
        <strong className="font-semibold text-slate-900">Demonstration Prototype Notice:</strong>{' '}
        {compact
          ? 'All facilities, batches, and transfers shown are fictional simulated data. Real-world medicine redistribution requires applicable legal, pharmacist, and institutional approvals.'
          : 'MediBridge AI is a demonstration prototype using fictional hospital records. It does not connect to live hospital systems, enable real-world medicine exchange or dispensing, or claim regulatory approval. Every real-world transfer requires applicable legal, licensed pharmacist, and institutional authorisation.'}
      </p>
    </div>
  );
}
