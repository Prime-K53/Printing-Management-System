import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccounting } from '../../context/AccountingContext';
import { useAuth } from '../../context/AuthContext';
import { ACCOUNTING_UPDATED_EVENT, accountingApi, ApiAccount } from '../../services/accountingApi';
import { ApiBill, ApiPurchaseOrder, ApiVendor, commercialApi } from '../../services/commercialApi';
import { printingApi, type ApiPrintingJob } from '../../services/printingApi';
import { useFxRates } from '../../hooks/useFxRates';
import { Pagination, pageSlice } from '../common/Pagination';
import { FinancialDataNotice } from '../common/FinancialDataNotice';
import { resolveFinancialFigureState } from '../common/financialDataState';
import { formatCurrency } from '../../utils/currency';
import { confirmActionModal } from '../../design-system';
import {
  OPEN_BILL_EVENT,
  consumePendingBillTarget,
  openBillRecord,
  type BillOpenTarget,
} from '../../services/recordNavigation';
import { RecordNumberLink } from '../common/RecordNumberLink';
import {
  Button,
  FormField,
  InlineAlert,
  MetricTile,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalShell,
  PageHeader,
  PageShell,
  Tabs,
} from '../common/ui';
import { AdvancedActionsMenu } from '../actions/AdvancedActionsMenu';
import { resolveActions } from '../../actions/evaluateActions';
import type {
  ActionEligibilityContext,
  AdvancedActionDefinition,
  ResolvedAdvancedAction,
} from '../../actions/types';
import {
  TransactionDetailDrawer,
  TransactionActionMenu,
  TransactionContextMenu,
  TransactionSelectionProvider,
  useTransactionSelection,
  TransactionAuditTimeline,
  useTransactionAudit,
  createTransactionRef,
  type DetailSection,
} from '../../transaction-interaction';
import { ThreeWayMatchInspectionModal } from '../modals/ThreeWayMatchInspectionModal';
import { BatchPaymentRunModal } from '../modals/BatchPaymentRunModal';
import { PurchaseOrderDetailsWorkspace } from '../documents/PurchaseOrderDetailsWorkspace';
import { BillDetailsWorkspace } from '../documents/BillDetailsWorkspace';
import {
  GoodsReceiptDetailsWorkspace,
  RequisitionDetailsWorkspace,
  SupplierPaymentDetailsWorkspace,
  VendorCreditDetailsWorkspace,
} from '../documents/ProcurementSubWorkspaces';
import {
  Receipt,
  Plus,
  Search,
  Clock,
  Building2,
  DollarSign,
  Copy,
  X,
  Ban,
  Banknote,
  PackageCheck,
  FilePlus,
  AlertTriangle,
  Loader2,
  ClipboardList,
  Package,
  ArrowRight,
  CheckCircle2,
  FileText,
  Trash2,
  Download,
  Eye,
  BookOpen,
  Layers,
} from 'lucide-react';

type PurchasingTab =
  | 'bills'
  | 'purchaseOrders'
  | 'requisitions'
  | 'goodsReceipts'
  | 'payments'
  | 'vendorCredits';

interface BillsTableProps<TRow extends { id: number }> {
  rows: TRow[];
  colSpan: number;
  emptyMessage: string;
  renderHeader: () => React.ReactNode;
  renderCells: (row: TRow) => React.ReactNode;
  onRowClick: (row: TRow) => void;
  onRowContextMenu: (row: TRow, point: { x: number; y: number }) => void;
  selectedId: number | null;
  highlightedId?: number | null;
  recordIdPrefix?: string;
  footer?: React.ReactNode;
  notify: (message: string, tone?: 'success' | 'error' | 'warning' | 'info') => void;
  exportName: string;
  exportRows: (rows: TRow[]) => any[][];
  exportHeader: string[];
}

