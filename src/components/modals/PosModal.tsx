import React, { useEffect, useMemo, useState } from 'react';
import { AiAssistPanel } from '../ai/AiAssistPanel';
import {
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { ApiPosCatalog, smartOpsApi } from '../../services/smartOpsApi';
import { useAccounting } from '../../context/AccountingContext';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency } from '../../utils/currency';
import { InlineAlert, ModalHeader, ModalShell } from '../common/ui';
import { OnlineStatusBanner } from '../pos/OnlineStatusBanner';
import { printingApi } from '../../services/printingApi';
import { QuickPrintJobModal, type QuickPrintJobDraft } from './QuickPrintJobModal';
import { normalizePhoneToInternational, type WhatsAppDeliveryState } from '../../shared/whatsapp';
import type { WhatsAppDeliveryDto } from '../../services/whatsappApi';
import {
  confirmWhatsAppSent,
  deliverViaWhatsApp,
  generatePdfFileFromPrimeDoc,
  markWhatsAppCancelled,
  openWhatsAppConversation,
  resolveCountryContextFromProfile,
} from '../../services/whatsappDelivery';

interface CartLine {
  key: string;
  itemId?: number;
  variantId?: number;
  description: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  isTaxable: boolean;
  /** A desk print job: quantity and price are fixed by its costing preview. */
  quickPrint?: QuickPrintJobDraft;
}

type TenderMode = 'cash' | 'mobile_money' | 'card' | 'bank_transfer' | 'split' | 'on_account';
type TenderMethodLabel = 'Cash' | 'Mobile Money' | 'Card' | 'Bank Transfer';

interface SplitTenderRow {
  key: string;
  tenderMethod: TenderMethodLabel;
  depositAccountId: string;
  amount: string;
  referenceNumber: string;
}

