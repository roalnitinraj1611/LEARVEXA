import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface SetupModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  onSubmit?: (e: React.FormEvent) => void;
  zIndexClass?: string;
}

/**
 * Reusable portal popup modal for setup/add/edit tools.
 * Pins header and footer in place, locks background scroll, and supports Escape close
 * so users never have to scroll up and down the page to reach Save or Cancel.
 */
export const SetupModal: React.FC<SetupModalProps> = ({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  maxWidthClass = 'max-w-2xl',
  onSubmit,
  zIndexClass = 'z-[100]',
}) => {
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const innerContent = (
    <>
      {/* Pinned Header */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] sm:pt-3.5 border-b border-white/[0.08] bg-[#121719]">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[#F5F7F7] truncate">{title}</h2>
          {subtitle && (
            <p className="text-xs text-[#929B9B] truncate mt-0.5">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${title}`}
          className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center justify-center gap-1 shrink-0"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Close</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4">
        {children}
      </div>

      {/* Permanently Visible Pinned Footer */}
      {footer && (
        <div className="shrink-0 px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#121719] border-t border-white/[0.1]">
          {footer}
        </div>
      )}
    </>
  );

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} bg-[#050607]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {onSubmit ? (
        <form
          onSubmit={onSubmit}
          className={`w-full ${maxWidthClass} max-h-[92dvh] flex flex-col bg-[#121719] rounded-t-2xl sm:rounded-2xl border-t sm:border border-[#00D68F]/40 shadow-2xl overflow-hidden`}
        >
          {innerContent}
        </form>
      ) : (
        <div
          className={`w-full ${maxWidthClass} max-h-[92dvh] flex flex-col bg-[#121719] rounded-t-2xl sm:rounded-2xl border-t sm:border border-[#00D68F]/40 shadow-2xl overflow-hidden`}
        >
          {innerContent}
        </div>
      )}
    </div>,
    document.body
  );
};