function BillsTableInner<TRow extends { id: number }>({
  rows,
  colSpan,
  emptyMessage,
  renderHeader,
  renderCells,
  onRowClick,
  onRowContextMenu,
  selectedId,
  highlightedId = null,
  recordIdPrefix = 'bill',
  footer,
  notify,
  exportName,
  exportRows,
  exportHeader,
}: BillsTableProps<TRow>) {
  const selection = useTransactionSelection();
  useEffect(() => {
    selection.setOrderedIds(rows.map((r) => r.id));
  }, [rows, selection]);
  const selectedRows = rows.filter((r) => selection.isSelected(r.id));
  const allSelected = rows.length > 0 && rows.every((r) => selection.isSelected(r.id));

  const exportSelected = () => {
    const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = exportRows(selectedRows).map((r) => r.map(cell).join(','));
    const blob = new Blob([[exportHeader.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportName;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${selectedRows.length} record(s)`);
  };

  return (
    <>
      {selectedRows.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={exportSelected}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-2xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export selected ({selectedRows.length})
          </button>
        </div>
      )}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase font-bold text-2xs border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-3 py-3 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all rows"
                    checked={allSelected}
                    onChange={() => (allSelected ? selection.clear() : selection.selectAll(rows.map((r) => r.id)))}
                  />
                </th>
                {renderHeader()}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={colSpan + 1} className="px-4 py-10 text-center text-slate-500 font-sans">
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const isSelected = selection.isSelected(row.id);
                  const isHighlighted = highlightedId === row.id;
                  return (
                    <tr
                      key={row.id}
                      data-record-id={`${recordIdPrefix}-${row.id}`}
                      data-highlighted={isHighlighted ? 'true' : undefined}
                      onClick={() => onRowClick(row)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onRowContextMenu(row, { x: e.clientX, y: e.clientY });
                      }}
                      className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-850/50 ${
                        isHighlighted
                          ? 'bg-brand-50/95 dark:bg-brand-900/35 ring-2 ring-inset ring-brand-500/80 dark:ring-brand-400/80'
                          : isSelected
                          ? 'bg-blue-50/70 dark:bg-blue-900/20'
                          : selectedId === row.id
                          ? 'bg-blue-50/70 dark:bg-blue-900/20 ring-1 ring-inset ring-blue-200 dark:ring-blue-800'
                          : ''
                      }`}
                    >
                      <td className="px-3 py-3 align-top" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select row ${row.id}`}
                          checked={isSelected}
                          onChange={(e) => selection.toggle(row.id, { shiftKey: (e.nativeEvent as MouseEvent).shiftKey })}
                        />
                      </td>
                      {renderCells(row)}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {footer}
      </div>
    </>
  );
}

export const BillsTable: React.FC<BillsTableProps<any>> = (props) => (
  <TransactionSelectionProvider>
    <BillsTableInner {...props} />
  </TransactionSelectionProvider>
);

function buildBillSections(bill: ApiBill, currency: string): DetailSection[] {
  return [
    {
      key: 'bill',
      title: 'Bill',
      fields: [
        { label: 'Bill #', value: bill.billNumber, mono: true },
        { label: 'Vendor', value: bill.vendorName },
        { label: 'Bill date', value: bill.billDate, mono: true },
        { label: 'Due date', value: bill.dueDate, mono: true },
        { label: 'Status', value: bill.status },
        { label: 'Match', value: bill.matchStatus || '—' },
        { label: 'Payment hold', value: bill.paymentHold ? 'Yes' : 'No' },
        { label: 'Currency', value: bill.currencyCode || currency },
      ],
    },
    {
      key: 'amounts',
      title: 'Amounts',
      fields: [
        { label: 'Total', value: formatCurrency(bill.total, currency), mono: true },
        { label: 'Paid', value: formatCurrency(bill.amountPaid, currency), mono: true, tone: 'emerald' },
        { label: 'Balance due', value: formatCurrency(bill.balanceDue, currency), mono: true, tone: 'rose' },
      ],
    },
  ];
}

function buildBillPaymentSections(bp: any, currency: string): DetailSection[] {
  return [
    {
      key: 'bp',
      title: 'Supplier payment',
      fields: [
        { label: 'Payment #', value: bp.paymentNumber, mono: true },
        { label: 'Vendor', value: bp.vendorName },
        { label: 'Date', value: bp.paymentDate, mono: true },
        { label: 'Check / ref', value: bp.checkNumber || 'EFT', mono: true },
        { label: 'Bank account', value: bp.bankAccountName },
        { label: 'Amount', value: formatCurrency(bp.amount, currency), mono: true, tone: 'emerald' },
        { label: 'Status', value: bp.isVoided ? 'Voided' : 'Posted' },
      ],
    },
  ];
}

export const BillsView: React.FC = () => {
  const { companyProfile, triggerShortcutNotice, showTransactionSuccess, activeFinancialYear, setActiveFinancialYearId } = useAccounting();
  const { activeCompany, hasPermission, authenticated, permissions } = useAuth();
  const currency = companyProfile.currency || 'K';
  const canWrite = hasPermission('bills:write');
  const [detailBill, setDetailBill] = useState<ApiBill | null>(null);
  const [detailBillPayment, setDetailBillPayment] = useState<any | null>(null);
  const [detailPo, setDetailPo] = useState<any | null>(null);
  const [poOpenId, setPoOpenId] = useState<number | null>(null);
  const [poWorkspace, setPoWorkspace] = useState<any | null>(null);
  const [poWorkspaceLoading, setPoWorkspaceLoading] = useState(false);
  const [poWorkspaceError, setPoWorkspaceError] = useState<string | null>(null);
  const poClickGuardRef = React.useRef<{ id: number; at: number } | null>(null);

  const openPoWorkspace = useCallback(async (poId: number, force = false) => {
    const now = Date.now();
    if (
      !force &&
      poClickGuardRef.current &&
      poClickGuardRef.current.id === poId &&
      now - poClickGuardRef.current.at < 450
    ) {
      return;
    }
    poClickGuardRef.current = { id: poId, at: now };
    setPoOpenId(poId);
    setPoWorkspaceLoading(true);
    setPoWorkspaceError(null);
    try {
      const ws = await commercialApi.getPurchaseOrderWorkspace(poId);
      setPoWorkspace(ws);
    } catch (err: any) {
      setPoWorkspaceError(err?.message || 'Failed to load purchase order workspace');
    } finally {
      setPoWorkspaceLoading(false);
    }
  }, []);

  type ProcDocKind = 'bill' | 'grn' | 'payment' | 'requisition' | 'vendorCredit';
  const [procWs, setProcWs] = useState<{ kind: ProcDocKind; id: number } | null>(null);
  const [procWsData, setProcWsData] = useState<any | null>(null);
  const [procWsLoading, setProcWsLoading] = useState(false);
  const [procWsError, setProcWsError] = useState<string | null>(null);
  const procClickGuardRef = React.useRef<{ key: string; at: number } | null>(null);

  const openProcWorkspace = useCallback(async (kind: ProcDocKind, id: number, force = false) => {
    const key = `${kind}:${id}`;
    const now = Date.now();
    if (
      !force &&
      procClickGuardRef.current &&
      procClickGuardRef.current.key === key &&
      now - procClickGuardRef.current.at < 450
    ) {
      return;
    }
    procClickGuardRef.current = { key, at: now };
    setPoOpenId(null);
    setProcWs({ kind, id });
    setProcWsLoading(true);
    setProcWsError(null);
    try {
      const ws =
        kind === 'bill'
          ? await commercialApi.getBillWorkspace(id)
          : kind === 'grn'
          ? await commercialApi.getGoodsReceiptWorkspace(id)
          : kind === 'payment'
          ? await commercialApi.getBillPaymentWorkspace(id)
          : kind === 'requisition'
          ? await commercialApi.getPurchaseRequisitionWorkspace(id)
          : await commercialApi.getVendorCreditWorkspace(id);
      setProcWsData(ws);
    } catch (err: any) {
      setProcWsError(err?.message || 'Failed to load document workspace');
    } finally {
      setProcWsLoading(false);
    }
  }, []);

  const closeProcWorkspace = useCallback(() => {
    setProcWs(null);
    setProcWsData(null);
    setProcWsError(null);
  }, []);
  const [highlightedBillId, setHighlightedBillId] = useState<number | null>(null);
  const [highlightedPoId, setHighlightedPoId] = useState<number | null>(null);
  const [highlightedBillPaymentId, setHighlightedBillPaymentId] = useState<number | null>(null);
  const [highlightedVcId, setHighlightedVcId] = useState<number | null>(null);
  const pendingBillTargetRef = React.useRef<BillOpenTarget | null>(null);
  const [billContextMenu, setBillContextMenu] = useState<{
    point: { x: number; y: number };
    kind: 'bill' | 'billPayment';
    record: any;
    resolved: ResolvedAdvancedAction<any>[];
    ctx: ActionEligibilityContext<any>;
  } | null>(null);
  const { options: fxOptions, baseCurrency, rateFor: fxRateFor } = useFxRates();

  const [activeTab, setActiveTab] = useState<PurchasingTab>('bills');
  const [billFilter, setBillFilter] = useState<'open' | 'all' | 'paid' | 'voided'>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [bills, setBills] = useState<ApiBill[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<ApiPurchaseOrder[]>([]);
  const [billPayments, setBillPayments] = useState<any[]>([]);
  const [vendorCredits, setVendorCredits] = useState<any[]>([]);
  const [requisitions, setRequisitions] = useState<any[]>([]);
  const [goodsReceipts, setGoodsReceipts] = useState<any[]>([]);
  const [printingJobs, setPrintingJobs] = useState<ApiPrintingJob[]>([]);
  const [shortfallJobId, setShortfallJobId] = useState<number | ''>('');
  const [vendors, setVendors] = useState<ApiVendor[]>([]);
  const [inventoryItems, setInventoryItems] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<ApiAccount[]>([]);

  // Enter Bill Modal
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [billVendorId, setBillVendorId] = useState<number>(0);
  const [billNumberInput, setBillNumberInput] = useState('');
  const [billNumberPreview, setBillNumberPreview] = useState('');
  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [billCurrency, setBillCurrency] = useState('MWK');
  const [billFxRate, setBillFxRate] = useState('1');
  const [billMemo, setBillMemo] = useState('');
  const [billLines, setBillLines] = useState<
    Array<{ itemId: string; accountId: number; description: string; quantity: string; unitCost: string; useTaxRate: string }>
  >([{ itemId: '', accountId: 0, description: '', quantity: '1', unitCost: '0', useTaxRate: '0' }]);

  // Purchase Order Modal
  const [isPoModalOpen, setIsPoModalOpen] = useState(false);
  const [poVendorId, setPoVendorId] = useState<number>(0);
  const [poDate, setPoDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [poNotes, setPoNotes] = useState('');
  const [poLines, setPoLines] = useState<
    Array<{ itemId: string; description: string; quantity: string; rate: string }>
  >([{ itemId: '', description: 'Printing Raw Stock Order', quantity: '10', rate: '120' }]);

  // Pay Bill Modal
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payVendorId, setPayVendorId] = useState<number>(0);
  const [payBankAcctId, setPayBankAcctId] = useState<number>(0);
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payCheckNum, setPayCheckNum] = useState('');
  const [payCurrency, setPayCurrency] = useState('MWK');
  const [payFxRate, setPayFxRate] = useState('1');
  const [payAllocs, setPayAllocs] = useState<Record<number, string>>({});

  // Purchase Requisition Modal
  const [isReqModalOpen, setIsReqModalOpen] = useState(false);
  const [reqVendorId, setReqVendorId] = useState<number>(0);
  const [reqItemId, setReqItemId] = useState('');
  const [reqDesc, setReqDesc] = useState('Raw material replenishment');
  const [reqQty, setReqQty] = useState('10');
  const [reqCost, setReqCost] = useState('0');
  const [reqNeededBy, setReqNeededBy] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [convertTarget, setConvertTarget] = useState<any | null>(null);
  const [convertVendorId, setConvertVendorId] = useState<number>(0);

  // Goods Receipt Modal
  const [isGrModalOpen, setIsGrModalOpen] = useState(false);
  const [grPoId, setGrPoId] = useState<number>(0);
  const [grNotes, setGrNotes] = useState('');

  // Vendor Credit Modals
  const [isVcModalOpen, setIsVcModalOpen] = useState(false);
  const [vcVendorId, setVcVendorId] = useState<number>(0);
  const [vcDesc, setVcDesc] = useState('Damaged stock return credit');
  const [vcAmount, setVcAmount] = useState('0');
  const [applyVcTarget, setApplyVcTarget] = useState<any | null>(null);
  const [applyVcBillId, setApplyVcBillId] = useState<number>(0);
  const [applyVcAmt, setApplyVcAmt] = useState('');

  const [matchModalBill, setMatchModalBill] = useState<ApiBill | null>(null);
  const [isBatchPayModalOpen, setIsBatchPayModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [bList, poList, bpList, vcList, vList, invList, acctList, reqList, grList, jobList] = await Promise.all([
        commercialApi.listBills(),
        commercialApi.listPurchaseOrders(),
        commercialApi.listBillPayments(),
        commercialApi.listVendorCredits(),
        commercialApi.listVendors(),
        commercialApi.listInventory(),
        accountingApi.listAccounts(),
        commercialApi.listRequisitions().catch(() => []),
        commercialApi.listGoodsReceipts().catch(() => []),
        printingApi.listJobs().catch(() => []),
      ]);
      setBills(bList);
      setPurchaseOrders(poList);
      setBillPayments(bpList);
      setVendorCredits(vcList);
      setRequisitions(reqList);
      setGoodsReceipts(grList);
      setPrintingJobs(jobList);
      setVendors(vList);
      setInventoryItems(invList);
      setAccounts(acctList);

      if (vList.length > 0 && !billVendorId) {
        setBillVendorId(vList[0].id);
        setPoVendorId(vList[0].id);
        setPayVendorId(vList[0].id);
        setVcVendorId(vList[0].id);
        setReqVendorId(vList[0].id);
        setConvertVendorId(vList[0].id);
      }
      const bankAccts = acctList.filter(a => a.account_type === 'Bank' && a.is_active);
      if (bankAccts.length > 0 && !payBankAcctId) {
        setPayBankAcctId(bankAccts[0].id);
      }
      const expAcct = acctList.find(a => (a.account_type === 'Expense' || a.account_type === 'CostOfGoodsSold') && a.is_active);
      if (expAcct) {
        setBillLines(prev => prev.map(l => (l.accountId === 0 ? { ...l, accountId: expAcct.id } : l)));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load purchasing ledger');
    } finally {
      setLoading(false);
    }
  }, [activeCompany?.id, billVendorId, payBankAcctId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const handler = () => loadData();
    window.addEventListener(ACCOUNTING_UPDATED_EVENT, handler);
    return () => window.removeEventListener(ACCOUNTING_UPDATED_EVENT, handler);
  }, [loadData]);

  useEffect(() => {
    if (!isBillModalOpen) return;
    let cancelled = false;
    commercialApi
      .getNextNumber('bill')
      .then((res) => {
        if (!cancelled) setBillNumberPreview(res || '');
      })
      .catch(() => {
        if (!cancelled) setBillNumberPreview('');
      });
    return () => {
      cancelled = true;
    };
  }, [isBillModalOpen]);

  const scrollBillRowIntoView = useCallback((selector: string) => {
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        document.querySelector<HTMLElement>(selector)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    });
  }, []);

  const applyBillOpenTarget = useCallback(
    (target: BillOpenTarget | null): boolean => {
      if (!target) return false;
      if (target.tab === 'purchaseOrders' || target.poId || target.poNumber) {
        const po = purchaseOrders.find(
          (p) =>
            (target.poId != null && p.id === target.poId) ||
            (target.poNumber && String(p.poNumber).trim().toUpperCase() === String(target.poNumber).trim().toUpperCase())
        );
        if (!po) return false;
        setActiveTab('purchaseOrders');
        setSearchQuery('');
        setHighlightedBillId(null);
        setHighlightedBillPaymentId(null);
        setHighlightedVcId(null);
        setHighlightedPoId(po.id);
        scrollBillRowIntoView(`tr[data-record-id="po-${po.id}"]`);
        return true;
      }
      if (target.tab === 'billPayments' || target.paymentId || target.paymentNumber) {
        const bp = billPayments.find(
          (p) =>
            (target.paymentId != null && p.id === target.paymentId) ||
            (target.paymentNumber &&
              String(p.paymentNumber).trim().toUpperCase() === String(target.paymentNumber).trim().toUpperCase())
        );
        if (!bp) return false;
        setActiveTab('payments');
        setSearchQuery('');
        setHighlightedBillId(null);
        setHighlightedPoId(null);
        setHighlightedVcId(null);
        setHighlightedBillPaymentId(bp.id);
        scrollBillRowIntoView(`tr[data-record-id="bill-payment-${bp.id}"]`);
        return true;
      }
      if (target.tab === 'vendorCredits' || target.vendorCreditId || target.creditNumber) {
        const vc = vendorCredits.find(
          (v) =>
            (target.vendorCreditId != null && v.id === target.vendorCreditId) ||
            (target.creditNumber &&
              String(v.creditNumber).trim().toUpperCase() === String(target.creditNumber).trim().toUpperCase())
        );
        if (!vc) return false;
        setActiveTab('vendorCredits');
        setSearchQuery('');
        setHighlightedBillId(null);
        setHighlightedPoId(null);
        setHighlightedBillPaymentId(null);
        setHighlightedVcId(vc.id);
        scrollBillRowIntoView(`tr[data-record-id="vc-${vc.id}"]`);
        return true;
      }
      const bill = bills.find(
        (b) =>
          (target.billId != null && b.id === target.billId) ||
          (target.billNumber && String(b.billNumber).trim().toUpperCase() === String(target.billNumber).trim().toUpperCase())
      );
      if (!bill) return false;
      setActiveTab('bills');
      setSearchQuery('');
      setBillFilter('all');
      if (
        activeFinancialYear &&
        (bill.billDate < activeFinancialYear.startDate || bill.billDate > activeFinancialYear.endDate)
      ) {
        setActiveFinancialYearId?.('all');
      }
      const idx = bills.findIndex((b) => b.id === bill.id);
      if (idx >= 0) setPage(Math.floor(idx / pageSize) + 1);
      setHighlightedPoId(null);
      setHighlightedBillPaymentId(null);
      setHighlightedVcId(null);
      setHighlightedBillId(bill.id);
      scrollBillRowIntoView(`tr[data-record-id="bill-${bill.id}"]`);
      return true;
    },
    [
      activeFinancialYear,
      billPayments,
      bills,
      pageSize,
      purchaseOrders,
      scrollBillRowIntoView,
      setActiveFinancialYearId,
      vendorCredits,
    ]
  );

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detailTarget = (e as CustomEvent<BillOpenTarget>).detail;
      if (!detailTarget) return;
      if (!applyBillOpenTarget(detailTarget)) pendingBillTargetRef.current = detailTarget;
      else pendingBillTargetRef.current = null;
    };
    window.addEventListener(OPEN_BILL_EVENT, onOpen);
    const pending = consumePendingBillTarget() || pendingBillTargetRef.current;
    if (pending) {
      if (applyBillOpenTarget(pending)) pendingBillTargetRef.current = null;
      else pendingBillTargetRef.current = pending;
    }
    return () => window.removeEventListener(OPEN_BILL_EVENT, onOpen);
  }, [applyBillOpenTarget]);

  const bankAccounts = accounts.filter(a => a.account_type === 'Bank' && a.is_active);
  const expenseAndAssetAccts = accounts.filter(
    a => ['Expense', 'CostOfGoodsSold', 'Inventory', 'OtherCurrentAsset', 'FixedAsset'].includes(a.account_type) && a.is_active
  );
  const stockableItems = inventoryItems.filter(it => it.item_type === 'raw_material' || it.item_type === 'stationery');

  const filteredBills = bills.filter(b => {
    if (activeFinancialYear) {
      if (b.billDate < activeFinancialYear.startDate || b.billDate > activeFinancialYear.endDate) {
        return false;
      }
    }
    const q = searchQuery.toLowerCase();
    const matches =
      !q ||
      b.billNumber.toLowerCase().includes(q) ||
      b.vendorName.toLowerCase().includes(q) ||
      (b.memo && b.memo.toLowerCase().includes(q));
    if (!matches) return false;
    if (billFilter === 'open') return b.status !== 'voided' && b.balanceDue > 0;
    if (billFilter === 'paid') return b.status !== 'voided' && b.balanceDue === 0;
    if (billFilter === 'voided') return b.status === 'voided';
    return true;
  });

  const pagedBills = pageSlice(filteredBills, page, pageSize);

  const totalAp = bills.filter(b => b.status !== 'voided' && b.balanceDue > 0).reduce((s, b) => s + b.balanceDue, 0);

  /**
   * The KPI strip is derived from the purchasing load, so it may only be shown
   * as current when that load succeeded. A failed load must not render K0/0
   * counts as though they were real, and a failed refresh must mark the
   * retained figures as stale.
   */
  const purchasingFigureState = resolveFinancialFigureState({
    loading,
    error: errorMsg,
    hasData: bills.length > 0 || purchaseOrders.length > 0 || vendors.length > 0,
  });

  const buildBillActionContext = (bill: ApiBill, pendingId?: string | null): ActionEligibilityContext<ApiBill> => ({
    authenticated,
    permissions,
    role: activeCompany?.role || null,
    companyId: activeCompany?.id ?? null,
    moduleKey: 'bills',
    entityType: 'bill',
    record: bill,
    recordStatus: bill.status,
    pendingActionIds: pendingId ? [pendingId] : [],
  });

  const buildBillActionDefinitions = (bill: ApiBill): AdvancedActionDefinition<ApiBill>[] => {
    const canPay = bill.status !== 'voided' && bill.balanceDue > 0;
    const canVoid = bill.status !== 'voided' && bill.amountPaid === 0;
    return [
      ...(canWrite && canPay
        ? [
            {
              id: 'bill.pay',
              label: 'Pay Bill',
              icon: <DollarSign className="w-3.5 h-3.5 text-emerald-600" />,
              group: 'process',
              groupLabel: 'Payments',
              requiredPermission: 'bills:write',
              execute: async () => { openPayModalForBill(bill); },
            } as AdvancedActionDefinition<ApiBill>,
          ]
        : []),
      ...(canWrite && canVoid
        ? [
            {
              id: 'bill.void',
              label: 'Void Bill (Reverse GL)',
              icon: <Ban className="w-3.5 h-3.5 text-rose-600" />,
              group: 'danger',
              groupLabel: 'Sensitive operations',
              destructive: true,
              risk: 'destructive' as const,
              requiredPermission: 'bills:write',
              confirmation: {
                title: `Void ${bill.billNumber}`,
                message: 'Void this bill and reverse its GL impact using the authorized workflow.',
                confirmLabel: 'Void Bill',
                destructive: true,
              },
              idempotency: 'recommended' as const,
              execute: async (_ctx, helpers) => {
                try {
                  await commercialApi.voidBill(bill.id, helpers.reason || 'Voided from AP ledger');
                  triggerShortcutNotice(`Voided Bill ${bill.billNumber}`);
                  await loadData();
                } catch (err: any) {
                  setErrorMsg(err?.message);
                  throw err;
                }
              },
            } as AdvancedActionDefinition<ApiBill>,
          ]
        : []),
      {
        id: 'bill.inspect-match',
        label: bill.matchStatus === 'variance_held' ? 'Inspect Match (Variance)' : 'Inspect 3-Way Match',
        icon: <ClipboardList className="w-3.5 h-3.5 text-blue-600" />,
        group: 'process',
        groupLabel: 'AP Controls',
        requiredPermission: 'bills:read',
        isVisible: () => bill.status !== 'voided',
        execute: async () => { setMatchModalBill(bill); },
      },
      ...(canWrite && bill.matchStatus === 'variance_held'
        ? [
            {
              id: 'bill.approve-match-override',
              label: 'Approve Match Override',
              icon: <CheckCircle2 className="w-3.5 h-3.5 text-amber-600" />,
              group: 'process',
              groupLabel: 'AP Controls',
              requiredPermission: 'bills:write',
              confirmation: {
                title: `Approve match override for ${bill.billNumber}`,
                message: 'Approve the three-way match variance override. A reason is required for audit.',
                confirmLabel: 'Approve Override',
                requireReason: true,
                reasonLabel: 'Override reason',
              },
              execute: async (_ctx, helpers) => {
                try {
                  await commercialApi.approveBillMatchOverride(bill.id, helpers.reason || 'Approved override');
                  triggerShortcutNotice(`Approved match override for ${bill.billNumber}`);
                  await loadData();
                } catch (err: any) {
                  setErrorMsg(err?.message || 'Failed to approve match override');
                  throw err;
                }
              },
            } as AdvancedActionDefinition<ApiBill>,
          ]
        : []),
      ...(canWrite && bill.status !== 'voided'
        ? [
            {
              id: 'bill.payment-hold',
              label: bill.paymentHold ? 'Release Payment Hold' : 'Place Payment Hold',
              icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />,
              group: 'process',
              groupLabel: 'AP Controls',
              requiredPermission: 'bills:write',
              confirmation: bill.paymentHold
                ? {
                    title: `Release payment hold for ${bill.billNumber}`,
                    message: 'This bill will become eligible for batch payment runs again.',
                    confirmLabel: 'Release Hold',
                  }
                : {
                    title: `Place payment hold on ${bill.billNumber}`,
                    message: 'Held bills are excluded from batch disbursement. Provide a reason.',
                    confirmLabel: 'Place Hold',
                    requireReason: true,
                    reasonLabel: 'Hold reason',
                  },
              execute: async (_ctx, helpers) => {
                try {
                  await commercialApi.setBillPaymentHold(bill.id, !bill.paymentHold, helpers.reason);
                  triggerShortcutNotice(`${bill.paymentHold ? 'Released' : 'Placed'} payment hold for ${bill.billNumber}`);
                  await loadData();
                } catch (err: any) {
                  setErrorMsg(err?.message || 'Failed to update payment hold');
                  throw err;
                }
              },
            } as AdvancedActionDefinition<ApiBill>,
          ]
        : []),
      {
        id: 'bill.copy-number',
        label: 'Copy Bill #',
        icon: <Copy className="w-3.5 h-3.5" />,
        group: 'admin',
        groupLabel: 'Other',
        requiredPermission: 'bills:read',
        execute: async () => {
          await navigator.clipboard?.writeText(bill.billNumber);
          triggerShortcutNotice(`Copied ${bill.billNumber}`);
        },
      },
    ];
  };

  const buildBillPaymentContext = (bp: any): ActionEligibilityContext<any> => ({
    authenticated,
    permissions,
    role: activeCompany?.role || null,
    companyId: activeCompany?.id ?? null,
    moduleKey: 'bills',
    entityType: 'bill_payment',
    record: bp,
    recordStatus: bp.isVoided ? 'voided' : 'posted',
  });

  const buildBillPaymentActions = (bp: any): AdvancedActionDefinition<any>[] => {
    const defs: AdvancedActionDefinition<any>[] = [
      {
        id: 'bp.view',
        label: 'View Payment',
        icon: <Eye className="w-3.5 h-3.5" />,
        group: 'view',
        groupLabel: 'Payment',
        requiredPermission: 'bills:read',
        execute: async () => setDetailBillPayment(bp),
      },
      {
        id: 'bp.copy',
        label: 'Copy Payment #',
        icon: <Copy className="w-3.5 h-3.5" />,
        group: 'admin',
        groupLabel: 'Other',
        requiredPermission: 'bills:read',
        execute: async () => {
          await navigator.clipboard?.writeText(bp.paymentNumber);
          triggerShortcutNotice(`Copied ${bp.paymentNumber}`);
        },
      },
    ];
    if (canWrite && !bp.isVoided) {
      defs.push({
        id: 'bp.void',
        label: 'Void Payment (Reverse GL)',
        icon: <Ban className="w-3.5 h-3.5 text-rose-600" />,
        group: 'danger',
        groupLabel: 'Sensitive operations',
        destructive: true,
        risk: 'destructive',
        requiredPermission: 'bills:write',
        confirmation: {
          title: `Void ${bp.paymentNumber}`,
          message: 'Void this supplier payment and reverse its GL impact?',
          confirmLabel: 'Void',
          destructive: true,
          requireReason: true,
          reasonLabel: 'Void reason',
        },
        execute: async (_ctx, helpers) => {
          try {
            await commercialApi.voidBillPayment(bp.id, helpers.reason || 'Voided by user');
            triggerShortcutNotice(`Voided ${bp.paymentNumber} & reversed GL`);
            await loadData();
          } catch (err: any) {
            setErrorMsg(err?.message);
            throw err;
          }
        },
      });
    }
    return defs;
  };

  const renderBillPaymentActions = (bp: any) => {
    const defs = buildBillPaymentActions(bp);
    const ctx = buildBillPaymentContext(bp);
    const resolved = resolveActions(defs, ctx);
    if (resolved.length === 0) return null;
    return (
      <TransactionActionMenu<any>
        label={`Actions for ${bp.paymentNumber}`}
        actions={resolved}
        executionContext={ctx}
        idempotencyRecordKey={bp.id}
        notify={(m, t) => triggerShortcutNotice(m, t)}
        onExecuteAction={async (action) => {
          const def = action.definition;
          if (def.confirmation) {
            const conf = typeof def.confirmation === 'function' ? def.confirmation(ctx, def) : def.confirmation;
            if (conf) {
              const res = await confirmActionModal(conf);
              if (!res.confirmed) return;
              if (typeof def.execute === 'function') {
                await def.execute(ctx, { notify: (m, t) => triggerShortcutNotice(m, t), reason: res.reason });
              }
              return;
            }
          }
          if (typeof def.execute === 'function') {
            await def.execute(ctx, { notify: (m, t) => triggerShortcutNotice(m, t) });
          }
        }}
      />
    );
  };

  const renderBillActions = (bill: ApiBill) => {
    const defs = buildBillActionDefinitions(bill);
    const ctx = buildBillActionContext(bill, null);
    const resolved = resolveActions(defs, ctx);
    if (resolved.length === 0) return null;
    return (
      <TransactionActionMenu<ApiBill>
        label={`Actions for ${bill.billNumber}`}
        actions={resolved}
        executionContext={ctx}
        idempotencyRecordKey={bill.id}
        notify={(msg, tone) => triggerShortcutNotice(msg, tone)}
        onExecuteAction={async (action) => {
          const def = action.definition;
          // handle confirmation for void / sensitive operations
          if (def.confirmation) {
            const conf = typeof def.confirmation === 'function' ? def.confirmation(ctx, def) : def.confirmation;
            if (conf) {
              const res = await confirmActionModal(conf);
              if (!res.confirmed) return;
              if (typeof def.execute === 'function') {
                await def.execute(ctx, { notify: (m, t) => triggerShortcutNotice(m, t), reason: res.reason });
              }
              return;
            }
          }
          if (typeof def.execute === 'function') {
            await def.execute(ctx, { notify: (m, t) => triggerShortcutNotice(m, t) });
          }
        }}
      />
    );
  };

  const handleBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await commercialApi.createBill({
        vendorId: billVendorId,
        billNumber: billNumberInput.trim() || undefined,
        billDate,
        currencyCode: billCurrency,
        exchangeRate: billCurrency === baseCurrency ? 1 : Number(billFxRate || 1),
        memo: billMemo || undefined,
        lines: billLines.map(l => ({
          itemId: l.itemId ? Number(l.itemId) : undefined,
          accountId: l.accountId || undefined,
          description: l.description.trim() || 'Supplier Purchase',
          quantity: l.quantity || '1',
          unitCost: l.unitCost || '0',
          useTaxRate: l.useTaxRate || '0',
        })),
      });
      if ((res as any).approvalRequired) {
        triggerShortcutNotice((res as any).message || 'Bill requires approval before posting.');
        setIsBillModalOpen(false);
        await loadData();
        return;
      }
      const vendorName = vendors.find(v => v.id === billVendorId)?.companyName || '—';
      const billTotalVal = billLines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0) * (1 + (Number(l.useTaxRate) || 0) / 100), 0);
      triggerShortcutNotice(`Posted Bill ${res.billNumber} to Accounts Payable & GL`);
      showTransactionSuccess?.({
        title: 'Vendor Bill Posted Successfully',
        subtitle: 'Recorded in Accounts Payable & General Ledger.',
        documentType: 'Supplier Bill',
        documentNumber: res.billNumber,
        amountLabel: formatCurrency(Number((res as any).total) || billTotalVal, billCurrency),
        statusLabel: 'Posted',
        details: [
          { label: 'Supplier', value: vendorName, emphasis: true },
          { label: 'Bill Date', value: billDate, mono: true },
          { label: 'Line Items', value: `${billLines.length} line${billLines.length === 1 ? '' : 's'}` },
          ...(billMemo ? [{ label: 'Memo', value: billMemo }] : []),
        ],
      });
      setIsBillModalOpen(false);
      setBillNumberInput('');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to post bill');
    } finally {
      setBusy(false);
    }
  };

  const handlePoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const po = await commercialApi.createPurchaseOrder({
        vendorId: poVendorId,
        poDate,
        notes: poNotes || undefined,
        lines: poLines.map(l => ({
          itemId: l.itemId ? Number(l.itemId) : undefined,
          description: l.description.trim() || 'Purchase line',
          quantity: l.quantity || '1',
          rate: l.rate || '0',
        })),
      });
      const poVendorName = vendors.find(v => v.id === poVendorId)?.companyName || '—';
      const poTotalVal = poLines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.rate) || 0), 0);
      const poVendor = vendors.find(v => v.id === poVendorId);
      const poAmtLabel = formatCurrency(Number((po as any).total) || poTotalVal, baseCurrency);
      triggerShortcutNotice(`Created Purchase Order ${po.poNumber}`);
      showTransactionSuccess?.({
        title: 'Purchase Order Created Successfully',
        subtitle: 'Saved and ready to send to the supplier.',
        documentType: 'Purchase Order',
        documentNumber: po.poNumber,
        amountLabel: poAmtLabel,
        statusLabel: 'Open',
        details: [
          { label: 'Supplier', value: poVendorName, emphasis: true },
          { label: 'PO Date', value: poDate, mono: true },
          { label: 'Line Items', value: `${poLines.length} item${poLines.length === 1 ? '' : 's'}` },
          ...(poNotes ? [{ label: 'Notes', value: poNotes }] : []),
        ],
        sendPayload: {
          documentType: 'Purchase Order',
          documentNumber: po.poNumber,
          recipientName: poVendorName,
          recipientEmail: (poVendor as any)?.email || undefined,
          recipientPhone: (poVendor as any)?.phone || undefined,
          amountLabel: poAmtLabel,
          statusLabel: 'Open',
          dateLabel: poDate,
        },
      });
      setIsPoModalOpen(false);
      setPoNotes('');
      setPoLines([{ itemId: '', description: 'Printing Raw Stock Order', quantity: '10', rate: '120' }]);
      setActiveTab('purchaseOrders');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create PO');
    } finally {
      setBusy(false);
    }
  };

  const openPayModalForBill = (bill?: ApiBill) => {
    const vid = bill ? bill.vendorId : vendors[0]?.id || 0;
    setPayVendorId(vid);
    setPayCurrency(bill?.currencyCode || 'MWK');
    setPayFxRate(String(bill?.exchangeRate || 1));
    setPayAllocs(bill ? { [bill.id]: String(bill.balanceDue) } : {});
    setIsPayModalOpen(true);
  };

  const openBillsForPayVendor = bills.filter(b => b.vendorId === payVendorId && b.status !== 'voided' && b.balanceDue > 0);

  const handlePayBillsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const allocs = Object.entries(payAllocs)
      .filter(([, amt]) => Number(amt) > 0)
      .map(([billId, amount]) => ({ billId: Number(billId), amount }));
    if (allocs.length === 0) {
      setErrorMsg('Enter a payment amount on at least one open bill.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const bp = await commercialApi.recordBillPayment({
        vendorId: payVendorId,
        paymentDate: payDate,
        bankAccountId: payBankAcctId || undefined,
        checkNumber: payCheckNum.trim() || undefined,
        currencyCode: payCurrency,
        exchangeRate: payCurrency === baseCurrency ? 1 : Number(payFxRate || 1),
        allocations: allocs,
      });
      if ((bp as any).approvalRequired) {
        triggerShortcutNotice((bp as any).message || 'Bill payment requires approval before posting.');
        setIsPayModalOpen(false);
        await loadData();
        return;
      }
      const payVendorName = vendors.find(v => v.id === payVendorId)?.companyName || '—';
      const paidSum = allocs.reduce((s, a) => s + Number(a.amount || 0), 0);
      triggerShortcutNotice(`Disbursed Bill Payment ${bp.paymentNumber} (${bp.checkNumber || 'EFT'})`);
      showTransactionSuccess?.({
        title: 'Bill Payment Disbursed Successfully',
        subtitle: 'Applied to supplier bills and posted to the General Ledger.',
        documentType: 'Bill Payment',
        documentNumber: bp.paymentNumber,
        amountLabel: formatCurrency(paidSum, payCurrency),
        statusLabel: 'Paid',
        details: [
          { label: 'Supplier', value: payVendorName, emphasis: true },
          { label: 'Payment Date', value: payDate, mono: true },
          { label: 'Reference / Check', value: bp.checkNumber || 'EFT', mono: true },
          { label: 'Bills Paid', value: `${allocs.length} bill${allocs.length === 1 ? '' : 's'}` },
        ],
      });
      setIsPayModalOpen(false);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Bill payment failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateVc = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const vc = await commercialApi.createVendorCredit({
        vendorId: vcVendorId,
        lines: [{ description: vcDesc, quantity: '1', rate: vcAmount }],
      });
      triggerShortcutNotice(`Posted Vendor Credit ${vc.creditNumber}`);
      setIsVcModalOpen(false);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Vendor credit failed');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyVc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyVcTarget || !applyVcBillId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await commercialApi.applyVendorCredit(applyVcTarget.id, { billId: applyVcBillId, amount: applyVcAmt });
      triggerShortcutNotice(`Applied Vendor Credit ${applyVcTarget.creditNumber}`);
      setApplyVcTarget(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to apply vendor credit');
    } finally {
      setBusy(false);
    }
  };

  const handleRequisitionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const req = await commercialApi.createRequisition({
        reqDate: new Date().toISOString().slice(0, 10),
        neededByDate: reqNeededBy || null,
        demandSource: 'manual',
        notes: reqNotes || null,
        lines: [
          {
            itemId: reqItemId ? Number(reqItemId) : null,
            preferredVendorId: reqVendorId || null,
            description: reqDesc.trim() || 'Material purchase',
            quantity: reqQty || '1',
            estimatedUnitCost: reqCost || '0',
          },
        ],
      });
      triggerShortcutNotice(`Submitted Purchase Requisition ${req.requisitionNumber}`);
      setIsReqModalOpen(false);
      setReqNotes('');
      setActiveTab('requisitions');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create requisition');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveRequisition = async (req: any) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await commercialApi.approveRequisition(req.id, 'Approved in purchasing workspace');
      triggerShortcutNotice(`Approved Requisition ${req.requisitionNumber}`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to approve requisition');
    } finally {
      setBusy(false);
    }
  };

  const handleConvertRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget || !convertVendorId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await commercialApi.convertRequisitionToPo(convertTarget.id, {
        vendorId: convertVendorId,
      });
      triggerShortcutNotice(
        `Converted ${convertTarget.requisitionNumber} -> ${res.purchaseOrder?.poNumber || 'Purchase Order'}`
      );
      setConvertTarget(null);
      setActiveTab('purchaseOrders');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to convert requisition');
    } finally {
      setBusy(false);
    }
  };

  const handleGoodsReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grPoId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await commercialApi.recordGoodsReceipt({
        purchaseOrderId: grPoId,
        receiptDate: new Date().toISOString().slice(0, 10),
        notes: grNotes || null,
      });
      triggerShortcutNotice(
        `Recorded goods receipt ${res.goodsReceipt?.receiptNumber || ''} (${res.poStatus || 'received'})`
      );
      setIsGrModalOpen(false);
      setGrNotes('');
      setActiveTab('goodsReceipts');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to record goods receipt');
    } finally {
      setBusy(false);
    }
  };

  if (poOpenId != null) {
    return (
      <PageShell>
        <PurchaseOrderDetailsWorkspace
          workspace={poWorkspace}
          loading={poWorkspaceLoading}
          error={poWorkspaceError}
          onBack={() => {
            setPoOpenId(null);
            setPoWorkspace(null);
            setPoWorkspaceError(null);
          }}
          onRefresh={() => void openPoWorkspace(poOpenId, true)}
          onPrintPreview={() => window.print()}
          onRecordGoodsReceipt={async (id) => {
            setBusy(true);
            setErrorMsg(null);
            try {
              const res = await commercialApi.receivePurchaseOrder(id, {});
              triggerShortcutNotice(
                `Recorded receipt for PO${res.bill?.billNumber ? ` -> Bill ${res.bill.billNumber}` : ''}`
              );
              await loadData();
              await openPoWorkspace(id, true);
            } catch (err: any) {
              setErrorMsg(err?.message);
              triggerShortcutNotice(err?.message || 'Receive failed', 'error');
            } finally {
              setBusy(false);
            }
          }}
          onCreateSupplierBill={async (id) => {
            setBusy(true);
            setErrorMsg(null);
            try {
              const res = await commercialApi.createBillFromPurchaseOrder(id, {});
              triggerShortcutNotice(
                `Billed PO${res.bill?.billNumber ? ` -> Bill ${res.bill.billNumber}` : ''} (3-way match)`
              );
              await loadData();
              await openPoWorkspace(id, true);
            } catch (err: any) {
              setErrorMsg(err?.message);
              triggerShortcutNotice(err?.message || 'Could not bill this purchase order', 'error');
            } finally {
              setBusy(false);
            }
          }}
        />
      </PageShell>
    );
  }

  if (procWs != null) {
    return (
      <PageShell>
        {procWs.kind === 'bill' && (
          <BillDetailsWorkspace
            workspace={procWsData}
            loading={procWsLoading}
            error={procWsError}
            onBack={closeProcWorkspace}
            onRefresh={() => void openProcWorkspace('bill', procWs.id, true)}
            onRecordPayment={(billId) => {
              const found = bills.find((b) => b.id === billId);
              closeProcWorkspace();
              openPayModalForBill(found);
            }}
            onToggleHold={async (billId, hold) => {
              try {
                await commercialApi.setBillPaymentHold(billId, hold);
                triggerShortcutNotice(hold ? 'Bill placed on payment hold' : 'Payment hold released');
                await loadData();
                await openProcWorkspace('bill', billId, true);
              } catch (err: any) {
                triggerShortcutNotice(err?.message || 'Failed to update payment hold', 'error');
              }
            }}
            onVoidBill={async (billId) => {
              try {
                await commercialApi.voidBill(billId);
                triggerShortcutNotice('Supplier bill voided');
                await loadData();
                await openProcWorkspace('bill', billId, true);
              } catch (err: any) {
                triggerShortcutNotice(err?.message || 'Failed to void supplier bill', 'error');
              }
            }}
            onOpenPurchaseOrder={(poId) => {
              closeProcWorkspace();
              void openPoWorkspace(poId, true);
            }}
            onOpenGoodsReceipt={(grId) => void openProcWorkspace('grn', grId, true)}
            onOpenPayment={(pmtId) => void openProcWorkspace('payment', pmtId, true)}
            onOpenVendorCredit={(vcId) => void openProcWorkspace('vendorCredit', vcId, true)}
          />
        )}
        {procWs.kind === 'grn' && (
          <GoodsReceiptDetailsWorkspace
            workspace={procWsData}
            loading={procWsLoading}
            error={procWsError}
            onBack={closeProcWorkspace}
            onRefresh={() => void openProcWorkspace('grn', procWs.id, true)}
            onOpenPurchaseOrder={(poId) => {
              closeProcWorkspace();
              void openPoWorkspace(poId, true);
            }}
            onOpenBill={(billId) => void openProcWorkspace('bill', billId, true)}
          />
        )}
        {procWs.kind === 'payment' && (
          <SupplierPaymentDetailsWorkspace
            workspace={procWsData}
            loading={procWsLoading}
            error={procWsError}
            onBack={closeProcWorkspace}
            onRefresh={() => void openProcWorkspace('payment', procWs.id, true)}
            onVoidPayment={async (paymentId) => {
              try {
                await commercialApi.voidBillPayment(paymentId);
                triggerShortcutNotice('Supplier payment voided & reversed');
                await loadData();
                await openProcWorkspace('payment', paymentId, true);
              } catch (err: any) {
                triggerShortcutNotice(err?.message || 'Failed to void supplier payment', 'error');
              }
            }}
            onOpenBill={(billId) => void openProcWorkspace('bill', billId, true)}
          />
        )}
        {procWs.kind === 'requisition' && (
          <RequisitionDetailsWorkspace
            workspace={procWsData}
            loading={procWsLoading}
            error={procWsError}
            onBack={closeProcWorkspace}
            onRefresh={() => void openProcWorkspace('requisition', procWs.id, true)}
            onApprove={async (reqId) => {
              const found = requisitions.find((r: any) => Number(r.id) === reqId);
              if (!found) return;
              await handleApproveRequisition(found);
              await openProcWorkspace('requisition', reqId, true);
            }}
            onConvertToPo={(reqId) => {
              const found = requisitions.find((r: any) => Number(r.id) === reqId);
              if (!found) return;
              const preferred =
                (found.lines || []).find((l: any) => l.preferredVendorId)?.preferredVendorId ||
                vendors[0]?.id ||
                0;
              closeProcWorkspace();
              setConvertVendorId(preferred);
              setConvertTarget(found);
            }}
            onOpenPurchaseOrder={(poId) => {
              closeProcWorkspace();
              void openPoWorkspace(poId, true);
            }}
          />
        )}
        {procWs.kind === 'vendorCredit' && (
          <VendorCreditDetailsWorkspace
            workspace={procWsData}
            loading={procWsLoading}
            error={procWsError}
            onBack={closeProcWorkspace}
            onRefresh={() => void openProcWorkspace('vendorCredit', procWs.id, true)}
            onApplyCredit={(vcId) => {
              const vc = vendorCredits.find((v) => v.id === vcId);
              if (!vc) return;
              const openB = bills.filter(
                (b) => b.vendorId === vc.vendorId && b.status !== 'voided' && b.balanceDue > 0
              );
              closeProcWorkspace();
              setApplyVcTarget(vc);
              setApplyVcBillId(openB[0]?.id || 0);
              setApplyVcAmt(String(Math.min(vc.remainingCredit, openB[0]?.balanceDue || vc.remainingCredit)));
            }}
            onOpenBill={(billId) => void openProcWorkspace('bill', billId, true)}
          />
        )}
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Purchasing, Bills & Accounts Payable (A/P)"
        subtitle="Purchase Orders, Inventory Receipts (with Raw Material unit conversion), Vendor Bills, Check Runs & Credits."
        icon={<Receipt className="h-4 w-4" />}
        actions={
          canWrite ? (
            <>
              <Button variant="secondary" size="sm" icon={<ClipboardList className="h-3.5 w-3.5" />} onClick={() => setIsReqModalOpen(true)}>
                New Requisition
              </Button>
              <Button variant="secondary" size="sm" icon={<FilePlus className="h-3.5 w-3.5" />} onClick={() => setIsPoModalOpen(true)}>
                New PO
              </Button>
              <Button variant="emerald" size="sm" icon={<DollarSign className="h-3.5 w-3.5" />} onClick={() => openPayModalForBill()}>
                Pay Bills
              </Button>
              <Button variant="secondary" size="sm" icon={<Banknote className="h-3.5 w-3.5" />} onClick={() => setIsBatchPayModalOpen(true)}>
                Batch Payment Run
              </Button>
              <Button variant="primary" size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setIsBillModalOpen(true)}>
                Enter Bill
              </Button>
            </>
          ) : undefined
        }
      />

      {errorMsg && (
        <InlineAlert tone="error" onDismiss={() => setErrorMsg(null)}>
          {errorMsg}
        </InlineAlert>
      )}

      {/* KPI Cards */}
      <FinancialDataNotice
        state={purchasingFigureState}
        label="purchasing data"
        onRetry={loadData}
      />
      {(purchasingFigureState === 'ready' || purchasingFigureState === 'stale') && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <MetricTile
            label="Total Outstanding A/P"
            value={formatCurrency(totalAp, currency)}
            tone="rose"
            icon={<Receipt className="h-4 w-4" />}
          />
          <MetricTile
            label="Open Purchase Orders"
            value={purchaseOrders.filter(p => p.status === 'open' || p.status === 'partial').length}
            tone="amber"
            icon={<Clock className="h-4 w-4" />}
          />
          <MetricTile
            label="Active Suppliers"
            value={vendors.length}
            tone="blue"
            icon={<Building2 className="h-4 w-4" />}
          />
        </div>
      )}

      {/* Tabs + Search */}
      <div className="surface p-2 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'bills', label: 'Bills', badge: bills.length },
            { id: 'purchaseOrders', label: 'Purchase Orders', badge: purchaseOrders.length },
            { id: 'requisitions', label: 'Requisitions', badge: requisitions.length },
            { id: 'goodsReceipts', label: 'Goods Receipts', badge: goodsReceipts.length },
            { id: 'payments', label: 'Bill Payments', badge: billPayments.length },
            { id: 'vendorCredits', label: 'Vendor Credits', badge: vendorCredits.length },
          ]}
          value={activeTab}
          onChange={id => setActiveTab(id as PurchasingTab)}
          ariaLabel="Purchasing sections"
        />
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search bills, POs, vendors..."
            className="app-input pl-9"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading accounts payable ledger...
        </div>
      ) : (
        <>
          {/* BILLS */}
          {activeTab === 'bills' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(['open', 'all', 'paid', 'voided'] as const).map(f => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setBillFilter(f)}
                    className={`px-3 py-1 rounded-md border text-2xs font-semibold capitalize transition-colors ${
                      billFilter === f
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
                {activeFinancialYear && (
                  <span className="ml-auto inline-flex items-center gap-2 text-2xs text-slate-500 dark:text-slate-400">
                    <span>
                      Period: <strong className="font-mono text-slate-700 dark:text-slate-200">{activeFinancialYear.code}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveFinancialYearId?.('all')}
                      className="text-brand-600 hover:underline dark:text-brand-400 font-semibold"
                    >
                      Show all years
                    </button>
                  </span>
                )}
              </div>
              <BillsTable
                rows={pagedBills}
                colSpan={9}
                emptyMessage="No bills match the current filter."
                selectedId={detailBill?.id ?? null}
                highlightedId={highlightedBillId}
                recordIdPrefix="bill"
                notify={(m, t) => triggerShortcutNotice(m, t)}
                exportName="bills-selection.csv"
                exportHeader={['Bill', 'Vendor', 'Bill Date', 'Due Date', 'Total', 'Paid', 'Balance Due', 'Status']}
                exportRows={(rows) =>
                  rows.map((b) => [b.billNumber, b.vendorName, b.billDate, b.dueDate, b.total, b.amountPaid, b.balanceDue, b.status])
                }
                onRowClick={(bill) => {
                  setHighlightedBillId(null);
                  void openProcWorkspace('bill', bill.id);
                }}
                onRowContextMenu={(bill, pt) =>
                  setBillContextMenu({
                    point: pt,
                    kind: 'bill',
                    record: bill,
                    resolved: resolveActions(buildBillActionDefinitions(bill), buildBillActionContext(bill, null)),
                    ctx: buildBillActionContext(bill, null),
                  })
                }
                renderHeader={() => (
                  <>
                    <th className="px-4 py-3">BILL #</th>
                    <th className="px-4 py-3">VENDOR</th>
                    <th className="px-4 py-3">BILL DATE</th>
                    <th className="px-4 py-3">DUE DATE</th>
                    <th className="px-4 py-3 text-right">TOTAL</th>
                    <th className="px-4 py-3 text-right">PAID</th>
                    <th className="px-4 py-3 text-right">BALANCE DUE</th>
                    <th className="px-4 py-3 text-center">STATUS</th>
                    <th className="px-4 py-3 text-right">ACTIONS</th>
                  </>
                )}
                renderCells={(bill) => (
                  <>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <RecordNumberLink
                        number={bill.billNumber}
                        title={`Inspect bill ${bill.billNumber}`}
                        onClick={() => {
                          setHighlightedBillId(null);
                          void openProcWorkspace('bill', bill.id);
                        }}
                      />
                      {bill.currencyCode !== baseCurrency && (
                        <span className="ml-1.5 text-2xs px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{bill.currencyCode}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-sans font-semibold">{bill.vendorName}</td>
                    <td className="px-4 py-3 text-slate-500">{bill.billDate}</td>
                    <td className="px-4 py-3 text-slate-500">{bill.dueDate}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(bill.total, currency)}</td>
                    <td className="px-4 py-3 text-right text-emerald-600 tabular-nums">{formatCurrency(bill.amountPaid, currency)}</td>
                    <td className="px-4 py-3 text-right font-bold text-rose-600 tabular-nums">{formatCurrency(bill.balanceDue, currency)}</td>
                    <td className="px-4 py-3 text-center font-sans uppercase text-2xs font-bold">{bill.status}</td>
                    <td className="px-4 py-3 text-right font-sans">{renderBillActions(bill)}</td>
                  </>
                )}
                footer={
                  <Pagination
                    page={page}
                    pageSize={pageSize}
                    total={filteredBills.length}
                    onPageChange={setPage}
                    onPageSizeChange={size => {
                      setPageSize(size);
                      setPage(1);
                    }}
                    label="bills"
                  />
                }
              />
            </div>
          )}

          {/* PURCHASE ORDERS */}
          {activeTab === 'purchaseOrders' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-2xs font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-3">PO #</th>
                      <th className="px-4 py-3">VENDOR</th>
                      <th className="px-4 py-3">PO DATE</th>
                      <th className="px-4 py-3">EXPECTED</th>
                      <th className="px-4 py-3 text-right">TOTAL</th>
                      <th className="px-4 py-3 text-center">STATUS</th>
                      <th className="px-4 py-3 text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {purchaseOrders.length === 0 ? (
                      <tr><td colSpan={7} className="px-4 py-8 text-center font-sans text-slate-400">No purchase orders created.</td></tr>
                    ) : (
                      purchaseOrders.map(po => {
                        const isHighlighted = highlightedPoId === po.id;
                        return (
                        <tr
                          key={po.id}
                          data-record-id={`po-${po.id}`}
                          data-highlighted={isHighlighted ? 'true' : undefined}
                          onClick={() => void openPoWorkspace(po.id)}
                          className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04] ${isHighlighted ? 'bg-brand-50/95 dark:bg-brand-900/35 ring-2 ring-inset ring-brand-500/80 dark:ring-brand-400/80' : ''}`}
                        >
                          <td className="px-4 py-3">
                            <RecordNumberLink
                              number={po.poNumber}
                              title={`Open purchase order ${po.poNumber}`}
                              onClick={() => void openPoWorkspace(po.id)}
                            />
                          </td>
                          <td className="px-4 py-3 font-sans font-semibold">{po.vendorName}</td>
                          <td className="px-4 py-3 text-slate-500">{po.poDate}</td>
                          <td className="px-4 py-3 text-slate-500">{po.expectedDate || '—'}</td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(po.total, currency)}</td>
                          <td className="px-4 py-3 text-center font-sans uppercase text-2xs font-bold">{po.status}</td>
                          <td className="px-4 py-3 text-right font-sans" onClick={(e) => e.stopPropagation()}>
                            {canWrite && po.status !== 'closed' && po.status !== 'cancelled' && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={async () => {
                                    setBusy(true);
                                    setErrorMsg(null);
                                    try {
                                      const res = await commercialApi.receivePurchaseOrder(po.id, {});
                                      triggerShortcutNotice(`Received ${po.poNumber} -> Bill ${res.bill?.billNumber}`);
                                      await loadData();
                                    } catch (err: any) {
                                      setErrorMsg(err?.message);
                                      triggerShortcutNotice(err?.message || 'Receive failed', 'error');
                                    } finally {
                                      setBusy(false);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-2xs font-bold"
                                >
                                  <PackageCheck className="w-3.5 h-3.5" /> Receive to Bill
                                </button>
                                <button
                                  onClick={async () => {
                                    setBusy(true);
                                    setErrorMsg(null);
                                    try {
                                      const res = await commercialApi.createBillFromPurchaseOrder(po.id, {});
                                      triggerShortcutNotice(
                                        `Billed ${po.poNumber} -> Bill ${res.bill?.billNumber || ''} (3-way match)`
                                      );
                                      await loadData();
                                    } catch (err: any) {
                                      setErrorMsg(err?.message);
                                      triggerShortcutNotice(err?.message || 'Could not bill this purchase order', 'error');
                                    } finally {
                                      setBusy(false);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-2xs font-bold"
                                  title="Create the supplier bill from received quantities (3-way match against goods receipts)"
                                >
                                  <FileText className="w-3.5 h-3.5" /> Bill from PO
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PURCHASE REQUISITIONS */}
          {activeTab === 'requisitions' && (
            <div className="surface overflow-hidden">
              <div className="surface-header">
                <div>
                  <h2 className="section-title flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-blue-600" /> Purchase Requisitions
                  </h2>
                  <p className="text-2xs text-slate-500 mt-0.5">
                    Approval-gated demand requests that convert into purchase orders.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={shortfallJobId}
                    onChange={e => setShortfallJobId(e.target.value ? Number(e.target.value) : '')}
                    disabled={!canWrite || busy}
                    className="app-input app-input-mono max-w-[220px]"
                    title="Printing job whose material shortfall should raise a requisition"
                  >
                    <option value="">Select a printing job…</option>
                    {printingJobs.map(j => (
                      <option key={j.id} value={j.id}>
                        {j.jobNumber} — {j.title || j.customerName || `Job #${j.id}`}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={async () => {
                      if (!shortfallJobId) {
                        setErrorMsg('Select a printing job first.');
                        return;
                      }
                      setBusy(true);
                      setErrorMsg(null);
                      try {
                        const res = await commercialApi.generateDemandRequisitions({ jobId: Number(shortfallJobId) });
                        triggerShortcutNotice(
                          res.generated
                            ? 'Generated a material shortfall requisition for the selected job'
                            : 'That job has no material shortfall against current stock',
                          res.generated ? 'success' : 'info'
                        );
                        await loadData();
                      } catch (err: any) {
                        setErrorMsg(err?.message || 'Job shortfall scan failed');
                        triggerShortcutNotice(err?.message || 'Job shortfall scan failed', 'error');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    disabled={!canWrite || busy}
                    className="btn btn-secondary"
                    title="Raise a requisition for raw material still required by the selected printing job"
                  >
                    <Package className="w-3.5 h-3.5" /> Job shortfall
                  </button>
                  <button
                    onClick={async () => {
                      setBusy(true);
                      setErrorMsg(null);
                      try {
                        const res = await commercialApi.generateDemandRequisitions({});
                        triggerShortcutNotice(
                          res.generated
                            ? `Generated demand requisition from stock reorder levels`
                            : 'No items are currently below their reorder point',
                          res.generated ? 'success' : 'info'
                        );
                        await loadData();
                      } catch (err: any) {
                        setErrorMsg(err?.message || 'Demand scan failed');
                        triggerShortcutNotice(err?.message || 'Demand scan failed', 'error');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    disabled={!canWrite || busy}
                    className="btn btn-secondary"
                    title="Generate requisitions for every stocked item below its reorder point"
                  >
                    <Package className="w-3.5 h-3.5" /> Scan reorder levels
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>REQUISITION #</th>
                      <th>DATE</th>
                      <th>NEEDED BY</th>
                      <th>SOURCE</th>
                      <th className="text-right">EST. VALUE</th>
                      <th>LINES</th>
                      <th>STATUS</th>
                      <th className="text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {requisitions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center font-sans text-slate-400">
                          No purchase requisitions yet. Create one or scan reorder levels.
                        </td>
                      </tr>
                    ) : (
                      requisitions.map((req: any) => {
                        const estValue = (req.lines || []).reduce(
                          (sum: number, l: any) => sum + Number(l.quantity || 0) * Number(l.estimatedUnitCost || 0),
                          0
                        );
                        const canApprove = ['draft', 'submitted'].includes(String(req.status));
                        const canConvert = String(req.status) === 'approved';
                        return (
                          <tr
                            key={req.id}
                            onClick={() => void openProcWorkspace('requisition', Number(req.id))}
                            className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          >
                            <td className="font-bold text-blue-600 dark:text-blue-400">{req.requisitionNumber}</td>
                            <td className="text-slate-500">{req.reqDate}</td>
                            <td className="text-slate-500">{req.neededByDate || '—'}</td>
                            <td className="font-sans capitalize">{String(req.demandSource || 'manual').replace('_', ' ')}</td>
                            <td className="text-right font-bold tabular-nums">{formatCurrency(estValue, currency)}</td>
                            <td className="font-sans text-slate-600 dark:text-slate-300">
                              {(req.lines || []).length} line(s)
                              {(req.lines || [])[0] && (
                                <span className="block text-2xs text-slate-400 truncate max-w-[220px]">
                                  {(req.lines || [])[0].description}
                                </span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  canConvert
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                    : String(req.status) === 'converted'
                                    ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                }`}
                              >
                                {req.status}
                              </span>
                            </td>
                            <td className="text-right font-sans" onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center gap-1.5">
                                {canWrite && canApprove && (
                                  <button
                                    onClick={() => handleApproveRequisition(req)}
                                    disabled={busy}
                                    className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-2xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="w-3 h-3" /> Approve
                                  </button>
                                )}
                                {canWrite && canConvert && (
                                  <button
                                    onClick={() => {
                                      const preferred =
                                        (req.lines || []).find((l: any) => l.preferredVendorId)?.preferredVendorId ||
                                        vendors[0]?.id ||
                                        0;
                                      setConvertVendorId(preferred);
                                      setConvertTarget(req);
                                    }}
                                    disabled={busy}
                                    className="inline-flex items-center gap-1 rounded bg-blue-600 px-2 py-1 text-2xs font-bold text-white hover:bg-blue-500 disabled:opacity-50"
                                  >
                                    <ArrowRight className="w-3 h-3" /> Convert to PO
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* GOODS RECEIPTS */}
          {activeTab === 'goodsReceipts' && (
            <div className="surface overflow-hidden">
              <div className="surface-header">
                <div>
                  <h2 className="section-title flex items-center gap-2">
                    <Package className="w-4 h-4 text-emerald-600" /> Goods Receipts
                  </h2>
                  <p className="text-2xs text-slate-500 mt-0.5">
                    Physical receipts recorded against open purchase orders; receiving stock does not post a supplier bill.
                  </p>
                </div>
                <button
                  onClick={() => {
                    const openPo = purchaseOrders.find(p => p.status !== 'closed' && p.status !== 'cancelled');
                    setGrPoId(openPo?.id || 0);
                    setIsGrModalOpen(true);
                  }}
                  disabled={!canWrite}
                  className="btn btn-emerald"
                >
                  <PackageCheck className="w-3.5 h-3.5" /> Record Receipt
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>RECEIPT #</th>
                      <th>PURCHASE ORDER</th>
                      <th>VENDOR</th>
                      <th>RECEIPT DATE</th>
                      <th>LINES</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {goodsReceipts.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center font-sans text-slate-400">
                          No goods receipts recorded yet.
                        </td>
                      </tr>
                    ) : (
                      goodsReceipts.map((gr: any) => (
                        <tr
                          key={gr.id}
                          onClick={() => void openProcWorkspace('grn', Number(gr.id))}
                          className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="font-bold text-blue-600 dark:text-blue-400">{gr.receiptNumber}</td>
                          <td className="font-sans font-semibold" onClick={(e) => e.stopPropagation()}>
                            <RecordNumberLink
                              number={gr.poNumber}
                              onClick={() => openBillRecord({ poNumber: gr.poNumber, tab: 'purchaseOrders' })}
                            />
                          </td>
                          <td className="font-sans">{gr.vendorName}</td>
                          <td className="text-slate-500">{gr.receiptDate}</td>
                          <td className="font-sans text-slate-600 dark:text-slate-300">
                            {(gr.lines || []).length} line(s)
                            {(gr.lines || [])[0] && (
                              <span className="block text-2xs text-slate-400 truncate max-w-[240px]">
                                {(gr.lines || [])[0].description} · {Number((gr.lines || [])[0].quantityReceived || 0)}
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="badge bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              {gr.status || 'received'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* BILL PAYMENTS */}
          {activeTab === 'payments' && (
            <BillsTable
              rows={billPayments}
              colSpan={8}
              emptyMessage="No supplier payments recorded yet."
              selectedId={detailBillPayment?.id ?? null}
              highlightedId={highlightedBillPaymentId}
              recordIdPrefix="bill-payment"
              notify={(m, t) => triggerShortcutNotice(m, t)}
              exportName="bill-payments-selection.csv"
              exportHeader={['Payment', 'Vendor', 'Date', 'Check/Ref', 'Bank Account', 'Amount', 'Status']}
              exportRows={(rows) =>
                rows.map((bp) => [bp.paymentNumber, bp.vendorName, bp.paymentDate, bp.checkNumber || 'EFT', bp.bankAccountName, bp.amount, bp.isVoided ? 'Voided' : 'Posted'])
              }
              onRowClick={(bp) => {
                setHighlightedBillPaymentId(null);
                void openProcWorkspace('payment', bp.id);
              }}
              onRowContextMenu={(bp, pt) =>
                setBillContextMenu({
                  point: pt,
                  kind: 'billPayment',
                  record: bp,
                  resolved: resolveActions(buildBillPaymentActions(bp), buildBillPaymentContext(bp)),
                  ctx: buildBillPaymentContext(bp),
                })
              }
              renderHeader={() => (
                <>
                  <th className="px-4 py-3">PAYMENT #</th>
                  <th className="px-4 py-3">VENDOR</th>
                  <th className="px-4 py-3">DATE</th>
                  <th className="px-4 py-3">CHECK / REF</th>
                  <th className="px-4 py-3">BANK ACCOUNT</th>
                  <th className="px-4 py-3 text-right">AMOUNT</th>
                  <th className="px-4 py-3 text-center">STATUS</th>
                  <th className="px-4 py-3 text-right">ACTIONS</th>
                </>
              )}
              renderCells={(bp) => (
                <>
                  <td className="px-4 py-3">
                    <RecordNumberLink
                      number={bp.paymentNumber}
                      title={`Inspect ${bp.paymentNumber}`}
                      onClick={() => {
                        setHighlightedBillPaymentId(null);
                        void openProcWorkspace('payment', bp.id);
                      }}
                    />
                  </td>
                  <td className="px-4 py-3 font-sans font-semibold">{bp.vendorName}</td>
                  <td className="px-4 py-3 text-slate-500">{bp.paymentDate}</td>
                  <td className="px-4 py-3">{bp.checkNumber || 'EFT'}</td>
                  <td className="px-4 py-3 font-sans">{bp.bankAccountName}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(bp.amount, currency)}</td>
                  <td className="px-4 py-3 text-center font-sans text-2xs font-bold uppercase">{bp.isVoided ? 'Voided' : 'Posted'}</td>
                  <td className="px-4 py-3 text-right font-sans">{renderBillPaymentActions(bp)}</td>
                </>
              )}
            />
          )}

          {/* VENDOR CREDITS */}
          {activeTab === 'vendorCredits' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold">Supplier Vendor Credits</span>
                {canWrite && (
                  <button onClick={() => setIsVcModalOpen(true)} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> New Vendor Credit
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-2xs font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-3">CREDIT #</th>
                      <th className="px-4 py-3">VENDOR</th>
                      <th className="px-4 py-3">DATE</th>
                      <th className="px-4 py-3 text-right">TOTAL</th>
                      <th className="px-4 py-3 text-right">REMAINING</th>
                      <th className="px-4 py-3 text-center">STATUS</th>
                      <th className="px-4 py-3 text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {vendorCredits.map(vc => {
                      const isHighlighted = highlightedVcId === vc.id;
                      return (
                      <tr
                        key={vc.id}
                        data-record-id={`vc-${vc.id}`}
                        data-highlighted={isHighlighted ? 'true' : undefined}
                        onClick={() => void openProcWorkspace('vendorCredit', vc.id)}
                        className={`cursor-pointer transition-colors ${isHighlighted ? 'bg-brand-50/95 dark:bg-brand-900/35 ring-2 ring-inset ring-brand-500/80 dark:ring-brand-400/80' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}
                      >
                        <td className="px-4 py-3">
                          <RecordNumberLink
                            number={vc.creditNumber}
                            onClick={() => void openProcWorkspace('vendorCredit', vc.id)}
                          />
                        </td>
                        <td className="px-4 py-3 font-sans font-semibold">{vc.vendorName}</td>
                        <td className="px-4 py-3 text-slate-500">{vc.creditDate}</td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(vc.total, currency)}</td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-600 tabular-nums">{formatCurrency(vc.remainingCredit, currency)}</td>
                        <td className="px-4 py-3 text-center font-sans text-2xs font-bold uppercase">{vc.status}</td>
                        <td className="px-4 py-3 text-right font-sans" onClick={(e) => e.stopPropagation()}>
                          {canWrite && vc.status === 'open' && vc.remainingCredit > 0 && (
                            <button
                              onClick={() => {
                                const openB = bills.filter(b => b.vendorId === vc.vendorId && b.status !== 'voided' && b.balanceDue > 0);
                                setApplyVcTarget(vc);
                                setApplyVcBillId(openB[0]?.id || 0);
                                setApplyVcAmt(String(Math.min(vc.remainingCredit, openB[0]?.balanceDue || vc.remainingCredit)));
                              }}
                              className="px-2.5 py-1 rounded bg-blue-600 text-white text-2xs font-bold"
                            >
                              Apply to Bill
                            </button>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ENTER BILL MODAL */}
      <ModalShell open={isBillModalOpen} onClose={() => setIsBillModalOpen(false)} size="5xl">
        <ModalHeader
          title="Enter Supplier Bill"
          subtitle="Posts to Accounts Payable & Inventory / General Ledger"
          icon={<Receipt className="h-4 w-4" />}
          tone="brand"
          onClose={() => setIsBillModalOpen(false)}
        />
        <form onSubmit={handleBillSubmit} className="flex min-h-0 flex-1 flex-col">
          {(() => {
            const billSubtotal = billLines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);
            const billUseTax = billLines.reduce(
              (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0) * ((Number(l.useTaxRate) || 0) / 100),
              0
            );
            const billGrandTotal = billSubtotal + billUseTax;
            const activeBillVendor = vendors.find(v => v.id === billVendorId);
            return (
              <>
                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_272px]">
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div className="sm:col-span-2">
                          <FormField label="Vendor" required>
                            <select value={billVendorId} onChange={e => setBillVendorId(Number(e.target.value))} className="app-input">
                              {vendors.map(v => <option key={v.id} value={v.id}>{v.companyName}</option>)}
                            </select>
                          </FormField>
                        </div>
                        <FormField label="Vendor Bill #">
                          <input
                            type="text"
                            value={billNumberInput}
                            onChange={e => setBillNumberInput(e.target.value)}
                            placeholder={billNumberPreview || 'Auto if blank'}
                            className="app-input-mono"
                          />
                          {billNumberPreview && (
                            <p className="mt-1 text-2xs font-mono text-brand-700 dark:text-brand-300">
                              Auto-generated number if blank: {billNumberPreview}
                            </p>
                          )}
                        </FormField>
                        <FormField label="Bill Date">
                          <input type="date" value={billDate} onChange={e => setBillDate(e.target.value)} className="app-input-mono" />
                        </FormField>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <FormField label="Currency">
                          <select
                            value={billCurrency}
                            onChange={e => {
                              setBillCurrency(e.target.value);
                              if (e.target.value === baseCurrency) setBillFxRate('1');
                              else {
                                const known = fxRateFor(e.target.value);
                                if (known) setBillFxRate(String(known));
                              }
                            }}
                            className="app-input"
                          >
                            {fxOptions.map(o => (
                              <option key={o.code} value={o.code}>{o.label}</option>
                            ))}
                          </select>
                        </FormField>
                        {billCurrency !== baseCurrency && (
                          <FormField label="FX Rate">
                            <input type="number" step="0.0001" value={billFxRate} onChange={e => setBillFxRate(e.target.value)} className="app-input-mono" />
                          </FormField>
                        )}
                        <FormField label="Memo">
                          <input type="text" value={billMemo} onChange={e => setBillMemo(e.target.value)} placeholder="Optional bill memo" className="app-input" />
                        </FormField>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="modal-section-title !mb-0">Expense / Inventory Receipt Lines</span>
                          <button
                            type="button"
                            onClick={() =>
                              setBillLines(prev => [
                                ...prev,
                                { itemId: '', accountId: expenseAndAssetAccts[0]?.id || 0, description: '', quantity: '1', unitCost: '0', useTaxRate: '0' },
                              ])
                            }
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 transition hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add Line
                          </button>
                        </div>
                        <div className="space-y-2">
                          {billLines.map((l, idx) => (
                            <div key={idx} className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
                              <div className="col-span-3">
                                <select
                                  value={l.itemId}
                                  onChange={e => {
                                    const it = stockableItems.find(x => String(x.id) === e.target.value);
                                    setBillLines(prev =>
                                      prev.map((row, i) =>
                                        i !== idx ? row : { ...row, itemId: e.target.value, description: it ? it.name : row.description }
                                      )
                                    );
                                  }}
                                  className="app-input !px-2 text-xs"
                                >
                                  <option value="">Expense Account Only</option>
                                  {stockableItems.map(it => (
                                    <option key={it.id} value={it.id}>{it.name} ({it.purchase_unit})</option>
                                  ))}
                                </select>
                              </div>
                              <div className="col-span-3">
                                <select
                                  value={l.accountId}
                                  onChange={e => setBillLines(prev => prev.map((r, i) => (i === idx ? { ...r, accountId: Number(e.target.value) } : r)))}
                                  className="app-input !px-2 text-xs"
                                >
                                  {expenseAndAssetAccts.map(a => (
                                    <option key={a.id} value={a.id}>{a.code} - {a.name}</option>
                                  ))}
                                </select>
                              </div>
                              <div className="col-span-2">
                                <input type="text" placeholder="Desc" value={l.description} onChange={e => setBillLines(prev => prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)))} className="app-input !px-2 text-xs" required />
                              </div>
                              <div className="col-span-1">
                                <input type="number" step="0.01" placeholder="Qty" value={l.quantity} onChange={e => setBillLines(prev => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))} className="app-input-mono !px-1.5 text-right text-xs" />
                              </div>
                              <div className="col-span-2">
                                <input type="number" step="0.01" placeholder="Cost" value={l.unitCost} onChange={e => setBillLines(prev => prev.map((r, i) => (i === idx ? { ...r, unitCost: e.target.value } : r)))} className="app-input-mono !px-1.5 text-right text-xs" />
                              </div>
                              <div className="col-span-1">
                                <input type="number" step="0.01" title="Use Tax %" placeholder="Tax%" value={l.useTaxRate} onChange={e => setBillLines(prev => prev.map((r, i) => (i === idx ? { ...r, useTaxRate: e.target.value } : r)))} className="app-input-mono !px-1 text-right text-xs" />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <aside className="modal-paper h-fit space-y-3 p-4 lg:sticky lg:top-0">
                      <div className="modal-section-title">Bill Preview</div>
                      <div className="space-y-1.5 text-caption">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Vendor</span>
                          <span className="truncate font-semibold text-slate-900 dark:text-white">{activeBillVendor?.companyName || '—'}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Bill #</span>
                          <span className="font-mono text-2xs text-slate-800 dark:text-slate-100">{billNumberInput || billNumberPreview || 'Auto'}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Date</span>
                          <span className="font-mono text-2xs text-slate-800 dark:text-slate-100">{billDate}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Currency</span>
                          <span className="font-mono text-2xs font-semibold text-slate-800 dark:text-slate-100">{billCurrency}</span>
                        </div>
                      </div>
                      <div className="space-y-1.5 border-t border-slate-200 pt-3 text-caption dark:border-white/10">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 dark:text-slate-400">Subtotal</span>
                          <span className="font-mono tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(billSubtotal, billCurrency)}</span>
                        </div>
                        {billUseTax > 0 && (
                          <div className="flex items-center justify-between text-amber-700 dark:text-amber-300">
                            <span>Use Tax</span>
                            <span className="font-mono tabular-nums">{formatCurrency(billUseTax, billCurrency)}</span>
                          </div>
                        )}
                        <div className="flex items-baseline justify-between border-t border-dashed border-slate-200 pt-2 dark:border-white/10">
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Total Payable</span>
                          <span className="font-mono text-lg font-bold tabular-nums text-brand-700 dark:text-brand-400">{formatCurrency(billGrandTotal, billCurrency)}</span>
                        </div>
                      </div>
                    </aside>
                  </div>
                </div>
                <footer className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-[22px] py-3.5 dark:border-white/10">
                  <span className="modal-status">
                    {activeBillVendor?.companyName || 'Select vendor'} · {billLines.length} line{billLines.length === 1 ? '' : 's'}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button type="button" onClick={() => setIsBillModalOpen(false)} className="btn btn-secondary modal-btn-secondary">Cancel</button>
                    <button type="submit" disabled={busy} className="btn modal-btn-primary">
                      {busy ? 'Posting...' : 'Post Bill to AP'}
                    </button>
                  </div>
                </footer>
              </>
            );
          })()}
        </form>
      </ModalShell>

      {/* CREATE PO MODAL */}
      <ModalShell open={isPoModalOpen} onClose={() => setIsPoModalOpen(false)} size="5xl">
        <ModalHeader
          title="Create Purchase Order"
          subtitle="Issue a formal purchase order to a supplier"
          icon={<FilePlus className="h-4 w-4" />}
          tone="brand"
          onClose={() => setIsPoModalOpen(false)}
        />
        <form onSubmit={handlePoSubmit} className="flex min-h-0 flex-1 flex-col">
          {(() => {
            const poGrandTotal = poLines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.rate) || 0), 0);
            const activePoVendor = vendors.find(v => v.id === poVendorId);
            return (
              <>
                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_272px]">
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <FormField label="Vendor">
                          <select value={poVendorId} onChange={e => setPoVendorId(Number(e.target.value))} className="app-input">
                            {vendors.map(v => <option key={v.id} value={v.id}>{v.companyName}</option>)}
                          </select>
                        </FormField>
                        <FormField label="Order Date">
                          <input type="date" value={poDate} onChange={e => setPoDate(e.target.value)} className="app-input-mono" />
                        </FormField>
                        <FormField label="Notes">
                          <input type="text" value={poNotes} onChange={e => setPoNotes(e.target.value)} placeholder="Delivery or terms note" className="app-input" />
                        </FormField>
                      </div>

                      <div className="surface overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="data-table min-w-[620px]">
                            <colgroup>
                              <col style={{ width: '6%' }} />
                              <col style={{ width: '40%' }} />
                              <col style={{ width: '12%' }} />
                              <col style={{ width: '16%' }} />
                              <col style={{ width: '18%' }} />
                              <col style={{ width: '8%' }} />
                            </colgroup>
                            <thead>
                              <tr>
                                <th className="text-center">Sn</th>
                                <th>Description</th>
                                <th className="text-center">Qty</th>
                                <th className="text-right">Unit Cost</th>
                                <th className="text-right">Amount</th>
                                <th className="text-center"></th>
                              </tr>
                            </thead>
                            <tbody>
                              {poLines.map((l, idx) => (
                                <tr key={idx} className="align-top">
                                  <td className="text-center font-mono text-2xs text-slate-400">{idx + 1}</td>
                                  <td>
                                    <select
                                      value={l.itemId}
                                      onChange={e => {
                                        const it = stockableItems.find(x => String(x.id) === e.target.value);
                                        setPoLines(prev =>
                                          prev.map((row, i) =>
                                            i === idx ? { ...row, itemId: e.target.value, description: it ? it.name : row.description } : row
                                          )
                                        );
                                      }}
                                      className="app-input"
                                    >
                                      <option value="">-- Custom Item --</option>
                                      {stockableItems.map(it => <option key={it.id} value={it.id}>{it.name}</option>)}
                                    </select>
                                    <input
                                      type="text"
                                      value={l.description}
                                      onChange={e => setPoLines(prev => prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row)))}
                                      placeholder="Line description"
                                      className="mt-1 w-full border-0 border-b border-transparent bg-transparent px-1 py-1 text-2xs text-slate-600 outline-none focus:border-brand-500 dark:text-slate-300"
                                      required
                                    />
                                  </td>
                                  <td>
                                    <input type="number" min="1" step="0.01" value={l.quantity} onChange={e => setPoLines(prev => prev.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row)))} className="app-input-mono text-center tabular-nums" />
                                  </td>
                                  <td>
                                    <input type="number" min="0" step="0.01" value={l.rate} onChange={e => setPoLines(prev => prev.map((row, i) => (i === idx ? { ...row, rate: e.target.value } : row)))} className="app-input-mono text-right tabular-nums" />
                                  </td>
                                  <td className="whitespace-nowrap text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                                    {formatCurrency((Number(l.quantity) || 0) * (Number(l.rate) || 0), currency)}
                                  </td>
                                  <td className="text-center">
                                    {poLines.length > 1 && (
                                      <button type="button" onClick={() => setPoLines(prev => prev.filter((_, i) => i !== idx))} className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40" title="Remove line">
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/[0.08] dark:bg-white/[0.03]">
                          <button
                            type="button"
                            onClick={() => setPoLines(prev => [...prev, { itemId: '', description: '', quantity: '1', rate: '0' }])}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 transition hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add Line
                          </button>
                          <div className="font-mono text-2xs text-slate-500 dark:text-slate-400">
                            {poLines.length} item{poLines.length === 1 ? '' : 's'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <aside className="modal-paper h-fit space-y-3 p-4 lg:sticky lg:top-0">
                      <div className="modal-section-title">Order Preview</div>
                      <div className="space-y-1.5 text-caption">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Supplier</span>
                          <span className="truncate font-semibold text-slate-900 dark:text-white">{activePoVendor?.companyName || '—'}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Order date</span>
                          <span className="font-mono text-2xs text-slate-800 dark:text-slate-100">{poDate}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Lines</span>
                          <span className="font-mono text-2xs text-slate-800 dark:text-slate-100">{poLines.length}</span>
                        </div>
                      </div>
                      <div className="border-t border-slate-200 pt-3 dark:border-white/10">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Order Total</span>
                          <span className="font-mono text-lg font-bold tabular-nums text-brand-700 dark:text-brand-400">{formatCurrency(poGrandTotal, currency)}</span>
                        </div>
                      </div>
                    </aside>
                  </div>
                </div>
                <footer className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-[22px] py-3.5 dark:border-white/10">
                  <span className="modal-status">
                    {activePoVendor?.companyName || 'Select supplier'} · {formatCurrency(poGrandTotal, currency)}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button type="button" onClick={() => setIsPoModalOpen(false)} className="btn btn-secondary modal-btn-secondary">Cancel</button>
                    <button type="submit" disabled={busy} className="btn modal-btn-primary">Save PO</button>
                  </div>
                </footer>
              </>
            );
          })()}
        </form>
      </ModalShell>

      {/* PAY BILLS MODAL */}
      <ModalShell open={isPayModalOpen} onClose={() => setIsPayModalOpen(false)} size="2xl">
        <ModalHeader
          title="Pay Supplier Bills"
          icon={<DollarSign className="h-4 w-4" />}
          tone="emerald"
          onClose={() => setIsPayModalOpen(false)}
        />
        <form onSubmit={handlePayBillsSubmit} className="flex min-h-0 flex-1 flex-col">
          <ModalBody className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Vendor">
                <select value={payVendorId} onChange={e => { setPayVendorId(Number(e.target.value)); setPayAllocs({}); }} className="app-input">
                  {vendors.map(v => <option key={v.id} value={v.id}>{v.companyName}</option>)}
                </select>
              </FormField>
              <FormField label="Pay From Bank Account">
                <select value={payBankAcctId} onChange={e => setPayBankAcctId(Number(e.target.value))} className="app-input">
                  {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.code} - {b.name}</option>)}
                </select>
              </FormField>
              <FormField label="Payment Date">
                <input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} className="app-input font-mono" />
              </FormField>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Check # (optional)">
                <input type="text" value={payCheckNum} onChange={e => setPayCheckNum(e.target.value)} placeholder="Auto-sequence if blank" className="app-input font-mono" />
              </FormField>
              <FormField label="Currency">
                <select
                  value={payCurrency}
                  onChange={e => {
                    setPayCurrency(e.target.value);
                    if (e.target.value === baseCurrency) setPayFxRate('1');
                    else {
                      const known = fxRateFor(e.target.value);
                      if (known) setPayFxRate(String(known));
                    }
                  }}
                  className="app-input"
                >
                  {fxOptions.map(o => (
                    <option key={o.code} value={o.code}>{o.code}</option>
                  ))}
                </select>
              </FormField>
              {payCurrency !== baseCurrency && (
                <FormField label="FX Rate">
                  <input type="number" step="0.0001" value={payFxRate} onChange={e => setPayFxRate(e.target.value)} className="app-input font-mono" />
                </FormField>
              )}
            </div>

            <div className="surface overflow-hidden">
              <div className="surface-header text-2xs font-bold uppercase tracking-wider text-slate-500">Open Bills for Vendor</div>
              <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06] max-h-48 overflow-y-auto">
                {openBillsForPayVendor.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">No open bills for selected vendor.</div>
                ) : (
                  openBillsForPayVendor.map(b => (
                    <div key={b.id} className="p-2.5 flex items-center justify-between">
                      <div>
                        <RecordNumberLink
                          number={b.billNumber}
                          onClick={() => {
                            setIsPayModalOpen(false);
                            openBillRecord({ billId: b.id, billNumber: b.billNumber, tab: 'bills' });
                          }}
                        />
                        <div className="text-2xs text-slate-500">Due {b.dueDate} · Balance: {formatCurrency(b.balanceDue, currency)}</div>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        value={payAllocs[b.id] || ''}
                        placeholder="0.00"
                        onChange={e => setPayAllocs(prev => ({ ...prev, [b.id]: e.target.value }))}
                        className="app-input !w-32 text-right font-mono tabular-nums"
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          </ModalBody>
          <ModalFooter
            right={
              <>
                <Button variant="secondary" onClick={() => setIsPayModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="emerald" disabled={busy}>
                  {busy ? 'Disbursing...' : 'Post Payment & Check'}
                </Button>
              </>
            }
          />
        </form>
      </ModalShell>

      {/* VENDOR CREDIT & APPLY MODALS */}
      <ModalShell open={isVcModalOpen} onClose={() => setIsVcModalOpen(false)} size="md">
        <ModalHeader
          title="Record Vendor Credit"
          icon={<Receipt className="h-4 w-4" />}
          onClose={() => setIsVcModalOpen(false)}
        />
        <form onSubmit={handleCreateVc} className="flex min-h-0 flex-1 flex-col">
          <ModalBody className="space-y-4">
            <FormField label="Vendor">
              <select value={vcVendorId} onChange={e => setVcVendorId(Number(e.target.value))} className="app-input">
                {vendors.map(v => <option key={v.id} value={v.id}>{v.companyName}</option>)}
              </select>
            </FormField>
            <FormField label="Description" required>
              <input type="text" value={vcDesc} onChange={e => setVcDesc(e.target.value)} className="app-input" required />
            </FormField>
            <FormField label="Credit Amount" required>
              <input type="number" step="0.01" value={vcAmount} onChange={e => setVcAmount(e.target.value)} className="app-input font-mono tabular-nums" required />
            </FormField>
          </ModalBody>
          <ModalFooter
            right={
              <>
                <Button variant="secondary" onClick={() => setIsVcModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={busy}>Post Vendor Credit</Button>
              </>
            }
          />
        </form>
      </ModalShell>

      <ModalShell open={Boolean(applyVcTarget)} onClose={() => setApplyVcTarget(null)} size="md">
        <ModalHeader
          title={`Apply ${applyVcTarget?.creditNumber ?? ''} to Bill`}
          icon={<Receipt className="h-4 w-4" />}
          onClose={() => setApplyVcTarget(null)}
        />
        {applyVcTarget && (
          <form onSubmit={handleApplyVc} className="flex min-h-0 flex-1 flex-col">
            <ModalBody className="space-y-4">
              <FormField label="Open Vendor Bill" required>
                <select value={applyVcBillId} onChange={e => setApplyVcBillId(Number(e.target.value))} className="app-input" required>
                  <option value={0}>Select bill...</option>
                  {bills
                    .filter(b => b.vendorId === applyVcTarget.vendorId && b.status !== 'voided' && b.balanceDue > 0)
                    .map(b => (
                      <option key={b.id} value={b.id}>{b.billNumber} (Due: {formatCurrency(b.balanceDue, currency)})</option>
                    ))}
                </select>
              </FormField>
              <FormField label="Amount" required>
                <input type="number" step="0.01" value={applyVcAmt} onChange={e => setApplyVcAmt(e.target.value)} className="app-input font-mono tabular-nums" required />
              </FormField>
            </ModalBody>
            <ModalFooter
              right={
                <>
                  <Button variant="secondary" onClick={() => setApplyVcTarget(null)}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={busy || !applyVcBillId}>Apply Credit</Button>
                </>
              }
            />
          </form>
        )}
      </ModalShell>

      {/* NEW REQUISITION MODAL */}
      <ModalShell open={isReqModalOpen} onClose={() => setIsReqModalOpen(false)} size="md">
        <ModalHeader
          title="New Purchase Requisition"
          icon={<ClipboardList className="h-4 w-4" />}
          onClose={() => setIsReqModalOpen(false)}
        />
        <form onSubmit={handleRequisitionSubmit} className="flex min-h-0 flex-1 flex-col">
          <ModalBody className="space-y-4">
            <FormField label="Preferred Vendor (optional)">
              <select value={reqVendorId} onChange={e => setReqVendorId(Number(e.target.value))} className="app-input">
                <option value={0}>No preference</option>
                {vendors.map(v => (
                  <option key={v.id} value={v.id}>{v.companyName}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Stock Item (optional)">
              <select
                value={reqItemId}
                onChange={e => {
                  const it = stockableItems.find(x => String(x.id) === e.target.value);
                  setReqItemId(e.target.value);
                  if (it) {
                    setReqDesc(it.name);
                    setReqCost(String(Number(it.unit_cost || 0)));
                  }
                }}
                className="app-input"
              >
                <option value="">Custom line</option>
                {stockableItems.map(it => (
                  <option key={it.id} value={it.id}>{it.name}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Description" required>
              <input type="text" value={reqDesc} onChange={e => setReqDesc(e.target.value)} className="app-input" required />
            </FormField>
            <div className="grid grid-cols-3 gap-2">
              <FormField label="Quantity" required>
                <input type="number" step="0.001" value={reqQty} onChange={e => setReqQty(e.target.value)} className="app-input app-input-mono" required />
              </FormField>
              <FormField label="Est. Unit Cost">
                <input type="number" step="0.01" value={reqCost} onChange={e => setReqCost(e.target.value)} className="app-input app-input-mono" />
              </FormField>
              <FormField label="Needed By">
                <input type="date" value={reqNeededBy} onChange={e => setReqNeededBy(e.target.value)} className="app-input app-input-mono" />
              </FormField>
            </div>
            <FormField label="Justification / Notes">
              <input type="text" value={reqNotes} onChange={e => setReqNotes(e.target.value)} className="app-input" />
            </FormField>
          </ModalBody>
          <ModalFooter
            right={
              <>
                <Button variant="secondary" onClick={() => setIsReqModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={busy}>
                  {busy ? 'Submitting…' : 'Submit Requisition'}
                </Button>
              </>
            }
          />
        </form>
      </ModalShell>

      {/* CONVERT REQUISITION TO PO */}
      <ModalShell open={Boolean(convertTarget)} onClose={() => setConvertTarget(null)} size="md">
        <ModalHeader
          title={`Convert ${convertTarget?.requisitionNumber ?? ''} to Purchase Order`}
          icon={<FilePlus className="h-4 w-4" />}
          onClose={() => setConvertTarget(null)}
        />
        {convertTarget && (
          <form onSubmit={handleConvertRequisition} className="flex min-h-0 flex-1 flex-col">
            <ModalBody className="space-y-4">
              <FormField label="Supplier" required>
                <select value={convertVendorId} onChange={e => setConvertVendorId(Number(e.target.value))} className="app-input" required>
                  <option value={0}>Select supplier…</option>
                  {vendors.map(v => (
                    <option key={v.id} value={v.id}>{v.companyName}</option>
                  ))}
                </select>
              </FormField>
              <p className="text-2xs text-slate-500">
                The approved requisition lines are copied onto a new open purchase order. Rates fall back to each line&apos;s estimated unit cost.
              </p>
            </ModalBody>
            <ModalFooter
              right={
                <>
                  <Button variant="secondary" onClick={() => setConvertTarget(null)}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={busy || !convertVendorId}>
                    {busy ? 'Converting…' : 'Create Purchase Order'}
                  </Button>
                </>
              }
            />
          </form>
        )}
      </ModalShell>

      {/* RECORD GOODS RECEIPT */}
      <ModalShell open={isGrModalOpen} onClose={() => setIsGrModalOpen(false)} size="md">
        <ModalHeader
          title="Record Goods Receipt"
          icon={<PackageCheck className="h-4 w-4" />}
          tone="emerald"
          onClose={() => setIsGrModalOpen(false)}
        />
        <form onSubmit={handleGoodsReceiptSubmit} className="flex min-h-0 flex-1 flex-col">
          <ModalBody className="space-y-4">
            <FormField label="Open Purchase Order" required>
              <select value={grPoId} onChange={e => setGrPoId(Number(e.target.value))} className="app-input" required>
                <option value={0}>Select purchase order…</option>
                {purchaseOrders
                  .filter(p => p.status !== 'closed' && p.status !== 'cancelled')
                  .map(p => (
                    <option key={p.id} value={p.id}>
                      {p.poNumber} · {p.vendorName} · {formatCurrency(p.total, currency)}
                    </option>
                  ))}
              </select>
            </FormField>
            <FormField label="Receipt Notes">
              <input type="text" value={grNotes} onChange={e => setGrNotes(e.target.value)} className="app-input" placeholder="Delivery note, condition, short-shipped lines…" />
            </FormField>
            <p className="text-2xs text-slate-500">
              Remaining open quantities are received into stock with no journal entry. The supplier bill is posted separately.
            </p>
          </ModalBody>
          <ModalFooter
            right={
              <>
                <Button variant="secondary" onClick={() => setIsGrModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="emerald" disabled={busy || !grPoId}>
                  {busy ? 'Recording…' : 'Post Receipt'}
                </Button>
              </>
            }
          />
        </form>
      </ModalShell>

      {matchModalBill && (
        <ThreeWayMatchInspectionModal
          bill={matchModalBill}
          isOpen={true}
          onClose={() => setMatchModalBill(null)}
          onSuccess={() => { setMatchModalBill(null); void loadData(); }}
        />
      )}

      {isBatchPayModalOpen && (
        <BatchPaymentRunModal
          isOpen={isBatchPayModalOpen}
          onClose={() => setIsBatchPayModalOpen(false)}
          onSuccess={() => { setIsBatchPayModalOpen(false); void loadData(); }}
          bills={bills}
          bankAccounts={accounts
            .filter((a: any) => String(a.account_type || a.accountType || a.type || '').toLowerCase() === 'bank')
            .map((a: any) => ({ id: a.id, name: a.name || a.accountName || `Account ${a.id}`, code: a.code || a.accountCode }))}
        />
      )}
      <TransactionDetailDrawer
        open={Boolean(detailBill)}
        onClose={() => setDetailBill(null)}
        backLabel="Bills"
        title={detailBill ? `Bill ${detailBill.billNumber}` : 'Bill'}
        number={detailBill?.billNumber}
        typeLabel="Purchase Bill"
        subtitle={detailBill ? `${detailBill.vendorName || 'Vendor'} · Issued ${detailBill.billDate} · Due ${detailBill.dueDate || '—'}` : undefined}
        onPrint={detailBill ? () => window.print() : undefined}
        sendPayload={
          detailBill
            ? {
                documentType: 'Vendor Bill',
                documentNumber: detailBill.billNumber,
                recipientName: detailBill.vendorName || undefined,
                amountLabel: formatCurrency(detailBill.total, currency),
                statusLabel: detailBill.status,
                dateLabel: detailBill.billDate,
                summaryText: `Balance due: ${formatCurrency(detailBill.balanceDue, currency)} (Due ${detailBill.dueDate || '—'})`,
              }
            : null
        }
        statusBadge={
          detailBill ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-bold bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {detailBill.status}
            </span>
          ) : null
        }
        sections={detailBill ? buildBillSections(detailBill, currency) : []}
        actions={detailBill ? renderBillActions(detailBill) : null}
        audit={
          <p className="text-2xs text-slate-500">
            Record-scoped audit requires a backend enhancement (see Phase 3A.1); no client-side filtering of the
            company-wide log is performed.
          </p>
        }
      />

      <TransactionDetailDrawer
        open={Boolean(detailBillPayment)}
        onClose={() => setDetailBillPayment(null)}
        backLabel="Payments"
        title={detailBillPayment ? `Supplier Payment ${detailBillPayment.paymentNumber}` : 'Supplier Payment'}
        number={detailBillPayment?.paymentNumber}
        typeLabel="Supplier Payment"
        subtitle={detailBillPayment ? `${detailBillPayment.vendorName || 'Vendor'} · ${detailBillPayment.paymentDate}` : undefined}
        onPrint={detailBillPayment ? () => window.print() : undefined}
        sendPayload={
          detailBillPayment
            ? {
                documentType: 'Remittance Advice',
                documentNumber: detailBillPayment.paymentNumber,
                recipientName: detailBillPayment.vendorName || undefined,
                amountLabel: formatCurrency(Number(detailBillPayment.amount || 0), currency),
                statusLabel: detailBillPayment.isVoided ? 'Voided' : 'Posted',
                dateLabel: detailBillPayment.paymentDate,
              }
            : null
        }
        statusBadge={
          detailBillPayment ? (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-bold ${
                detailBillPayment.isVoided
                  ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              }`}
            >
              {detailBillPayment.isVoided ? 'voided' : 'posted'}
            </span>
          ) : null
        }
        sections={detailBillPayment ? buildBillPaymentSections(detailBillPayment, currency) : []}
        actions={detailBillPayment ? renderBillPaymentActions(detailBillPayment) : null}
        audit={
          <p className="text-2xs text-slate-500">
            Record-scoped audit requires a backend enhancement (see Phase 3A.1).
          </p>
        }
      />

      <TransactionDetailDrawer
        open={Boolean(detailPo)}
        onClose={() => setDetailPo(null)}
        backLabel="Purchase Orders"
        title={detailPo ? `Purchase Order ${detailPo.poNumber}` : 'Purchase Order'}
        number={detailPo?.poNumber}
        typeLabel="Purchase Order"
        subtitle={detailPo ? `${detailPo.vendorName || 'Vendor'} · Order date ${detailPo.poDate}${detailPo.expectedDate ? ` · Expected ${detailPo.expectedDate}` : ''}` : undefined}
        onPrint={detailPo ? () => window.print() : undefined}
        sendPayload={
          detailPo
            ? {
                documentType: 'Purchase Order',
                documentNumber: detailPo.poNumber,
                recipientName: detailPo.vendorName || undefined,
                recipientEmail: vendors.find(v => v.id === detailPo.vendorId)?.email || '',
                recipientPhone: vendors.find(v => v.id === detailPo.vendorId)?.phone || '',
                amountLabel: formatCurrency(Number(detailPo.total || 0), currency),
                statusLabel: detailPo.status,
                dateLabel: detailPo.poDate,
                summaryText: Array.isArray(detailPo.lines) && detailPo.lines.length > 0
                  ? `Order lines (${detailPo.lines.length}):\n${detailPo.lines.map((l: any, i: number) => `${i + 1}. ${l.description || l.itemName} — Qty ${l.quantity} × ${formatCurrency(Number(l.unitCost || 0), currency)}`).join('\n')}`
                  : detailPo.memo || undefined,
              }
            : null
        }
        statusBadge={
          detailPo ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-2xs font-bold uppercase text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
              {detailPo.status}
            </span>
          ) : null
        }
        actions={
          detailPo && canWrite && detailPo.status !== 'closed' && detailPo.status !== 'cancelled' ? (
            <>
              <button
                type="button"
                onClick={async () => {
                  const po = detailPo;
                  setBusy(true);
                  setErrorMsg(null);
                  try {
                    const res = await commercialApi.receivePurchaseOrder(po.id, {});
                    triggerShortcutNotice(`Received ${po.poNumber} -> Bill ${res.bill?.billNumber}`);
                    setDetailPo(null);
                    await loadData();
                  } catch (err: any) {
                    setErrorMsg(err?.message);
                    triggerShortcutNotice(err?.message || 'Receive failed', 'error');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="btn btn-emerald btn-sm"
              >
                <PackageCheck className="h-3.5 w-3.5" /> Receive to Bill
              </button>
              <button
                type="button"
                onClick={async () => {
                  const po = detailPo;
                  setBusy(true);
                  setErrorMsg(null);
                  try {
                    const res = await commercialApi.createBillFromPurchaseOrder(po.id, {});
                    triggerShortcutNotice(`Billed ${po.poNumber} -> Bill ${res.bill?.billNumber || ''} (3-way match)`);
                    setDetailPo(null);
                    await loadData();
                  } catch (err: any) {
                    setErrorMsg(err?.message);
                    triggerShortcutNotice(err?.message || 'Could not bill this purchase order', 'error');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="btn btn-secondary btn-sm"
              >
                3-Way Match Bill
              </button>
            </>
          ) : null
        }
        sections={
          detailPo
            ? [
                {
                  key: 'lines',
                  title: 'Purchase order items',
                  content:
                    Array.isArray(detailPo.lines) && detailPo.lines.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="data-table w-full">
                          <thead>
                            <tr>
                              <th className="w-10">SN</th>
                              <th>Description</th>
                              <th className="text-right">Qty</th>
                              <th className="text-right">Unit Cost</th>
                              <th className="text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailPo.lines.map((l: any, idx: number) => (
                              <tr key={l.id ?? idx}>
                                <td className="font-mono text-slate-500">{idx + 1}</td>
                                <td className="font-medium">{l.description || l.itemName || 'Line item'}</td>
                                <td className="text-right font-mono">{Number(l.quantity || 0)}</td>
                                <td className="text-right font-mono">{formatCurrency(Number(l.unitCost || 0), currency)}</td>
                                <td className="text-right font-mono font-semibold">
                                  {formatCurrency(Number(l.lineTotal ?? Number(l.quantity || 0) * Number(l.unitCost || 0)), currency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">Order total {formatCurrency(Number(detailPo.total || 0), currency)} — no itemized line snapshot attached.</p>
                    ),
                },
                {
                  key: 'vendor',
                  title: 'Supplier',
                  fields: [
                    { label: 'Vendor', value: detailPo.vendorName || '—', span: 2 },
                    { label: 'Email', value: vendors.find(v => v.id === detailPo.vendorId)?.email || '—', span: 2 },
                    { label: 'Phone', value: vendors.find(v => v.id === detailPo.vendorId)?.phone || '—', span: 2 },
                  ],
                },
                {
                  key: 'amounts',
                  title: 'Commercial & totals',
                  fields: [
                    { label: 'PO Date', value: detailPo.poDate || '—', mono: true },
                    { label: 'Expected', value: detailPo.expectedDate || '—', mono: true },
                    { label: 'Status', value: String(detailPo.status || '—').toUpperCase() },
                    { label: 'Total', value: formatCurrency(Number(detailPo.total || 0), currency), mono: true, tone: 'teal' },
                    ...(detailPo.memo ? [{ label: 'Memo', value: detailPo.memo, span: 2 as const }] : []),
                  ],
                },
              ]
            : []
        }
      />

      {billContextMenu && (
        <TransactionContextMenu
          actions={billContextMenu.resolved}
          point={billContextMenu.point}
          label="Actions"
          executionContext={billContextMenu.ctx}
          idempotencyRecordKey={billContextMenu.record.id}
          notify={(m, t) => triggerShortcutNotice(m, t)}
          onClose={() => setBillContextMenu(null)}
          onExecuteAction={async (action) => {
            const def = action.definition;
            const ctx = billContextMenu.ctx;
            if (def.confirmation) {
              const conf = typeof def.confirmation === 'function' ? def.confirmation(ctx, def) : def.confirmation;
              if (conf) {
                const res = await confirmActionModal(conf);
                if (!res.confirmed) return;
                if (typeof def.execute === 'function') {
                  await def.execute(ctx, { notify: (m, t) => triggerShortcutNotice(m, t), reason: res.reason });
                }
                return;
              }
            }
            if (typeof def.execute === 'function') {
              await def.execute(ctx, { notify: (m, t) => triggerShortcutNotice(m, t) });
            }
          }}
        />
      )}
    </PageShell>
  );
};