export const PosModal: React.FC = () => {
  const {
    isPosModalOpen,
    setIsPosModalOpen,
    companyProfile,
    triggerShortcutNotice,
    openDocumentPreview,
  } = useAccounting();
  const { user: authUser } = useAuth();

  const [catalog, setCatalog] = useState<ApiPosCatalog | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Catalog Browse / Orders History Tab
  const [catalogTab, setCatalogTab] = useState<'all' | 'printing_service' | 'printed_product' | 'stationery' | 'orders'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Quick Photocopy / Print job capture
  const [showQuickPrint, setShowQuickPrint] = useState(false);

  // Custom Quick Item Form
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customDesc, setCustomDesc] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');

  // Cart & Customer State
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [walkInName, setWalkInName] = useState('Walk-In Cash Customer');
  const [walkInPhone, setWalkInPhone] = useState('');

  // Promo, Referral, Tax
  const [promoCode, setPromoCode] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [taxRate, setTaxRate] = useState('16');
  const [isTaxExempt, setIsTaxExempt] = useState(false);

  // Server Pricing Preview
  const [preview, setPreview] = useState<{
    grossSubtotal: number;
    promoApplied: { id: number; code: string; name: string } | null;
    promoDiscount: number;
    referralApplied: { id: number; code: string; referrerName: string; rewardAmount: number } | null;
    referralDiscount: number;
    totalDiscount: number;
    netSubtotal: number;
    taxAmount: number;
    total: number;
  } | null>(null);

  // Payment Tender State
  const [tenderMode, setTenderMode] = useState<TenderMode>('cash');
  const [depositAccountId, setDepositAccountId] = useState('');
  const [amountTendered, setAmountTendered] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [splitTenders, setSplitTenders] = useState<SplitTenderRow[]>([]);
  const [sendWhatsAppReceipt, setSendWhatsAppReceipt] = useState(true);
  const [notes, setNotes] = useState('');

  // Checkout & Post-Sale State
  const [submitting, setSubmitting] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<ApiPosCatalog['recentOrders'][number] | null>(
    null
  );
  const [confirmVoidId, setConfirmVoidId] = useState<number | null>(null);
  const [receiptPhoneInput, setReceiptPhoneInput] = useState('');
  const [receiptDeliveryBusy, setReceiptDeliveryBusy] = useState(false);
  const [receiptDeliveryState, setReceiptDeliveryState] = useState<WhatsAppDeliveryState | null>(null);
  const [receiptDeliveryRecord, setReceiptDeliveryRecord] = useState<WhatsAppDeliveryDto | null>(null);
  const [receiptLaunchUrl, setReceiptLaunchUrl] = useState<string | null>(null);
  const [receiptDeliveryError, setReceiptDeliveryError] = useState<string | null>(null);

  const currency = catalog?.company.currencySymbol || companyProfile.currency || 'K';
  const countryContext = useMemo(
    () => resolveCountryContextFromProfile(companyProfile),
    [companyProfile]
  );

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await smartOpsApi.getPosCatalog();
      setCatalog(data);
      setTaxRate(String(data.company.defaultTaxRate ?? 16));
      if (data.posSettings?.defaultWalkInName) {
        setWalkInName(prev =>
          prev === 'Walk-In Cash Customer' || !prev.trim()
            ? data.posSettings!.defaultWalkInName
            : prev
        );
      }
      if (typeof data.posSettings?.defaultSendWhatsAppReceipt === 'boolean') {
        setSendWhatsAppReceipt(data.posSettings.defaultSendWhatsAppReceipt);
      }
      if (data.acceptedMethods) {
        const am = data.acceptedMethods;
        const allowSplit = data.posSettings?.allowSplitPayments ?? true;
        const allowedMap: Record<TenderMode, boolean> = {
          cash: am.cash !== false,
          mobile_money: am.mobile_money !== false,
          card: am.card !== false,
          bank_transfer: am.bank_transfer !== false,
          on_account: am.on_account !== false,
          split: allowSplit,
        };
        setTenderMode(prev => {
          if (allowedMap[prev]) return prev;
          const fallback = (Object.keys(allowedMap) as TenderMode[]).find(k => allowedMap[k]);
          return fallback || 'cash';
        });
      }
      if (data.depositAccounts.length > 0 && !depositAccountId) {
        const cashAcct =
          data.depositAccounts.find(a => a.code === '1050') ||
          data.depositAccounts.find(a => a.code === '1010') ||
          data.depositAccounts[0];
        setDepositAccountId(String(cashAcct.id));
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load POS catalog');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isPosModalOpen) {
      setCompletedOrder(null);
      setConfirmVoidId(null);
      loadCatalog();
    }
  }, [isPosModalOpen]);

  // Auto-select sensible default deposit account when tender mode switches
  useEffect(() => {
    if (!catalog) return;
    const accts = catalog.depositAccounts;
    if (tenderMode === 'cash') {
      const a = accts.find(x => x.code === '1050') || accts.find(x => x.code === '1010') || accts[0];
      if (a) setDepositAccountId(String(a.id));
    } else if (tenderMode === 'mobile_money' || tenderMode === 'card') {
      const a = accts.find(x => x.code === '1030') || accts.find(x => x.code === '1010') || accts[0];
      if (a) setDepositAccountId(String(a.id));
    } else if (tenderMode === 'bank_transfer') {
      const a = accts.find(x => x.code === '1010') || accts[0];
      if (a) setDepositAccountId(String(a.id));
    }
  }, [tenderMode, catalog]);

  // Live debounced POS preview calculation from backend
  useEffect(() => {
    if (!isPosModalOpen || cart.length === 0) {
      setPreview(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await smartOpsApi.previewPos({
          lines: cart.map(l => ({
            itemId: l.itemId,
            variantId: l.variantId,
            description: l.description,
            quantity: l.quantity,
            rate: l.unitPrice,
            taxable: l.isTaxable,
          })),
          promoCode: promoCode.trim() || undefined,
          referralCode: referralCode.trim() || undefined,
          taxRate: Number(taxRate) || 0,
          isTaxExempt,
        });
        setPreview(res);
      } catch {
        // Fallback local estimate if user is mid-typing an invalid code
        const gross = cart.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
        const taxable = isTaxExempt
          ? 0
          : cart.reduce((s, l) => s + (l.isTaxable ? l.quantity * l.unitPrice : 0), 0);
        const tax = Math.round(taxable * ((Number(taxRate) || 0) / 100) * 100) / 100;
        setPreview({
          grossSubtotal: gross,
          promoApplied: null,
          promoDiscount: 0,
          referralApplied: null,
          referralDiscount: 0,
          totalDiscount: 0,
          netSubtotal: gross,
          taxAmount: tax,
          total: gross + tax,
        });
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isPosModalOpen, cart, promoCode, referralCode, taxRate, isTaxExempt]);

  const filteredItems = useMemo(() => {
    if (!catalog) return [];
    const q = searchQuery.toLowerCase().trim();
    return catalog.items.filter(item => {
      if (catalogTab !== 'all' && catalogTab !== 'orders' && item.itemType !== catalogTab) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.variants.some(v => v.variantName.toLowerCase().includes(q))
      );
    });
  }, [catalog, catalogTab, searchQuery]);

  const addItemToCart = (
    item: ApiPosCatalog['items'][number],
    variant?: ApiPosCatalog['items'][number]['variants'][number]
  ) => {
    const key = variant ? `item-${item.id}-var-${variant.id}` : `item-${item.id}`;
    const desc = variant ? `${item.name} (${variant.variantName})` : item.name;
    const price = variant ? variant.salesPrice : item.salesPrice;
    const sku = variant ? variant.sku || item.sku : item.sku;

    setCart(prev => {
      const existing = prev.find(l => l.key === key);
      if (existing) {
        return prev.map(l => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          key,
          itemId: item.id,
          variantId: variant?.id,
          description: desc,
          sku,
          quantity: 1,
          unitPrice: price,
          isTaxable: item.isTaxable,
        },
      ];
    });
  };

  const handleAddCustomLine = (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(customPrice);
    const qty = Number(customQty) || 1;
    if (!customDesc.trim() || !(price >= 0)) return;
    setCart(prev => [
      ...prev,
      {
        key: `custom-${Date.now()}`,
        description: customDesc.trim(),
        sku: 'CUSTOM',
        quantity: qty,
        unitPrice: price,
        isTaxable: true,
      },
    ]);
    setCustomDesc('');
    setCustomPrice('');
    setCustomQty('1');
    setShowCustomForm(false);
  };

  const addQuickPrintJob = (draft: QuickPrintJobDraft) => {
    const jobLabel =
      draft.jobType === 'quick_photocopy'
        ? 'Quick Photocopy'
        : draft.jobType === 'type_and_printing'
        ? 'Type & Print'
        : 'General Print';
    setCart(prev => [
      ...prev,
      {
        key: `qp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        description: `${jobLabel} — ${draft.title} (${draft.pages} pp × ${draft.copies} copies, ${
          draft.printSide
        } · ${draft.estimate.sheetsUsed.toLocaleString()} sheets)`,
        sku: 'PRINT-JOB',
        quantity: 1,
        unitPrice: draft.estimate.sellingPriceTotal,
        isTaxable: true,
        quickPrint: draft,
      },
    ]);
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart(prev =>
      prev
        .map(l => (l.key === key ? { ...l, quantity: Math.max(0, l.quantity + delta) } : l))
        .filter(l => l.quantity > 0)
    );
  };

  const updateCartPrice = (key: string, nextPrice: number) => {
    setCart(prev =>
      prev.map(l => (l.key === key ? { ...l, unitPrice: Math.max(0, nextPrice) } : l))
    );
  };

  const handleSelectCustomer = (cid: string) => {
    setCustomerId(cid);
    const found = catalog?.customers.find(c => String(c.id) === cid);
    if (found) {
      setIsTaxExempt(Boolean(found.isTaxExempt));
    }
  };

  const totalDue = preview?.total ?? 0;
  const parsedTendered = Number(amountTendered) || 0;
  const cashChangeDue =
    tenderMode === 'cash' && parsedTendered > totalDue
      ? Math.round((parsedTendered - totalDue) * 100) / 100
      : 0;

  const initSplitMode = () => {
    setTenderMode('split');
    const half = Math.round((totalDue / 2) * 100) / 100;
    const rem = Math.round((totalDue - half) * 100) / 100;
    const cashAcct =
      catalog?.depositAccounts.find(a => a.code === '1050')?.id ??
      catalog?.depositAccounts[0]?.id ??
      '';
    const mobAcct =
      catalog?.depositAccounts.find(a => a.code === '1030')?.id ??
      catalog?.depositAccounts[0]?.id ??
      '';
    setSplitTenders([
      {
        key: `st-${Date.now()}-1`,
        tenderMethod: 'Cash',
        depositAccountId: String(cashAcct),
        amount: String(half),
        referenceNumber: '',
      },
      {
        key: `st-${Date.now()}-2`,
        tenderMethod: 'Mobile Money',
        depositAccountId: String(mobAcct),
        amount: String(rem),
        referenceNumber: '',
      },
    ]);
  };

  const splitSum = splitTenders.reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const splitRemaining = Math.round((totalDue - splitSum) * 100) / 100;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (tenderMode === 'split' && Math.abs(splitRemaining) > 0.01) {
      triggerShortcutNotice('Split tender legs must equal the exact total due', 'warning');
      return;
    }
    if (tenderMode === 'cash' && amountTendered && parsedTendered < totalDue) {
      triggerShortcutNotice('Cash tendered is less than total due', 'warning');
      return;
    }

    setSubmitting(true);
    setError(null);
    const postedJobs: number[] = [];
    try {
      // Post every desk print job to production (material issue to WIP) before the
      // sale is finalised, so the ticket sells real cost and the stock movement
      // happens once, on the server.
      for (const line of cart) {
        if (!line.quickPrint) continue;
        const draft = line.quickPrint;
        const { job } = await printingApi.postQuickPrintJob({
          jobType: draft.jobType,
          customerId: customerId ? Number(customerId) : null,
          customerName: !customerId ? walkInName.trim() || 'Walk-In Cash Customer' : undefined,
          title: draft.title,
          pages: draft.pages,
          copies: draft.copies,
          printSide: draft.printSide,
          rawPaperItemId: Number(draft.rawPaperItemId),
          rawTonerItemId: Number(draft.rawTonerItemId),
          typingFeeMode: 'per_page',
          typingFeeRate: draft.jobType === 'type_and_printing' ? draft.extraCostPerPage : 0,
          manualSellingPricePerSheet: draft.sellingPricePerSheet,
          jobDate: draft.date,
          notes: draft.notes ?? null,
          idempotencyKey: `pos-quick-${line.key}`,
        });
        const jobId = Number(job?.id);
        if (Number.isInteger(jobId) && jobId > 0) postedJobs.push(jobId);
      }

      const payload: Record<string, unknown> = {
        customerId: customerId ? Number(customerId) : undefined,
        walkInCustomerName: !customerId ? walkInName.trim() || 'Walk-In Cash Customer' : undefined,
        walkInCustomerPhone: !customerId && walkInPhone.trim() ? walkInPhone.trim() : undefined,
        lines: cart.map(l => ({
          itemId: l.itemId,
          variantId: l.variantId,
          description: l.description,
          quantity: l.quantity,
          rate: l.unitPrice,
          taxable: l.isTaxable,
        })),
        promoCode: promoCode.trim() || undefined,
        referralCode: referralCode.trim() || undefined,
        taxRate: Number(taxRate) || 0,
        isTaxExempt,
        tenderMode,
        depositToAccountId: depositAccountId ? Number(depositAccountId) : undefined,
        amountTendered: tenderMode === 'cash' ? Number(amountTendered) || totalDue : totalDue,
        referenceNumber: paymentRef.trim() || undefined,
        tenders:
          tenderMode === 'split'
            ? splitTenders.map(t => ({
                tenderMethod: t.tenderMethod,
                depositAccountId: t.depositAccountId ? Number(t.depositAccountId) : undefined,
                amount: Number(t.amount) || 0,
                referenceNumber: t.referenceNumber.trim() || undefined,
              }))
            : undefined,
        sendWhatsAppReceipt,
        notes: notes.trim() || undefined,
        idempotencyKey: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      };

      const order = await smartOpsApi.checkoutPos(payload);

      for (const jobId of postedJobs) {
        try {
          await printingApi.linkJobInvoice(jobId, order.invoiceId);
        } catch (linkErr: any) {
          setError(
            `Sale ${order.receiptNumber} posted, but print job #${jobId} could not be linked: ${
              linkErr?.message || 'unknown error'
            }`
          );
        }
      }

      setCompletedOrder(order);
      setReceiptPhoneInput(order.customerPhone || '');
      setReceiptDeliveryState(null);
      setReceiptDeliveryRecord(null);
      setReceiptLaunchUrl(null);
      setReceiptDeliveryError(null);
      triggerShortcutNotice(
        `POS Sale ${order.receiptNumber} posted to GL (JE #${order.journalTxnId})`,
        'success'
      );
      await loadCatalog();
    } catch (err: any) {
      const suffix = postedJobs.length
        ? ` Print jobs #${postedJobs.join(', #')} were posted to production WIP and still need billing.`
        : '';
      setError((err?.message || 'POS checkout failed') + suffix);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartNewSale = () => {
    setCart([]);
    setPromoCode('');
    setReferralCode('');
    setAmountTendered('');
    setPaymentRef('');
    setNotes('');
    setCompletedOrder(null);
    setReceiptPhoneInput('');
    setReceiptDeliveryState(null);
    setReceiptDeliveryRecord(null);
    setReceiptLaunchUrl(null);
    setReceiptDeliveryError(null);
  };

  // Cashier printed on receipts: the user who posted the sale (from the
  // order record), falling back to the signed-in user reprinting it.
  const resolveCashierName = (order: ApiPosCatalog['recentOrders'][number]) =>
    order.cashierName?.trim() ||
    authUser?.displayName?.trim() ||
    authUser?.username?.trim() ||
    undefined;

  // Itemised receipt lines from the order record; legacy orders without
  // stored lines keep the single synthetic summary line.
  const receiptItemsFor = (order: ApiPosCatalog['recentOrders'][number]) =>
    order.lines?.length
      ? order.lines.map(l => ({ desc: l.desc, qty: l.qty, price: l.price, total: l.total }))
      : [
          {
            desc: `POS Counter Sale (${order.invoiceNumber})`,
            qty: 1,
            price: order.netSubtotal,
            total: order.netSubtotal,
          },
        ];

  const handlePrintOrderReceipt = (order: ApiPosCatalog['recentOrders'][number]) => {
    const receiptItems = receiptItemsFor(order);
    const tenderSummary = order.tenders
      .map(t => `${t.tenderMethod} ${formatCurrency(t.amount, currency)}`)
      .join(', ');
    openDocumentPreview({
      kind: 'sales_receipt',
      id: order.invoiceId,
      backendId: order.invoiceId,
      title: `POS Sales Receipt`,
      documentNumber: order.receiptNumber,
      status: order.status,
      documentDate: order.orderDate,
      currencyCode: catalog?.company.baseCurrency || 'MWK',
      company: {
        name: companyProfile.name || catalog?.company.name || 'Printing House',
        legalName: companyProfile.legalName,
        ein: companyProfile.ein,
        currency,
        address: companyProfile.address,
        cityStateZip: companyProfile.cityStateZip,
        phone: companyProfile.phone,
        email: companyProfile.email,
      },
      counterparty: {
        roleLabel: 'Customer',
        id: order.customerId,
        name: order.customerName,
        phone: order.customerPhone || undefined,
      },
      lines: receiptItems.map(l => ({
        description: `${l.desc}${tenderSummary ? ` — Tenders: ${tenderSummary}` : ''}`,
        quantity: l.qty,
        rate: l.price,
        amount: l.total,
        taxable: order.taxAmount > 0,
      })),
      totals: {
        subtotal: order.netSubtotal,
        taxRate: order.taxRate,
        taxAmount: order.taxAmount,
        total: order.total,
        amountPaid: order.tenderMode === 'on_account' ? 0 : order.total,
        balanceDue: order.tenderMode === 'on_account' ? order.total : 0,
      },
      journalEntryNumber: order.journalTxnId ? `JE-${order.journalTxnId}` : null,
      notes: order.notes || undefined,
      posMeta: {
        cashierName: resolveCashierName(order),
        paymentMethod: order.tenderMode === 'split'
          ? 'Split Tender'
          : (order.tenders[0]?.tenderMethod || order.tenderMode || 'Cash'),
        amountTendered: order.amountTendered ?? order.total,
        changeGiven: order.changeDue ?? 0,
        discount: order.totalDiscount ?? 0,
        items: receiptItems,
      },
    });
  };

  const handleVoidOrder = async (orderId: number) => {
    try {
      await smartOpsApi.voidPosOrder(orderId, 'POS register void');
      setConfirmVoidId(null);
      triggerShortcutNotice('POS order voided & GL journal / inventory reversed', 'warning');
      await loadCatalog();
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to void POS order', 'error');
    }
  };

  const handleSendReceiptViaWhatsApp = async (
    order: ApiPosCatalog['recentOrders'][number],
    overridePhone?: string
  ) => {
    if (receiptDeliveryBusy) return;
    const rawPhone = (overridePhone ?? order.customerPhone ?? '').trim();
    const check = normalizePhoneToInternational(rawPhone, countryContext);
    if (!check.ok) {
      setReceiptDeliveryError(check.reason);
      triggerShortcutNotice(check.reason, 'error');
      return;
    }

    setReceiptDeliveryBusy(true);
    setReceiptDeliveryError(null);
    try {
      const message =
        `Thank you ${order.customerName} for shopping at ${companyProfile.name || 'Prime Printing'}! ` +
        `Receipt ${order.receiptNumber} · Total: ${formatCurrency(order.total, currency)}` +
        (order.totalDiscount > 0 ? ` (Saved ${formatCurrency(order.totalDiscount, currency)})` : '') +
        '.';

      const result = await deliverViaWhatsApp({
        sourceModule: 'pos_receipt',
        documentKind: 'pos_receipt',
        documentId: order.id,
        documentNumber: order.receiptNumber,
        customerId: order.customerId ?? undefined,
        recipientName: order.customerName,
        recipientPhone: check.e164,
        countryContext,
        message,
        allowSecureLinkFallback: true,
        resolveAttachmentFile: async () =>
          generatePdfFileFromPrimeDoc({
            type: 'POS_RECEIPT',
            fileName: `${order.receiptNumber}.pdf`,
            companyName: companyProfile.name || catalog?.company.name || 'Prime Printing',
            data: {
              number: order.receiptNumber,
              receiptNumber: order.receiptNumber,
              date: order.orderDate,
              clientName: order.customerName,
              customerName: order.customerName,
              cashierName: resolveCashierName(order),
              company: {
                name: companyProfile.name || catalog?.company.name || 'Printing House',
                legalName: companyProfile.legalName,
                ein: companyProfile.ein,
                currency,
                address: companyProfile.address,
                cityStateZip: companyProfile.cityStateZip,
                phone: companyProfile.phone,
                email: companyProfile.email,
              },
              phone: check.e164,
              currency: catalog?.company.baseCurrency || 'MWK',
              paymentMethod:
                order.tenderMode === 'split'
                  ? 'Split Tender'
                  : order.tenders[0]?.tenderMethod || order.tenderMode || 'Cash',
              amountTendered: order.amountTendered ?? order.total,
              changeGiven: order.changeDue ?? 0,
              subtotal: order.netSubtotal,
              discount: order.totalDiscount ?? 0,
              taxAmount: order.taxAmount,
              totalAmount: order.total,
              total: order.total,
              items: receiptItemsFor(order),
            } as any,
          }),
      });

      setReceiptDeliveryState(result.state);
      if (result.delivery) setReceiptDeliveryRecord(result.delivery);
      if (result.whatsappUrl) setReceiptLaunchUrl(result.whatsappUrl);

      if (!result.ok) {
        setReceiptDeliveryError(result.errorMessage || 'Unable to launch WhatsApp');
        triggerShortcutNotice(result.errorMessage || 'Unable to launch WhatsApp', 'error');
        return;
      }
      triggerShortcutNotice('WhatsApp opened with receipt details — confirm once sent.');
    } catch (err: any) {
      setReceiptDeliveryState('failed');
      setReceiptDeliveryError(err?.message || 'Receipt dispatch failed');
      triggerShortcutNotice(err?.message || 'Receipt dispatch failed', 'error');
    } finally {
      setReceiptDeliveryBusy(false);
    }
  };

  const handleConfirmPosSent = async () => {
    if (!receiptDeliveryRecord || receiptDeliveryBusy) return;
    setReceiptDeliveryBusy(true);
    try {
      const confirmed = await confirmWhatsAppSent(receiptDeliveryRecord);
      setReceiptDeliveryRecord(confirmed);
      setReceiptDeliveryState('user_confirmed_sent');
      triggerShortcutNotice(`Receipt ${completedOrder?.receiptNumber || ''} confirmed sent`);
    } catch (err: any) {
      setReceiptDeliveryError(err?.message || 'Failed to confirm sent');
    } finally {
      setReceiptDeliveryBusy(false);
    }
  };

  const handleCancelPosSend = async () => {
    if (!receiptDeliveryRecord || receiptDeliveryBusy) return;
    setReceiptDeliveryBusy(true);
    try {
      const cancelled = await markWhatsAppCancelled(receiptDeliveryRecord);
      setReceiptDeliveryRecord(cancelled);
      setReceiptDeliveryState('cancelled');
      triggerShortcutNotice('Receipt sending cancelled', 'info');
    } catch (err: any) {
      setReceiptDeliveryError(err?.message || 'Failed to cancel');
    } finally {
      setReceiptDeliveryBusy(false);
    }
  };

  const activeCustomerLabel = customerId
    ? catalog?.customers.find(c => String(c.id) === String(customerId))?.companyName || 'Selected customer'
    : walkInName.trim() || 'Walk-In Cash Customer';
  // Ledger-style plain figures for the "Subtotal …, tax …" subline (no symbol).
  const plainAmount = (n: number) =>
    Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const itemPriceLabel = (item: ApiPosCatalog['items'][number]) => {
    const variantPrices = item.variants
      .map(v => Number(v.salesPrice))
      .filter(n => Number.isFinite(n));
    const unique = Array.from(new Set(variantPrices.map(n => n.toFixed(4))));
    const hasRange = item.variants.length > 0 && unique.length > 1;
    const minPrice = variantPrices.length > 0 ? Math.min(...variantPrices) : item.salesPrice;
    return hasRange ? (
      <span className="inline-flex items-center gap-1">
        <span>From {formatCurrency(minPrice, currency)}</span>
        <ChevronDown className="h-3 w-3" aria-hidden="true" />
      </span>
    ) : (
      formatCurrency(item.salesPrice, currency)
    );
  };

  return (
    <>
    <ModalShell
      open={isPosModalOpen}
      onClose={() => setIsPosModalOpen(false)}
      size="5xl"
      titleId="pos-modal-title"
      className="max-w-[1120px]"
    >
      {completedOrder ? (
        <>
          <ModalHeader
            titleId="pos-modal-title"
            title="Point of Sale"
            subtitle="Counter sales, multi-tender settlement, and instant ledger posting"
            tone="brand"
            onClose={() => setIsPosModalOpen(false)}
          />
          <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
            <div className="mx-auto max-w-2xl space-y-4">
              <div className="surface border-l-[3px] border-l-emerald-600 p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30">
                      <CheckCircle2 className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="font-display text-lg text-brand-800 dark:text-brand-100">
                        Sale Completed — {completedOrder.receiptNumber}
                      </h3>
                      <p className="mt-0.5 text-caption text-slate-500 dark:text-slate-400">
                        Invoice {completedOrder.invoiceNumber} · GL Journal #
                        {completedOrder.journalTxnId} · Inventory &amp; Bank Register updated
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(completedOrder.total, currency)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="modal-paper space-y-2 p-4 text-caption">
                  <div className="modal-section-title">Customer</div>
                  <div className="text-body font-semibold text-slate-900 dark:text-white">
                    {completedOrder.customerName}
                  </div>
                  {completedOrder.customerPhone && (
                    <div className="font-mono text-slate-500 dark:text-slate-400">
                      {completedOrder.customerPhone}
                    </div>
                  )}
                </div>

                <div className="modal-paper space-y-2 p-4 text-caption">
                  <div className="modal-section-title">Tenders</div>
                  <div className="space-y-1.5">
                    {completedOrder.tenders.map(t => (
                      <div key={t.id} className="flex justify-between gap-2 font-mono tabular-nums">
                        <span className="truncate text-slate-600 dark:text-slate-300">
                          {t.tenderMethod} ({t.accountLabel})
                        </span>
                        <span className="shrink-0 font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(t.amount, currency)}
                        </span>
                      </div>
                    ))}
                    {completedOrder.changeDue > 0 && (
                      <div className="flex justify-between gap-2 border-t border-dashed border-slate-200 pt-1.5 font-mono font-semibold text-emerald-600 tabular-nums dark:border-white/[0.08] dark:text-emerald-400">
                        <span>Change Returned</span>
                        <span>{formatCurrency(completedOrder.changeDue, currency)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="surface space-y-2.5 p-4">
                <div className="modal-section-title">Send Receipt via WhatsApp</div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label
                    className="text-2xs font-medium text-slate-600 dark:text-slate-300"
                    htmlFor="pos-receipt-phone"
                  >
                    Recipient phone
                  </label>
                  <input
                    id="pos-receipt-phone"
                    type="tel"
                    className="app-input app-input-mono min-w-[200px] flex-1"
                    placeholder={`+${countryContext.callingCode || '265'} 999 000 000`}
                    value={receiptPhoneInput}
                    onChange={e => {
                      setReceiptPhoneInput(e.target.value);
                      setReceiptDeliveryError(null);
                    }}
                  />
                </div>
                {receiptDeliveryError && (
                  <div className="text-caption text-rose-600 dark:text-rose-400">
                    {receiptDeliveryError}
                  </div>
                )}
                {receiptDeliveryState === 'whatsapp_opened' && receiptDeliveryRecord && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-caption text-brand-900 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">
                    <span>Conversation opened — confirm once sent:</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={receiptDeliveryBusy}
                        onClick={handleConfirmPosSent}
                        className="btn btn-primary btn-sm"
                      >
                        Confirm Sent
                      </button>
                      <button
                        type="button"
                        disabled={receiptDeliveryBusy}
                        onClick={handleCancelPosSend}
                        className="btn btn-secondary btn-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                {receiptLaunchUrl && receiptDeliveryState === 'failed' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openWhatsAppConversation(receiptLaunchUrl)}
                      className="btn btn-secondary btn-sm"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Conversation Link
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <footer className="modal-foot">
            <span className="modal-status">
              Receipt {completedOrder.receiptNumber} · {formatCurrency(completedOrder.total, currency)}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPosModalOpen(false)}
                className="btn btn-secondary modal-btn-secondary"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handlePrintOrderReceipt(completedOrder)}
                className="btn btn-secondary modal-btn-secondary"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Receipt
              </button>
              <button
                type="button"
                disabled={receiptDeliveryBusy}
                onClick={() => void handleSendReceiptViaWhatsApp(completedOrder, receiptPhoneInput)}
                className="btn btn-secondary modal-btn-secondary"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {receiptDeliveryBusy ? 'Preparing…' : 'Send via WhatsApp'}
              </button>
              <button
                type="button"
                onClick={handleStartNewSale}
                className="btn modal-btn-primary"
              >
                <Plus className="h-3.5 w-3.5" />
                New POS Sale
              </button>
            </div>
          </footer>
        </>
      ) : (
        <>
          {/* Ledger header: serif title + online status, customer & receipts on the right */}
          <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-5 py-3 dark:border-white/[0.08] dark:bg-slate-900">
            <div className="flex shrink-0 items-baseline gap-2.5">
              <h2
                id="pos-modal-title"
                className="font-display text-[22px] leading-none text-brand-800 dark:text-brand-100"
              >
                Point of Sale
              </h2>
              <OnlineStatusBanner compact />
            </div>
            {/* Widths live on wrapper divs: .app-input forces width:100%, which
                would override w-* utilities on the controls themselves and
                stack the topbar into full-width rows on wide screens. */}
            <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
              <div className="w-full shrink-0 min-[640px]:w-[220px]">
                <select
                  className="app-input"
                  aria-label="Customer account"
                  value={customerId}
                  onChange={e => handleSelectCustomer(e.target.value)}
                >
                  <option value="">Walk-In Cash Customer</option>
                  {catalog?.customers.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              {!customerId && (
                <>
                  <div className="w-full shrink-0 min-[640px]:w-[160px]">
                    <input
                      type="text"
                      className="app-input"
                      aria-label="Walk-in customer name"
                      placeholder="Walk-in name"
                      value={walkInName}
                      onChange={e => setWalkInName(e.target.value)}
                    />
                  </div>
                  <div className="w-full shrink-0 min-[640px]:w-[170px]">
                    <input
                      type="text"
                      className="app-input app-input-mono"
                      aria-label="Walk-in WhatsApp phone"
                      placeholder="WhatsApp phone"
                      value={walkInPhone}
                      onChange={e => setWalkInPhone(e.target.value)}
                    />
                  </div>
                </>
              )}
              <button
                type="button"
                aria-pressed={catalogTab === 'orders'}
                onClick={() => setCatalogTab(prev => (prev === 'orders' ? 'all' : 'orders'))}
                className={`btn btn-sm h-8 shrink-0 ${
                  catalogTab === 'orders' ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                Receipts ({catalog?.recentOrders.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setIsPosModalOpen(false)}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
            {/* LEFT COLUMN: TICKET LEDGER + CATALOG OR RECENT RECEIPTS */}
            <section className="flex min-h-0 min-w-0 flex-1 flex-col border-b border-slate-200 dark:border-white/[0.08] lg:border-b-0 lg:border-r">
              {/* Scan / search row */}
              <div className="shrink-0 space-y-2.5 px-5 pt-4 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    className="app-input min-w-[220px] flex-1"
                    aria-label="Scan or search items"
                    placeholder="Scan or type an item, service or SKU to add it…"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowQuickPrint(true)}
                    className="btn btn-secondary btn-sm h-9"
                  >
                    Quick copy / print
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustomForm(v => !v)}
                    aria-expanded={showCustomForm}
                    aria-label="Custom line"
                    title="Custom line"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold-500 text-brand-950 shadow-sm transition-colors hover:bg-gold-600 dark:text-brand-950"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {showCustomForm && (
                  <form
                    onSubmit={handleAddCustomLine}
                    className="surface grid grid-cols-1 gap-2 p-2.5 sm:grid-cols-[1fr_84px_104px_auto]"
                  >
                    <input
                      type="text"
                      className="app-input"
                      placeholder="Custom print / lamination description…"
                      value={customDesc}
                      onChange={e => setCustomDesc(e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      min="1"
                      className="app-input app-input-mono text-right"
                      placeholder="Qty"
                      value={customQty}
                      onChange={e => setCustomQty(e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="app-input app-input-mono text-right"
                      placeholder="Price"
                      value={customPrice}
                      onChange={e => setCustomPrice(e.target.value)}
                      required
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                      Add
                    </button>
                  </form>
                )}

              </div>

              {/* Ticket ledger, then catalog grid or recent receipts */}
              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                {/* ── Ticket ledger ─────────────────────────────────────────── */}
                <div className="mb-5">
                  <div className="grid grid-cols-[1fr_92px_84px_96px_28px] items-center gap-2 border-b-2 border-brand-800 pb-1.5 text-2xs font-semibold tracking-wide text-slate-500 uppercase dark:border-brand-300/50 dark:text-slate-400">
                    <span>Item</span>
                    <span className="text-center">Qty</span>
                    <span className="text-right">Price</span>
                    <span className="text-right">Amount</span>
                    <span />
                  </div>
                  {cart.length === 0 ? (
                    <div className="border-b border-dashed border-slate-300 px-1 py-6 text-center text-caption text-slate-500 dark:border-white/[0.12] dark:text-slate-400">
                      Ticket is empty — scan, search, or tap a product below to add it.
                    </div>
                  ) : (
                    cart.map(line => (
                      <div
                        key={line.key}
                        className="grid grid-cols-[1fr_92px_84px_96px_28px] items-center gap-2 border-b border-slate-200 py-2.5 dark:border-white/[0.08]"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                            {line.description}
                          </div>
                          {line.quickPrint ? (
                            <div className="mt-0.5 truncate text-2xs text-brand-700 dark:text-brand-300">
                              Print job · {line.quickPrint.estimate.sheetsUsed.toLocaleString()} sheets · cost{' '}
                              {formatCurrency(line.quickPrint.estimate.totalCost, currency)}
                            </div>
                          ) : (
                            line.sku !== 'CUSTOM' && (
                              <div className="mt-0.5 font-mono text-2xs text-slate-400 dark:text-slate-500">
                                {line.sku}
                              </div>
                            )
                          )}
                        </div>

                        {line.quickPrint ? (
                          <span className="text-center font-mono text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                            {line.quantity}
                          </span>
                        ) : (
                          <div className="flex items-center justify-center gap-0.5">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${line.description}`}
                              onClick={() => updateCartQty(line.key, -1)}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                              {line.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${line.description}`}
                              onClick={() => updateCartQty(line.key, 1)}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        )}

                        {line.quickPrint ? (
                          <span className="text-right font-mono text-sm tabular-nums text-slate-700 dark:text-slate-200">
                            {plainAmount(line.unitPrice)}
                          </span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Rate for ${line.description}`}
                            className="w-full rounded border border-transparent bg-transparent px-1 text-right font-mono text-sm tabular-nums text-slate-700 outline-none transition-colors focus:border-brand-500 focus:bg-white dark:text-slate-200 dark:focus:bg-slate-900"
                            value={line.unitPrice}
                            onChange={e => updateCartPrice(line.key, Number(e.target.value) || 0)}
                          />
                        )}

                        <span className="text-right font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                          {plainAmount(line.quantity * line.unitPrice)}
                        </span>

                        <button
                          type="button"
                          aria-label={`Remove ${line.description}`}
                          title={`Remove ${line.description}`}
                          onClick={() => setCart(prev => prev.filter(x => x.key !== line.key))}
                          className="inline-flex h-7 w-7 items-center justify-center justify-self-end rounded-md border border-slate-300 text-slate-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-white/[0.14] dark:text-slate-400 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))
                  )}
                  {cart.length > 0 && (
                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={() => setCart([])}
                        className="text-2xs font-medium text-rose-600 hover:underline dark:text-rose-400"
                      >
                        Clear ticket ({cart.length} line{cart.length === 1 ? '' : 's'})
                      </button>
                    </div>
                  )}
                </div>

                {loading && !catalog ? (
                  <div className="py-12 text-center text-caption text-slate-500 dark:text-slate-400">
                    Loading live inventory &amp; POS catalog…
                  </div>
                ) : catalogTab === 'orders' ? (
                  <>
                    <div className="mb-3 flex items-baseline justify-between gap-3">
                      <h3 className="font-display text-lg text-brand-800 dark:text-brand-100">
                        Recent receipts
                      </h3>
                      <span className="font-mono text-2xs tabular-nums text-slate-400 dark:text-slate-500">
                        {catalog?.recentOrders.length || 0} recorded
                      </span>
                    </div>
                    <div className="surface overflow-hidden">
                    {catalog?.recentOrders.length === 0 ? (
                      <div className="py-10 text-center text-caption text-slate-500 dark:text-slate-400">
                        No POS receipts recorded yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-dashed divide-slate-200 dark:divide-white/[0.08]">
                        {catalog?.recentOrders.map(ord => (
                          <div
                            key={ord.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-body"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
                                  {ord.receiptNumber}
                                </span>
                                <span className="truncate font-medium text-slate-900 dark:text-white">
                                  {ord.customerName}
                                </span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs uppercase text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                                  {ord.status}
                                </span>
                              </div>
                              <div className="mt-0.5 text-2xs text-slate-500 dark:text-slate-400">
                                {ord.orderDate} · {ord.tenders.map(t => t.tenderMethod).join(' + ')}
                                {ord.journalTxnId ? ` · JE #${ord.journalTxnId}` : ''}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <span className="mr-1 font-mono text-body font-semibold tabular-nums text-slate-900 dark:text-white">
                                {formatCurrency(ord.total, currency)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handlePrintOrderReceipt(ord)}
                                className="btn btn-secondary btn-sm"
                                title="Print receipt"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={receiptDeliveryBusy}
                                onClick={() => void handleSendReceiptViaWhatsApp(ord)}
                                className="btn btn-secondary btn-sm"
                                title="Send via WhatsApp"
                              >
                                WA
                              </button>
                              {ord.status === 'completed' &&
                                (confirmVoidId === ord.id ? (
                                  <button
                                    type="button"
                                    onClick={() => handleVoidOrder(ord.id)}
                                    className="btn btn-danger btn-sm"
                                  >
                                    Confirm Void
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmVoidId(ord.id)}
                                    className="btn btn-secondary btn-sm text-rose-600 dark:text-rose-400"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    Void
                                  </button>
                                ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    </div>
                  </>
                ) : (
                  <>
                    {/* Category pills */}
                    <div className="mb-3 flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'printing_service', label: 'Printing services' },
                          { id: 'printed_product', label: 'Printed products' },
                          { id: 'stationery', label: 'Stationery' },
                        ] as const
                      ).map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={catalogTab === tab.id}
                          onClick={() => setCatalogTab(tab.id)}
                          className={`h-8 rounded-lg border px-3 text-caption font-semibold transition-colors ${
                            catalogTab === tab.id
                              ? 'border-brand-700 bg-brand-700 text-white dark:border-brand-600 dark:bg-brand-600'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-brand-600 hover:text-brand-800 dark:border-white/[0.14] dark:bg-transparent dark:text-slate-300 dark:hover:border-brand-400 dark:hover:text-brand-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                    {filteredItems.map(item =>
                      item.variants.length > 0 ? (
                        <div
                          key={item.id}
                          className="flex min-h-[96px] flex-col justify-between rounded-lg border border-slate-200 border-t-[3px] border-t-gold-500 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-slate-900"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                              {item.name}
                            </div>
                            <div className="mt-0.5 truncate font-mono text-2xs text-slate-400 dark:text-slate-500">
                              {item.sku} ·{' '}
                              {item.availableQty !== null
                                ? `${item.availableQty} ${item.unitLabel} in stock`
                                : item.itemType.replace(/_/g, ' ')}
                            </div>
                          </div>
                          <div className="mt-2.5">
                            <div className="mb-2 font-mono text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">
                              {itemPriceLabel(item)}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {item.variants.map(v => (
                                <button
                                  key={v.id}
                                  type="button"
                                  onClick={() => addItemToCart(item, v)}
                                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-2xs font-medium text-slate-700 transition-colors hover:border-brand-600 hover:text-brand-800 dark:border-white/[0.14] dark:bg-transparent dark:text-slate-200 dark:hover:border-brand-400 dark:hover:text-brand-200"
                                >
                                  {v.variantName} ·{' '}
                                  <span className="font-mono tabular-nums">{formatCurrency(v.salesPrice, currency)}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => addItemToCart(item)}
                          aria-label={`Add ${item.name} to ticket`}
                          className="flex min-h-[96px] flex-col justify-between rounded-lg border border-slate-200 border-t-[3px] border-t-gold-500 bg-white p-3 text-left shadow-sm transition-all hover:-translate-y-px hover:border-brand-600 hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-600 dark:border-white/10 dark:bg-slate-900 dark:hover:border-brand-400"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                              {item.name}
                            </span>
                            <span className="mt-0.5 block truncate font-mono text-2xs text-slate-400 dark:text-slate-500">
                              {item.sku} ·{' '}
                              {item.availableQty !== null
                                ? `${item.availableQty} ${item.unitLabel} in stock`
                                : item.itemType.replace(/_/g, ' ')}
                            </span>
                          </span>
                          <span className="mt-2 block font-mono text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">
                            {itemPriceLabel(item)}
                          </span>
                        </button>
                      )
                    )}
                    </div>
                    <div className="mt-4">
                      <AiAssistPanel
                        context={`Customer: ${activeCustomerLabel} · Total due: ${formatCurrency(totalDue, currency)}`}
                        suggestions={['What is our cash position today?', 'Which items are low on stock?', 'Summarise today’s sales']}
                      />
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* RIGHT SIDEBAR: CUSTOMER, ACTIVE TICKET, DISCOUNTS & SETTLEMENT */}
            <aside className="flex min-h-0 flex-col border-t border-gold-500/40 bg-gold-100/50 dark:border-white/[0.08] dark:bg-slate-900/50 lg:w-[384px] lg:shrink-0 lg:border-t-0 lg:border-l lg:border-dashed">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                {/* Total due */}
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Total due
                  </div>
                  <div className="mt-1 text-right font-mono text-[34px] leading-none font-bold tracking-tight tabular-nums text-brand-800 dark:text-brand-100">
                    {formatCurrency(totalDue, currency)}
                  </div>
                  <div className="mt-1.5 text-right font-mono text-2xs tabular-nums text-slate-500 dark:text-slate-400">
                    Subtotal {plainAmount(preview?.netSubtotal ?? cart.reduce((s, l) => s + l.quantity * l.unitPrice, 0))}, tax{' '}
                    {plainAmount(preview?.taxAmount || 0)}
                  </div>
                  {(preview?.totalDiscount || 0) > 0 && (
                    <div className="mt-1 text-right font-mono text-2xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      Discounts −{plainAmount(preview?.totalDiscount || 0)}
                    </div>
                  )}
                  {loading && !catalog && (
                    <div className="mt-1 text-right text-2xs text-slate-400 dark:text-slate-500">
                      Loading POS catalog…
                    </div>
                  )}
                </div>
                <div className="border-t border-dashed border-gold-600/40 dark:border-white/[0.12]" aria-hidden="true" />

                {/* Discounts & Tax */}
                <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <input
                          type="text"
                          list="pos-promo-list"
                          aria-label="Promo code"
                          className="app-input app-input-mono uppercase"
                          placeholder="Promo code"
                          value={promoCode}
                          onChange={e => setPromoCode(e.target.value.toUpperCase())}
                        />
                        <datalist id="pos-promo-list">
                          {catalog?.activePromotions.map(p => (
                            <option key={p.id} value={p.code}>
                              {p.name}
                            </option>
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <input
                          type="text"
                          list="pos-ref-list"
                          aria-label="Referral code"
                          className="app-input app-input-mono uppercase"
                          placeholder="Referral code"
                          value={referralCode}
                          onChange={e => setReferralCode(e.target.value.toUpperCase())}
                        />
                        <datalist id="pos-ref-list">
                          {catalog?.activeReferralCodes.map(r => (
                            <option key={r.id} value={r.code}>
                              {r.referrerName}
                            </option>
                          ))}
                        </datalist>
                      </div>
                    </div>

                    {preview?.promoApplied && (
                      <div className="text-2xs font-medium text-emerald-600 dark:text-emerald-400">
                        Promo {preview.promoApplied.code} applied (-
                        {formatCurrency(preview.promoDiscount, currency)})
                      </div>
                    )}
                    {preview?.referralApplied && (
                      <div className="text-2xs font-medium text-brand-600 dark:text-brand-400">
                        Referral {preview.referralApplied.code} ({preview.referralApplied.referrerName})
                        · Referee -{formatCurrency(preview.referralDiscount, currency)} · Advocate Reward{' '}
                        {formatCurrency(preview.referralApplied.rewardAmount, currency)}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-3">
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={isTaxExempt}
                          onChange={e => setIsTaxExempt(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                        />
                        Tax-exempt
                      </label>
                      <div className="flex items-center gap-1.5 text-caption">
                        <span className="text-slate-500 dark:text-slate-400">Tax %</span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          aria-label="Tax rate percent"
                          disabled={isTaxExempt}
                          className="app-input app-input-mono w-14 text-right"
                          value={taxRate}
                          onChange={e => setTaxRate(e.target.value)}
                        />
                      </div>
                    </div>
                </div>

                {/* Payment Tenders */}
                <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'cash', label: 'Cash' },
                          { id: 'mobile_money', label: 'Mobile money' },
                          { id: 'card', label: 'Card' },
                          { id: 'bank_transfer', label: 'Bank' },
                          { id: 'split', label: 'Split' },
                          { id: 'on_account', label: 'On account' },
                        ] as const
                      ).map(m => {
                        const active = tenderMode === m.id;
                        const isAllowed =
                          m.id === 'split'
                            ? catalog?.posSettings?.allowSplitPayments ?? true
                            : catalog?.acceptedMethods
                            ? catalog.acceptedMethods[m.id] !== false
                            : true;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            disabled={!isAllowed}
                            title={
                              !isAllowed
                                ? 'Disabled in Master Settings Centre → Payment Details / Sales & POS'
                                : undefined
                            }
                            onClick={() => {
                              if (!isAllowed) return;
                              if (m.id === 'split') initSplitMode();
                              else setTenderMode(m.id);
                            }}
                            className={`flex h-9 items-center justify-center rounded-lg border px-2 text-caption font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                              active
                                ? 'border-brand-700 bg-brand-700 text-white shadow-sm dark:border-brand-600 dark:bg-brand-600'
                                : 'border-slate-300 bg-white/80 text-slate-700 hover:border-brand-600 hover:text-brand-800 dark:border-white/[0.14] dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-brand-400 dark:hover:text-brand-200'
                            }`}
                          >
                            <span className="truncate">{m.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {tenderMode !== 'split' && tenderMode !== 'on_account' && (
                      <>
                        <div>
                          <label className="app-label">Deposit to GL account</label>
                          <select
                            className="app-input"
                            value={depositAccountId}
                            onChange={e => setDepositAccountId(e.target.value)}
                          >
                            {catalog?.depositAccounts.map(a => (
                              <option key={a.id} value={a.id}>
                                {a.code} · {a.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {tenderMode === 'cash' ? (
                          <>
                            <div>
                              <label className="app-label">Cash tendered ({currency})</label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="app-input app-input-mono h-11 text-right text-lg tabular-nums"
                                placeholder={totalDue.toFixed(2)}
                                value={amountTendered}
                                onChange={e => setAmountTendered(e.target.value)}
                              />
                            </div>
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="text-sm text-slate-600 dark:text-slate-300">Change due</span>
                              <span className="font-mono text-xl font-bold tabular-nums text-brand-800 dark:text-brand-100">
                                {formatCurrency(cashChangeDue, currency)}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div>
                            <label className="app-label">Transaction / Reference #</label>
                            <input
                              type="text"
                              className="app-input app-input-mono"
                              placeholder="MoMo Ref / Card Auth Code"
                              value={paymentRef}
                              onChange={e => setPaymentRef(e.target.value)}
                            />
                          </div>
                        )}
                      </>
                    )}

                    {tenderMode === 'split' && (
                      <div className="space-y-2">
                        {splitTenders.map((row, idx) => (
                          <div
                            key={row.key}
                            className="grid grid-cols-[96px_1fr_84px] items-center gap-1.5"
                          >
                            <select
                              className="app-input"
                              value={row.tenderMethod}
                              onChange={e =>
                                setSplitTenders(prev =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, tenderMethod: e.target.value as TenderMethodLabel }
                                      : r
                                  )
                                )
                              }
                            >
                              <option value="Cash">Cash</option>
                              <option value="Mobile Money">Mobile Money</option>
                              <option value="Card">Card</option>
                              <option value="Bank Transfer">Bank</option>
                            </select>
                            <select
                              className="app-input"
                              value={row.depositAccountId}
                              onChange={e =>
                                setSplitTenders(prev =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, depositAccountId: e.target.value } : r
                                  )
                                )
                              }
                            >
                              {catalog?.depositAccounts.map(a => (
                                <option key={a.id} value={a.id}>
                                  {a.code} · {a.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="app-input app-input-mono text-right"
                              value={row.amount}
                              onChange={e =>
                                setSplitTenders(prev =>
                                  prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r))
                                )
                              }
                            />
                          </div>
                        ))}
                        <div className="flex items-center justify-between text-2xs">
                          <button
                            type="button"
                            onClick={() =>
                              setSplitTenders(prev => [
                                ...prev,
                                {
                                  key: `st-${Date.now()}`,
                                  tenderMethod: 'Card',
                                  depositAccountId: String(catalog?.depositAccounts[0]?.id || ''),
                                  amount: String(Math.max(0, splitRemaining)),
                                  referenceNumber: '',
                                },
                              ])
                            }
                            className="font-semibold text-brand-600 hover:underline dark:text-brand-400"
                          >
                            + Add Tender Leg
                          </button>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              Math.abs(splitRemaining) <= 0.01
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            Remaining: {formatCurrency(splitRemaining, currency)}
                          </span>
                        </div>
                      </div>
                    )}

                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={sendWhatsAppReceipt}
                        onChange={e => setSendWhatsAppReceipt(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                      />
                      WhatsApp receipt (if rule enabled)
                    </label>
                </div>
              </div>

              {/* Rail footer */}
              <div className="flex shrink-0 gap-2 border-t border-dashed border-gold-600/40 px-5 py-3.5 dark:border-white/[0.12]">
                <button
                  type="button"
                  onClick={() => setIsPosModalOpen(false)}
                  className="btn btn-secondary h-11 px-4"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting || cart.length === 0}
                  onClick={handleCheckout}
                  className="h-11 flex-1 rounded-lg bg-gold-500 px-4 text-sm font-bold text-brand-950 shadow-sm transition-colors hover:bg-gold-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-brand-950"
                >
                  {submitting
                    ? 'Posting sale…'
                    : `Complete sale · ${formatCurrency(totalDue, currency)}`}
                </button>
              </div>
            </aside>
          </div>

          {error && (
            <div
              role="alert"
              aria-live="assertive"
              className="border-t border-rose-200 bg-rose-50 px-5 py-2 text-caption text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <InlineAlert tone="error" onDismiss={() => setError(null)}>
                {error}
              </InlineAlert>
            </div>
          )}

        </>
      )}
    </ModalShell>

    <QuickPrintJobModal
      open={isPosModalOpen && showQuickPrint}
      onClose={() => setShowQuickPrint(false)}
      onAdd={addQuickPrintJob}
      targetLabel="this ticket"
    />
    </>
  );
};
