import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAccounting } from '../../context/AccountingContext';
import { formatCurrency } from '../../utils/currency';
import { commercialApi, ApiBill, ApiVendor } from '../../services/commercialApi';
import { accountingApi, ApiAccount } from '../../services/accountingApi';
import { CheckCircle2, DollarSign, FileText, Loader2 } from 'lucide-react';
import {
  InlineAlert,
  LoadingState,
  ModalHeader,
  ModalShell,
} from '../common/ui';

export const PayBillsModal: React.FC = () => {
  const { isPayBillsOpen, setIsPayBillsOpen, companyProfile, triggerShortcutNotice, showTransactionSuccess } = useAccounting();
  const baseCurrency = companyProfile.currency || 'K';

  const [bills, setBills] = useState<ApiBill[]>([]);
  const [vendors, setVendors] = useState<ApiVendor[]>([]);
  const [bankAccounts, setBankAccounts] = useState<ApiAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedVendorId, setSelectedVendorId] = useState<string>('');
  const [allocations, setAllocations] = useState<Record<string, { checked: boolean; amount: number }>>({});
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<'Check' | 'ACH' | 'Credit Card'>('Check');
  const idemRef = useRef('');

  useEffect(() => {
    if (!isPayBillsOpen) return;
    idemRef.current = `billpay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    setLoading(true);
    setError(null);
    setSelectedVendorId('');
    setAllocations({});
    Promise.all([
      commercialApi.listBills().catch(() => [] as ApiBill[]),
      commercialApi.listVendors().catch(() => [] as ApiVendor[]),
      accountingApi.listAccounts(true).catch(() => [] as ApiAccount[]),
    ]).then(([bs, vs, accts]) => {
      const unpaid = bs.filter(b => b.status !== 'voided' && (b.balanceDue || 0) > 0);
      setBills(unpaid);
      setVendors(vs);
      const banks = accts.filter(a => a.account_type === 'Bank' || a.account_type === 'OtherCurrentAsset');
      setBankAccounts(banks);
      if (banks.length) setSelectedBankId(String(banks[0].id));
      setLoading(false);
    }).catch(err => { setError(err?.message || 'Failed to load data'); setLoading(false); });
  }, [isPayBillsOpen]);

  const vendorBills = useMemo(
    () => bills.filter(b => String(b.vendorId) === selectedVendorId),
    [bills, selectedVendorId]
  );
  const selectedVendor = vendors.find(v => String(v.id) === selectedVendorId) || null;
  const selectedBank = bankAccounts.find(b => String(b.id) === selectedBankId) || null;
  const displayCurrency = vendorBills[0]?.currencyCode || baseCurrency;

  const totalAllocated = Object.values(allocations).reduce((s, a) => s + (a.checked ? Number(a.amount) || 0 : 0), 0);
  const checkedBills = vendorBills.filter(b => allocations[String(b.id)]?.checked);
  const checkedCount = checkedBills.length;

  const handleVendorChange = (id: string) => {
    setSelectedVendorId(id);
    setAllocations({});
  };
  const toggleBill = (b: ApiBill) => {
    const key = String(b.id);
    setAllocations(prev => {
      const cur = prev[key];
      if (cur?.checked) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: { checked: true, amount: Number(b.balanceDue || 0) } };
    });
  };
  const setAllocAmount = (billId: string | number, amount: number) =>
    setAllocations(prev => ({ ...prev, [String(billId)]: { checked: true, amount } }));
  const selectAll = () => {
    const next: Record<string, { checked: boolean; amount: number }> = {};
    for (const b of vendorBills) next[String(b.id)] = { checked: true, amount: Number(b.balanceDue || 0) };
    setAllocations(next);
  };
  const clearAll = () => setAllocations({});

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVendorId || totalAllocated <= 0 || checkedCount === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      await commercialApi.recordBillPayment({
        vendorId: Number(selectedVendorId),
        paymentDate,
        bankAccountId: selectedBankId ? Number(selectedBankId) : undefined,
        checkNumber: undefined,
        currencyCode: displayCurrency,
        exchangeRate: vendorBills[0]?.exchangeRate || 1,
        allocations: checkedBills.map(b => ({ billId: b.id, amount: String(allocations[String(b.id)].amount) })),
      }, idemRef.current);
      const amtLabel = formatCurrency(totalAllocated, displayCurrency);
      triggerShortcutNotice?.(`Disbursed ${amtLabel} to ${selectedVendor?.companyName || 'vendor'}`);
      showTransactionSuccess?.({
        title: 'Bill Payment Disbursed Successfully',
        subtitle: 'Applied to selected supplier bills and posted to General Ledger.',
        documentType: 'Bill Payment',
        documentNumber: `BP-${paymentDate}`,
        amountLabel: amtLabel,
        statusLabel: 'Paid',
        details: [
          { label: 'Supplier', value: selectedVendor?.companyName || '—', emphasis: true },
          { label: 'Payment Date', value: paymentDate, mono: true },
          { label: 'Bills Paid', value: `${checkedBills.length} bill${checkedBills.length === 1 ? '' : 's'}` },
        ],
      });
      setIsPayBillsOpen(false);
    } catch (err: any) {
      setError(err?.message || 'Bill payment failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell open={isPayBillsOpen} onClose={() => setIsPayBillsOpen(false)} titleId="pay-bills-title" size="4xl">
      <ModalHeader
        title="Pay Bills"
        subtitle="Select a vendor and allocate payment across open supplier bills"
        icon={<DollarSign className="h-4 w-4" />}
        tone="brand"
        titleId="pay-bills-title"
        onClose={() => setIsPayBillsOpen(false)}
      />
      <form id="pay-bills-form" onSubmit={handlePay} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {error && (
            <div className="mb-4">
              <InlineAlert tone="error" onDismiss={() => setError(null)}>{error}</InlineAlert>
            </div>
          )}

          {loading ? (
            <LoadingState label="Loading unpaid vendor bills…" rows={3} />
          ) : bills.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-14 text-center dark:border-white/10 dark:bg-white/[0.02]">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="text-body font-semibold text-slate-800 dark:text-slate-100">No open vendor bills</div>
              <p className="mt-1 max-w-sm text-caption text-slate-500 dark:text-slate-400">All supplier bills are paid in full.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
              {/* Left form + open bills */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pay-bills-vendor" className="app-label">Vendor *</label>
                    <select
                      id="pay-bills-vendor"
                      value={selectedVendorId}
                      onChange={e => handleVendorChange(e.target.value)}
                      className="app-input"
                      required
                    >
                      <option value="">-- Select a vendor --</option>
                      {vendors.map(v => (
                        <option key={v.id} value={v.id}>
                          {v.companyName || v.name} ({bills.filter(b => String(b.vendorId) === String(v.id)).length} open)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pay-bills-account" className="app-label">Payment Account *</label>
                    <select
                      id="pay-bills-account"
                      value={selectedBankId}
                      onChange={e => setSelectedBankId(e.target.value)}
                      className="app-input"
                      required
                    >
                      {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
                  <div>
                    <label htmlFor="pay-bills-date" className="app-label">Payment Date *</label>
                    <input
                      id="pay-bills-date"
                      type="date"
                      value={paymentDate}
                      onChange={e => setPaymentDate(e.target.value)}
                      className="app-input-mono"
                      required
                    />
                  </div>
                  <div>
                    <span className="app-label">Payment Method</span>
                    <div className="mt-1 grid grid-cols-3 gap-1.5">
                      {(['Check', 'ACH', 'Credit Card'] as const).map(method => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPaymentMethod(method)}
                          className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                            paymentMethod === method
                              ? 'bg-brand-600 text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.1]'
                          }`}
                        >
                          {method === 'ACH' ? 'ACH / Transfer' : method}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="modal-section-title !mb-0">
                      Open Bills {selectedVendor ? `— ${selectedVendor.companyName || selectedVendor.name}` : ''}
                    </span>
                    {vendorBills.length > 0 && (
                      <div className="flex gap-3 text-2xs font-semibold">
                        <button type="button" onClick={selectAll} className="text-brand-600 hover:underline dark:text-brand-400">
                          Select all
                        </button>
                        <button type="button" onClick={clearAll} className="text-slate-500 hover:underline">
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {!selectedVendorId && (
                    <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-body text-slate-500 dark:border-white/10 dark:text-slate-400">
                      Select a vendor above to load their open bills.
                    </div>
                  )}
                  {selectedVendorId && vendorBills.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-body text-slate-500 dark:border-white/10 dark:text-slate-400">
                      This vendor has no open bills.
                    </div>
                  )}
                  <div className="space-y-2">
                    {vendorBills.map(b => {
                      const a = allocations[String(b.id)];
                      return (
                        <div
                          key={b.id}
                          className={`flex items-center gap-3 rounded-xl border p-3 transition ${
                            a?.checked
                              ? 'border-brand-400 bg-brand-50/40 dark:border-brand-500/40 dark:bg-brand-500/10'
                              : 'border-slate-200 bg-white dark:border-white/10 dark:bg-white/[0.02]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={!!a?.checked}
                            onChange={() => toggleBill(b)}
                            className="h-4 w-4 shrink-0 accent-brand-600"
                            aria-label={`Pay bill ${b.billNumber}`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-body font-semibold text-slate-900 dark:text-slate-100">
                                {b.billNumber}
                              </span>
                              <span className="text-2xs text-slate-500 dark:text-slate-400">Due {b.dueDate}</span>
                            </div>
                            <div className="text-2xs text-slate-500 dark:text-slate-400">
                              Balance {formatCurrency(Number(b.balanceDue || 0), displayCurrency)}
                            </div>
                          </div>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={a?.amount ?? b.balanceDue ?? 0}
                            disabled={!a?.checked}
                            onChange={e => setAllocAmount(String(b.id), parseFloat(e.target.value) || 0)}
                            className="app-input-mono w-32 text-right disabled:opacity-50"
                            aria-label={`Amount for bill ${b.billNumber}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right live preview card */}
              <aside className="modal-paper h-fit space-y-3 p-4 lg:sticky lg:top-0">
                <div className="modal-section-title">Disbursement Preview</div>

                <div className="space-y-1.5 text-caption">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Vendor</span>
                    <span className="truncate font-semibold text-slate-900 dark:text-white">
                      {selectedVendor ? (selectedVendor.companyName || selectedVendor.name) : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Account</span>
                    <span className="truncate font-mono text-2xs text-slate-700 dark:text-slate-200">
                      {selectedBank ? `${selectedBank.code} ${selectedBank.name}` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Method</span>
                    <span className="font-medium text-slate-700 dark:text-slate-200">{paymentMethod}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Date</span>
                    <span className="font-mono text-2xs text-slate-700 dark:text-slate-200">{paymentDate}</span>
                  </div>
                </div>

                {checkedBills.length > 0 && (
                  <div className="space-y-1 border-t border-dashed border-slate-200 pt-2.5 text-2xs dark:border-white/10">
                    {checkedBills.map(b => (
                      <div key={b.id} className="flex items-center justify-between gap-2 font-mono">
                        <span className="truncate text-slate-600 dark:text-slate-300">{b.billNumber}</span>
                        <span className="tabular-nums text-slate-900 dark:text-white">
                          {formatCurrency(Number(allocations[String(b.id)]?.amount || 0), displayCurrency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-slate-200 pt-3 dark:border-white/10">
                  <div className="flex items-center justify-between text-caption text-slate-500 dark:text-slate-400">
                    <span>Bills selected</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">{checkedCount}</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Total disburse
                    </span>
                    <span className="font-mono text-lg font-bold tabular-nums text-brand-700 dark:text-brand-400">
                      {formatCurrency(totalAllocated, displayCurrency)}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-2xs text-slate-600 dark:bg-white/[0.04] dark:text-slate-300">
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>Posts AP debit and bank credit immediately upon confirmation.</span>
                </div>
              </aside>
            </div>
          )}
        </div>

        <footer className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-[22px] py-3.5 dark:border-white/10">
          <span className="modal-status">
            {checkedCount > 0
              ? `${checkedCount} bill${checkedCount === 1 ? '' : 's'} selected · ${formatCurrency(totalAllocated, displayCurrency)}`
              : 'Select at least one open bill'}
          </span>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => setIsPayBillsOpen(false)} className="btn btn-secondary modal-btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              form="pay-bills-form"
              disabled={checkedCount === 0 || submitting}
              className="btn modal-btn-primary"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? 'Processing…' : `Pay ${checkedCount} bill${checkedCount === 1 ? '' : 's'}`}
            </button>
          </div>
        </footer>
      </form>
    </ModalShell>
  );
};

export default PayBillsModal;