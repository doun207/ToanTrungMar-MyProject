'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '@/core/http/client';

export interface ChangePasswordDialogProps {
  isOpen: boolean;
  onClose: () => void;
  csrfToken?: string;
  onSuccess?: (message: string) => void;
}

function evaluatePasswordStrength(pw: string): {
  score: number;
  label: string;
  colorClass: string;
  textClass: string;
} {
  if (!pw) {
    return {
      score: 0,
      label: 'ChÆ°a nháº­p',
      colorClass: 'bg-slate-200',
      textClass: 'text-slate-400',
    };
  }
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) {
    return {
      score: 1,
      label: 'Yáº¿u (Cáº§n tá»‘i thiá»ƒu 8 kÃ½ tá»±)',
      colorClass: 'bg-red-500',
      textClass: 'text-red-600',
    };
  }
  if (score === 2) {
    return {
      score: 2,
      label: 'Trung bÃ¬nh',
      colorClass: 'bg-amber-500',
      textClass: 'text-amber-600',
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: 'KhÃ¡ máº¡nh',
      colorClass: 'bg-blue-600',
      textClass: 'text-blue-600',
    };
  }
  return {
    score: 4,
    label: 'Ráº¥t máº¡nh',
    colorClass: 'bg-emerald-600',
    textClass: 'text-emerald-600',
  };
}

export function ChangePasswordDialog({
  isOpen,
  onClose,
  csrfToken,
  onSuccess,
}: ChangePasswordDialogProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setErrorMsg(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const isConfirmTouched = confirmPassword.length > 0;
  const isConfirmMatch = isConfirmTouched && newPassword === confirmPassword;

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentPassword) {
      setErrorMsg('Vui lÃ²ng nháº­p máº­t kháº©u hiá»‡n táº¡i.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg('Máº­t kháº©u má»›i pháº£i cÃ³ tá»‘i thiá»ƒu 8 kÃ½ tá»±.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Máº­t kháº©u xÃ¡c nháº­n khÃ´ng trÃ¹ng khá»›p vá»›i máº­t kháº©u má»›i.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/v1/profile', {
        method: 'POST',
        csrfToken,
        body: {
          currentPassword,
          newPassword,
          confirmPassword,
        },
      });
      const successText =
        'ÄÃ£ cáº­p nháº­t máº­t kháº©u thÃ nh cÃ´ng. ToÃ n bá»™ cÃ¡c phiÃªn Ä‘Äƒng nháº­p cÅ© trÃªn thiáº¿t bá»‹ khÃ¡c Ä‘Ã£ Ä‘Æ°á»£c thu há»“i.';
      onSuccess?.(successText);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'KhÃ´ng thá»ƒ cáº­p nháº­t máº­t kháº©u lÃºc nÃ y. Vui lÃ²ng kiá»ƒm tra láº¡i.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 animate-in fade-in duration-150"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 grid place-items-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="change-password-dialog-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Äá»•i máº­t kháº©u Ä‘Äƒng nháº­p
              </h2>
              <p className="text-xs text-slate-500">
                Báº£o vá»‡ tÃ i khoáº£n ná»™i bá»™ ToÃ n Trung CRM
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ÄÃ³ng há»™p thoáº¡i Ä‘á»•i máº­t kháº©u"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 grid place-items-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {/* Security Notice Alert */}
          <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200/90 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Khi Ä‘á»•i máº­t kháº©u má»›i, toÃ n bá»™ cÃ¡c phiÃªn Ä‘Äƒng nháº­p cÅ© trÃªn thiáº¿t bá»‹ khÃ¡c sáº½ tá»± Ä‘á»™ng
              thu há»“i Ä‘á»ƒ báº£o máº­t.
            </span>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Máº­t kháº©u hiá»‡n táº¡i */}
          <div>
            <label
              htmlFor="dialog-current-password"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Máº­t kháº©u hiá»‡n táº¡i <span className="text-red-500">*</span>
            </label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                id="dialog-current-password"
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nháº­p máº­t kháº©u Ä‘ang sá»­ dá»¥ng"
                className="w-full h-10 pl-10 pr-10 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? 'áº¨n máº­t kháº©u hiá»‡n táº¡i' : 'Hiá»‡n máº­t kháº©u hiá»‡n táº¡i'}
                className="absolute right-3 p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* 2. Máº­t kháº©u má»›i + Strength Meter */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="dialog-new-password"
                className="block text-xs font-bold text-slate-700"
              >
                Máº­t kháº©u má»›i <span className="text-red-500">*</span>
              </label>
              <span className={`text-[11px] font-bold ${strength.textClass}`}>
                Äá»™ máº¡nh: {strength.label}
              </span>
            </div>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                id="dialog-new-password"
                type={showNew ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tá»‘i thiá»ƒu 8 kÃ½ tá»± (chá»¯ hoa, chá»¯ thÆ°á»ng, sá»‘)"
                className="w-full h-10 pl-10 pr-10 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? 'áº¨n máº­t kháº©u má»›i' : 'Hiá»‡n máº­t kháº©u má»›i'}
                className="absolute right-3 p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* 4-segment Password Strength Bar */}
            <div className="grid grid-cols-4 gap-1.5 mt-2">
              {[1, 2, 3, 4].map((level) => (
                <div
                  key={level}
                  className={`h-1.5 rounded-full transition-colors ${
                    strength.score >= level ? strength.colorClass : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* 3. XÃ¡c nháº­n máº­t kháº©u má»›i + Instant Matching Validation */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="dialog-confirm-password"
                className="block text-xs font-bold text-slate-700"
              >
                XÃ¡c nháº­n máº­t kháº©u má»›i <span className="text-red-500">*</span>
              </label>
              {isConfirmTouched && (
                <span
                  className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                    isConfirmMatch ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {isConfirmMatch ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>TrÃ¹ng khá»›p</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>ChÆ°a khá»›p</span>
                    </>
                  )}
                </span>
              )}
            </div>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                id="dialog-confirm-password"
                type={showConfirm ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nháº­p láº¡i máº­t kháº©u má»›i Ä‘á»ƒ xÃ¡c nháº­n"
                className={`w-full h-10 pl-10 pr-10 rounded-xl border bg-white text-xs text-slate-900 focus:outline-none ${
                  !isConfirmTouched
                    ? 'border-slate-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15'
                    : isConfirmMatch
                      ? 'border-emerald-400 focus:border-emerald-600'
                      : 'border-red-300 focus:border-red-500'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'áº¨n máº­t kháº©u xÃ¡c nháº­n' : 'Hiá»‡n máº­t kháº©u xÃ¡c nháº­n'}
                className="absolute right-3 p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors disabled:opacity-50"
            >
              Há»§y
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm transition-colors disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              <span>{submitting ? 'Äang cáº­p nháº­t...' : 'Cáº­p nháº­t máº­t kháº©u'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

