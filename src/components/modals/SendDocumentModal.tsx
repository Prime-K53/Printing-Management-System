import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  Mail,
  MessageSquare,
  Send,
  Smartphone,
} from 'lucide-react';
import { ModalHeader, ModalShell } from '../common/ui';
import { commsApi } from '../../services/v2Api';
import { useAccounting } from '../../context/AccountingContext';

export type SendChannel = 'email' | 'whatsapp' | 'sms';

export interface SendDocumentPayload {
  documentType: string;
  documentNumber: string;
  title?: string;
  recipientName?: string;
  recipientEmail?: string;
  recipientPhone?: string;
  amountLabel?: string;
  statusLabel?: string;
  dateLabel?: string;
  summaryText?: string;
  /** Optional custom server-side dispatch callback (e.g. quote status -> sent). */
  onCustomSend?: (args: {
    channel: SendChannel;
    recipient: string;
    subject: string;
    body: string;
  }) => Promise<void>;
}

const CHANNEL_OPTIONS: { id: SendChannel; label: string; icon: React.ReactNode }[] = [
  { id: 'email', label: 'Email', icon: <Mail className="h-3.5 w-3.5" /> },
  { id: 'whatsapp', label: 'WhatsApp', icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { id: 'sms', label: 'SMS', icon: <Smartphone className="h-3.5 w-3.5" /> },
];

export const SendDocumentModal: React.FC<{
  open: boolean;
  onClose: () => void;
  document: SendDocumentPayload | null;
  onSent?: (channel: SendChannel, recipient: string) => void;
}> = ({ open, onClose, document: doc, onSent }) => {
  const { companyProfile, triggerShortcutNotice } = useAccounting();
  const [channel, setChannel] = useState<SendChannel>('email');
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !doc) return;
    const defaultChannel: SendChannel = doc.recipientEmail
      ? 'email'
      : doc.recipientPhone
        ? 'whatsapp'
        : 'email';
    setChannel(defaultChannel);
    setRecipient(
      defaultChannel === 'email'
        ? doc.recipientEmail || ''
        : doc.recipientPhone || ''
    );
    const companyName = companyProfile.name || 'Prime Printing';
    setSubject(`${doc.documentType} ${doc.documentNumber} — ${companyName}`);
    const greeting = doc.recipientName ? `Hello ${doc.recipientName},` : 'Hello,';
    const parts = [
      greeting,
      '',
      `Please find details for ${doc.documentType} ${doc.documentNumber}${doc.title ? ` (${doc.title})` : ''}.`,
      doc.dateLabel ? `Date: ${doc.dateLabel}` : null,
      doc.amountLabel ? `Amount: ${doc.amountLabel}` : null,
      doc.statusLabel ? `Status: ${doc.statusLabel}` : null,
      doc.summaryText ? `\n${doc.summaryText}` : null,
      '',
      `Regards,\n${companyName}`,
    ].filter((line): line is string => line !== null);
    setBody(parts.join('\n'));
    setError(null);
    setCopied(false);
  }, [open, doc, companyProfile.name]);

  if (!open || !doc) return null;

  const switchChannel = (next: SendChannel) => {
    setChannel(next);
    setError(null);
    if (next === 'email') {
      setRecipient(doc.recipientEmail || '');
    } else {
      setRecipient(doc.recipientPhone || '');
    }
  };

  const canSend = recipient.trim().length > 0 && body.trim().length > 0 && !sending;

  const handleCopy = async () => {
    try {
      const full = channel === 'email' ? `Subject: ${subject}\n\n${body}` : body;
      await navigator.clipboard.writeText(full);
      setCopied(true);
      triggerShortcutNotice?.('Document message copied to clipboard');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      triggerShortcutNotice?.('Unable to copy to clipboard', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      if (doc.onCustomSend) {
        await doc.onCustomSend({
          channel,
          recipient: recipient.trim(),
          subject: subject.trim(),
          body: body.trim(),
        });
      } else {
        const messageText =
          channel === 'email' && subject.trim()
            ? `[${subject.trim()}]\n\n${body.trim()}`
            : body.trim();
        await commsApi.send({
          channel,
          recipient: recipient.trim(),
          body: messageText,
        });
      }
      triggerShortcutNotice?.(
        `${doc.documentType} ${doc.documentNumber} dispatched via ${channel.toUpperCase()} to ${recipient.trim()}`
      );
      onSent?.(channel, recipient.trim());
      onClose();
    } catch (err: any) {
      setError(
        err?.message ||
          'Message dispatch requires configured communications permissions or provider. You can copy the message below.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      size="3xl"
      titleId="send-document-modal-title"
      className="!max-w-[820px]"
    >
      <ModalHeader
        title={`Send ${doc.documentType}`}
        subtitle={`${doc.documentNumber}${doc.recipientName ? ` · ${doc.recipientName}` : ''}`}
        icon={<Send className="h-4 w-4" />}
        onClose={onClose}
        titleId="send-document-modal-title"
      />

      <form id="send-document-form" onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_272px]">
            <div className="space-y-3">
              <div>
                <label className="app-label">Delivery channel</label>
                <div className="flex flex-wrap gap-1.5">
                  {CHANNEL_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => switchChannel(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-caption font-semibold transition-colors ${
                        channel === opt.id
                          ? 'bg-brand-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-300'
                      }`}
                    >
                      {opt.icon}
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="app-label">
                  {channel === 'email' ? 'Recipient email address' : 'Recipient phone number'}
                </label>
                <input
                  type={channel === 'email' ? 'email' : 'tel'}
                  value={recipient}
                  onChange={e => setRecipient(e.target.value)}
                  placeholder={
                    channel === 'email' ? 'accounts@customer.com' : '+265 999 000 000'
                  }
                  className="app-input"
                  required
                />
              </div>

              {channel === 'email' && (
                <div>
                  <label className="app-label">Subject</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    className="app-input"
                    required
                  />
                </div>
              )}

              <div>
                <label className="app-label">Message</label>
                <textarea
                  value={body}
                  onChange={e => setBody(e.target.value)}
                  rows={7}
                  className="app-input"
                  required
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-2xs text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="modal-paper space-y-2 p-3.5 text-caption lg:sticky lg:top-0 lg:self-start">
              <div className="modal-section-title">
                <span>Dispatch preview</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Document</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {doc.documentNumber}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Type</span>
                <span className="text-slate-700 dark:text-slate-200">{doc.documentType}</span>
              </div>
              {doc.recipientName && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Party</span>
                  <span className="truncate text-right text-slate-700 dark:text-slate-200">
                    {doc.recipientName}
                  </span>
                </div>
              )}
              {doc.dateLabel && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Date</span>
                  <span className="font-mono text-slate-700 dark:text-slate-200">
                    {doc.dateLabel}
                  </span>
                </div>
              )}
              {doc.statusLabel && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Status</span>
                  <span className="capitalize text-slate-700 dark:text-slate-200">
                    {doc.statusLabel}
                  </span>
                </div>
              )}
              {doc.amountLabel && (
                <div className="flex justify-between gap-2 border-t border-slate-200 pt-2 font-semibold dark:border-white/[0.08]">
                  <span className="text-slate-600 dark:text-slate-300">Amount</span>
                  <span className="font-mono text-brand-600 dark:text-brand-400">
                    {doc.amountLabel}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2 text-2xs">
                <span className="text-slate-500 dark:text-slate-400">Channel</span>
                <span className="font-semibold uppercase text-slate-700 dark:text-slate-200">
                  {channel}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-2xs">
                <span className="text-slate-500 dark:text-slate-400">Characters</span>
                <span className="font-mono text-slate-700 dark:text-slate-200">
                  {body.length.toLocaleString()}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="btn btn-secondary mt-2 w-full justify-center text-2xs"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied message' : 'Copy message text'}
              </button>

              <p className="flex items-start gap-1.5 pt-1 text-2xs text-slate-500 dark:text-slate-400">
                <FileText className="mt-0.5 h-3 w-3 shrink-0" />
                Sent messages are logged in the company Communications log with full audit history.
              </p>
            </div>
          </div>
        </div>

        <footer className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-[22px] py-3.5 dark:border-white/10">
          <span className="modal-status">
            {channel.toUpperCase()} · {recipient.trim() || 'No recipient entered'}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary modal-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="send-document-form"
              disabled={!canSend}
              className="btn modal-btn-primary"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? 'Sending…' : `Send via ${channel === 'email' ? 'Email' : channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}`}
            </button>
          </div>
        </footer>
      </form>
    </ModalShell>
  );
};

export default SendDocumentModal;
