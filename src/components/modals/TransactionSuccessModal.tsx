import React, { useState } from 'react';
import { CheckCircle2, Eye, FileText, Send, X } from 'lucide-react';
import { ModalShell } from '../common/ui';
import { SendDocumentModal, type SendDocumentPayload } from './SendDocumentModal';

export interface TransactionSuccessDetail {
  label: string;
  value: string;
  mono?: boolean;
  emphasis?: boolean;
}

export interface TransactionSuccessPayload {
  /** Primary success headline, e.g. "Invoice Created Successfully". */
  title: string;
  /** Short supporting message, e.g. "Posted to Accounts Receivable & General Ledger". */
  subtitle?: string;
  /** Document type badge text, e.g. "Invoice", "Payment Receipt", "Quotation". */
  documentType?: string;
  /** Reference or document number, e.g. "INV-0042". */
  documentNumber?: string;
  /** Formatted amount string displayed prominently when applicable. */
  amountLabel?: string;
  /** Status label pill, e.g. "Posted", "Draft", "Queued". */
  statusLabel?: string;
  /** Key/value detail rows shown in the summary card. */
  details: TransactionSuccessDetail[];
  /** Optional callback to open the document's printable preview modal. */
  onPreview?: () => void;
  previewLabel?: string;
  /** Optional callback to navigate to / open the document details workspace. */
  onViewDetails?: () => void;
  viewDetailsLabel?: string;
  /** Optional Send modal payload so operators can immediately email/WhatsApp/SMS. */
  sendPayload?: SendDocumentPayload;
}

export const TransactionSuccessModal: React.FC<{
  payload: TransactionSuccessPayload | null;
  onClose: () => void;
}> = ({ payload, onClose }) => {
  const [sendOpen, setSendOpen] = useState(false);

  if (!payload) return null;

  const visibleDetails = payload.details.filter(d => d.value && d.value.trim().length > 0);

  return (
    <>
      <ModalShell
        open={Boolean(payload) && !sendOpen}
        onClose={onClose}
        size="lg"
        titleId="txn-success-title"
      >
        <div className="modal-head flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-white/[0.08]">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-inset ring-emerald-500/25 dark:bg-emerald-500/20 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {payload.documentType && (
                  <span className="text-2xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    {payload.documentType}
                  </span>
                )}
                {payload.statusLabel && (
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    {payload.statusLabel}
                  </span>
                )}
              </div>
              <h2
                id="txn-success-title"
                className="mt-0.5 text-lg font-semibold leading-tight tracking-tight text-slate-900 dark:text-white"
              >
                {payload.title}
              </h2>
              {payload.subtitle && (
                <p className="mt-0.5 text-caption text-slate-600 dark:text-slate-400">
                  {payload.subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <div className="modal-paper space-y-3 p-4">
            {(payload.documentNumber || payload.amountLabel) && (
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-dashed border-slate-200 pb-3 dark:border-white/10">
                <div>
                  <div className="text-2xs font-semibold uppercase tracking-wider text-slate-400">
                    Reference
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-slate-900 dark:text-white">
                    {payload.documentNumber || 'Recorded'}
                  </div>
                </div>
                {payload.amountLabel && (
                  <div className="text-right">
                    <div className="text-2xs font-semibold uppercase tracking-wider text-slate-400">
                      Amount
                    </div>
                    <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {payload.amountLabel}
                    </div>
                  </div>
                )}
              </div>
            )}

            {visibleDetails.length > 0 && (
              <dl className="space-y-2 text-body">
                {visibleDetails.map((item, idx) => (
                  <div key={`${item.label}-${idx}`} className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-caption text-slate-500 dark:text-slate-400">
                      {item.label}
                    </dt>
                    <dd
                      className={`text-right ${
                        item.mono ? 'font-mono text-xs tabular-nums' : 'text-caption'
                      } ${
                        item.emphasis
                          ? 'font-semibold text-slate-900 dark:text-white'
                          : 'font-medium text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>

        <footer className="modal-foot flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 px-[22px] py-3.5 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            {payload.sendPayload && (
              <button
                type="button"
                onClick={() => setSendOpen(true)}
                className="btn btn-secondary modal-btn-secondary"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send</span>
              </button>
            )}
            {payload.onPreview && (
              <button
                type="button"
                onClick={() => {
                  const fn = payload.onPreview;
                  onClose();
                  fn?.();
                }}
                className="btn btn-secondary modal-btn-secondary"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{payload.previewLabel || 'Preview'}</span>
              </button>
            )}
            {payload.onViewDetails && (
              <button
                type="button"
                onClick={() => {
                  const fn = payload.onViewDetails;
                  onClose();
                  fn?.();
                }}
                className="btn btn-secondary modal-btn-secondary"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{payload.viewDetailsLabel || 'Open Details'}</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn modal-btn-primary"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Done</span>
          </button>
        </footer>
      </ModalShell>

      {payload.sendPayload && (
        <SendDocumentModal
          open={sendOpen}
          onClose={() => {
            setSendOpen(false);
            onClose();
          }}
          document={payload.sendPayload}
        />
      )}
    </>
  );
};
