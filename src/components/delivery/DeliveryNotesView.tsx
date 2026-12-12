import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Truck,
  Plus,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  User,
  Calendar,
  X,
  Send,
  CheckSquare,
  Search,
} from 'lucide-react';
import { PageHeader } from '../common/ui';
import { deliveryApi, Driver, Vehicle } from '../../services/v2Api';
import { commercialApi } from '../../services/commercialApi';
import { useAccounting } from '../../context/AccountingContext';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency } from '../../utils/currency';
import { appDialog, StatusBadge } from '../../design-system';
import { DeliveryNoteDetailsWorkspace } from '../documents/DeliveryNoteDetailsWorkspace';

interface DeliveryNoteLine {
  id?: number;
  description: string;
  quantityDispatched: number;
}

interface DeliveryNote {
  id: number;
  companyId: number;
  deliveryNumber: string;
  customerId: number;
  invoiceId: number | null;
  invoiceNumber?: string | null;
  dispatchDate: string;
  deliveredAt: string | null;
  driverName: string | null;
  vehicleReg: string | null;
  recipientName: string | null;
  status: 'prepared' | 'in_transit' | 'delivered' | 'partial' | 'cancelled';
  notes: string | null;
  deliveryCost: string | number;
  createdAt: string;
  lines?: DeliveryNoteLine[];
}

export const DeliveryNotesView: React.FC = () => {
  const { customers, companyProfile, triggerShortcutNotice } = useAccounting();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('delivery:write');
  const currency = companyProfile.currency || 'K';

  const [notes, setNotes] = useState<DeliveryNote[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'number_asc' | 'customer_asc'>('date_desc');
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null);
  const [workspaceRefresh, setWorkspaceRefresh] = useState(0);
  const lastRowClickRef = useRef<{ id: number; at: number }>({ id: 0, at: 0 });

  const openNoteWorkspace = useCallback((id: number) => {
    const now = Date.now();
    if (lastRowClickRef.current.id === id && now - lastRowClickRef.current.at < 450) {
      return;
    }
    lastRowClickRef.current = { id, at: now };
    setSelectedNoteId(id);
  }, []);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showFromInvoiceModal, setShowFromInvoiceModal] = useState(false);
  const [invoiceOptions, setInvoiceOptions] = useState<any[]>([]);
  const [fromInvoiceForm, setFromInvoiceForm] = useState({ invoiceId: '', dispatchDate: new Date().toISOString().slice(0, 10), notes: '' });
  const [deliverModalNote, setDeliverModalNote] = useState<DeliveryNote | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');

  // New Note Form
  const today = new Date().toISOString().slice(0, 10);
  const [newNote, setNewNote] = useState({
    customerId: customers[0]?.id ? String(customers[0].id) : '',
    dispatchDate: today,
    driverName: '',
    vehicleReg: '',
    notes: '',
    deliveryCost: 0,
    lines: [{ description: '', quantityDispatched: 1 }],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [nRes, vRes, dRes] = await Promise.all([
        deliveryApi.notes(),
        deliveryApi.vehicles(),
        deliveryApi.drivers(),
      ]);
      setNotes(nRes.deliveryNotes || []);
      setVehicles(vRes.vehicles || []);
      setDrivers(dRes.drivers || []);
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to load delivery data', 'error');
    } finally {
      setLoading(false);
    }
  }, [triggerShortcutNotice]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openFromInvoiceModal = async () => {
    try {
      const invoices = await commercialApi.listInvoices();
      const eligible = (Array.isArray(invoices) ? invoices : []).filter((inv: any) => inv.status !== 'voided');
      setInvoiceOptions(eligible);
      setFromInvoiceForm({ invoiceId: eligible[0]?.id ? String(eligible[0].id) : '', dispatchDate: new Date().toISOString().slice(0, 10), notes: '' });
      setShowFromInvoiceModal(true);
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to load invoices', 'error');
    }
  };

  const handleCreateFromInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const invoiceId = Number(fromInvoiceForm.invoiceId);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      triggerShortcutNotice('Select an invoice', 'error');
      return;
    }
    try {
      const res = await deliveryApi.createNoteFromInvoice({
        invoiceId,
        dispatchDate: fromInvoiceForm.dispatchDate || undefined,
        notes: fromInvoiceForm.notes || undefined,
        idempotencyKey: `dn-from-invoice-ui-${invoiceId}-${Date.now()}`,
      });
      triggerShortcutNotice(`Delivery note ${res.deliveryNote?.deliveryNumber || ''} created from invoice`);
      setShowFromInvoiceModal(false);
      await loadData();
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to generate delivery note from invoice', 'error');
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.customerId || !newNote.dispatchDate) {
      triggerShortcutNotice('Customer and Dispatch Date are required', 'error');
      return;
    }
    const validLines = newNote.lines.filter(l => l.description.trim() && l.quantityDispatched > 0);
    if (validLines.length === 0) {
      triggerShortcutNotice('At least one item description with quantity > 0 is required', 'error');
      return;
    }

    try {
      await deliveryApi.createNote({
        customerId: Number(newNote.customerId),
        dispatchDate: newNote.dispatchDate,
        driverName: newNote.driverName || undefined,
        vehicleReg: newNote.vehicleReg || undefined,
        notes: newNote.notes || undefined,
        deliveryCost: Number(newNote.deliveryCost) || 0,
        lines: validLines,
      });
      triggerShortcutNotice('Delivery note created successfully');
      setShowCreateModal(false);
      setNewNote({
        customerId: customers[0]?.id ? String(customers[0].id) : '',
        dispatchDate: today,
        driverName: '',
        vehicleReg: '',
        notes: '',
        deliveryCost: 0,
        lines: [{ description: '', quantityDispatched: 1 }],
      });
      await loadData();
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to create delivery note', 'error');
    }
  };

  const handleDispatch = async (note: { id: number; deliveryNumber: string }) => {
    const confirmed = await appDialog.confirm({
      title: 'Dispatch Delivery Note',
      message: `Dispatch delivery note ${note.deliveryNumber} and mark it in transit?`,
      confirmLabel: 'Dispatch',
      tone: 'brand',
    });
    if (!confirmed) return;
    try {
      await deliveryApi.dispatchNote(note.id);
      triggerShortcutNotice(`Delivery note ${note.deliveryNumber} marked in transit`);
      await loadData();
      setWorkspaceRefresh(r => r + 1);
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to dispatch delivery note', 'error');
    }
  };

  const handleConfirmDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverModalNote) return;
    try {
      await deliveryApi.markDelivered(deliverModalNote.id, {
        recipientName: recipientName.trim() || undefined,
        notes: deliveryNotes.trim() || undefined,
      });
      triggerShortcutNotice(`Delivery confirmed for ${deliverModalNote.deliveryNumber}`);
      setDeliverModalNote(null);
      setRecipientName('');
      setDeliveryNotes('');
      await loadData();
      setWorkspaceRefresh(r => r + 1);
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to confirm delivery', 'error');
    }
  };

  const handleCancelNote = async (note: { id: number; deliveryNumber: string }) => {
    const confirmed = await appDialog.confirm({
      title: 'Cancel Delivery Note',
      message: `Cancel delivery note ${note.deliveryNumber}?`,
      confirmLabel: 'Cancel Note',
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await deliveryApi.cancelNote(note.id);
      triggerShortcutNotice(`Delivery note ${note.deliveryNumber} cancelled`);
      await loadData();
      setWorkspaceRefresh(r => r + 1);
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to cancel delivery note', 'error');
    }
  };

  const addLine = () => {
    setNewNote(prev => ({
      ...prev,
      lines: [...prev.lines, { description: '', quantityDispatched: 1 }],
    }));
  };

  const updateLine = (index: number, field: keyof DeliveryNoteLine, value: any) => {
    setNewNote(prev => {
      const updated = [...prev.lines];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, lines: updated };
    });
  };

  const removeLine = (index: number) => {
    if (newNote.lines.length <= 1) return;
    setNewNote(prev => ({
      ...prev,
      lines: prev.lines.filter((_, i) => i !== index),
    }));
  };

  const preparedCount = notes.filter(n => n.status === 'prepared').length;
  const inTransitCount = notes.filter(n => n.status === 'in_transit').length;
  const deliveredCount = notes.filter(n => n.status === 'delivered').length;

  const getCustomerName = (customerId: number) => {
    const c = customers.find(cust => Number(cust.id) === customerId);
    return c ? (c.companyName || c.name) : `Customer #${customerId}`;
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredNotes = notes.filter(n => {
    if (filterStatus !== 'all' && n.status !== filterStatus) return false;
    if (!normalizedQuery) return true;
    const haystack = [
      n.deliveryNumber,
      n.invoiceNumber || '',
      getCustomerName(n.customerId),
      n.driverName || '',
      n.vehicleReg || '',
      n.recipientName || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  }).sort((a, b) => {
    if (sortBy === 'date_asc') return String(a.dispatchDate || '').localeCompare(String(b.dispatchDate || ''));
    if (sortBy === 'number_asc') return String(a.deliveryNumber || '').localeCompare(String(b.deliveryNumber || ''));
    if (sortBy === 'customer_asc') return getCustomerName(a.customerId).localeCompare(getCustomerName(b.customerId));
    return String(b.dispatchDate || '').localeCompare(String(a.dispatchDate || ''));
  });

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'prepared':
        return <StatusBadge tone="warning" showIcon>Prepared</StatusBadge>;
      case 'in_transit':
        return <StatusBadge tone="info" showIcon>In Transit</StatusBadge>;
      case 'delivered':
        return <StatusBadge tone="success" showIcon>Delivered</StatusBadge>;
      case 'cancelled':
        return <StatusBadge tone="neutral">Cancelled</StatusBadge>;
      default:
        return <StatusBadge tone="neutral">{status}</StatusBadge>;
    }
  };

  const podModal = deliverModalNote && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-label="Delivery note detail" className="modal-themed flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-[0_30px_80px_rgba(8,40,38,0.28)] dark:border-white/10 dark:bg-slate-900">
        <div className="modal-head flex items-start justify-between gap-3 border-b border-slate-200 px-[22px] py-4 dark:border-white/10">
          <div className="flex min-w-0 items-start gap-3">
            <span className="head-icon grid h-10 w-10 shrink-0 place-items-center rounded-[11px] border border-white/25 bg-white/15 text-white">
              <CheckCircle2 className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <h2 className="text-[22px] leading-tight tracking-[0.2px]">Proof of Delivery</h2>
              <p className="mt-0.5 text-caption leading-relaxed opacity-80">
                Record who received the dispatch and any condition notes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDeliverModalNote(null)}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-white transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleConfirmDelivery} className="space-y-4 p-5 text-body">
          <div className="modal-paper space-y-1 p-3">
            <div className="font-semibold text-slate-900 dark:text-white">
              {deliverModalNote.deliveryNumber}
            </div>
            <div className="text-2xs text-slate-600 dark:text-slate-500">
              {getCustomerName(deliverModalNote.customerId)}
            </div>
          </div>

          <div>
            <label htmlFor="pod-recipient" className="app-label">
              Received and signed by <span className="text-rose-600">*</span>
            </label>
            <input
              id="pod-recipient"
              type="text"
              placeholder="e.g. John Banda (Store Manager)"
              value={recipientName}
              onChange={e => setRecipientName(e.target.value)}
              className="app-input"
              required
            />
          </div>

          <div>
            <label htmlFor="pod-notes" className="app-label">POD notes or condition</label>
            <textarea
              id="pod-notes"
              rows={2}
              placeholder="Received in good order and full count"
              value={deliveryNotes}
              onChange={e => setDeliveryNotes(e.target.value)}
              className="app-input"
            />
          </div>

          <div className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
            <span className="modal-status">Proof is retained on the delivery note</span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDeliverModalNote(null)}
                className="btn btn-secondary modal-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn modal-btn-primary"
              >
                Save Proof of Delivery
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );

  if (selectedNoteId !== null) {
    return (
      <>
        <DeliveryNoteDetailsWorkspace
          noteId={selectedNoteId}
          refreshSignal={workspaceRefresh}
          onBack={() => setSelectedNoteId(null)}
          onDispatch={handleDispatch}
          onConfirmPod={n => {
            const match = notes.find(item => item.id === n.id);
            setDeliverModalNote(
              match || {
                id: n.id,
                companyId: 0,
                deliveryNumber: n.deliveryNumber,
                customerId: n.customerId,
                invoiceId: null,
                dispatchDate: today,
                deliveredAt: null,
                driverName: null,
                vehicleReg: null,
                recipientName: null,
                status: 'in_transit',
                notes: null,
                deliveryCost: 0,
                createdAt: '',
              }
            );
            setRecipientName('');
            setDeliveryNotes('');
          }}
          onCancel={handleCancelNote}
        />
        {podModal}
      </>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="Delivery & Dispatch Management"
          subtitle="Create delivery notes, dispatch vehicles, and record signed proof-of-delivery (POD)."
          icon={<Truck className="h-5 w-5" />}
        />

        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            disabled={loading}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {canWrite && (
            <>
              <button
                onClick={openFromInvoiceModal}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs shadow-sm transition-all"
              >
                <FileText className="w-4 h-4" />
                <span>From Invoice</span>
              </button>
              <button
                onClick={() => setShowCreateModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-sm transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>New Delivery Note</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          onClick={() => setFilterStatus(prev => prev === 'prepared' ? 'all' : 'prepared')}
          className={`p-4 rounded-xl bg-white dark:bg-slate-900 border transition-all cursor-pointer ${
            filterStatus === 'prepared' ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="text-2xs font-semibold text-slate-500 uppercase tracking-wider">Ready for Dispatch</div>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {preparedCount}
          </div>
          <div className="text-2xs text-slate-500 mt-1">Prepared packages awaiting departure</div>
        </div>

        <div
          onClick={() => setFilterStatus(prev => prev === 'in_transit' ? 'all' : 'in_transit')}
          className={`p-4 rounded-xl bg-white dark:bg-slate-900 border transition-all cursor-pointer ${
            filterStatus === 'in_transit' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="text-2xs font-semibold text-slate-500 uppercase tracking-wider">In Transit</div>
            <Truck className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {inTransitCount}
          </div>
          <div className="text-2xs text-slate-500 mt-1">Out for delivery with driver</div>
        </div>

        <div
          onClick={() => setFilterStatus(prev => prev === 'delivered' ? 'all' : 'delivered')}
          className={`p-4 rounded-xl bg-white dark:bg-slate-900 border transition-all cursor-pointer ${
            filterStatus === 'delivered' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="text-2xs font-semibold text-slate-500 uppercase tracking-wider">Delivered</div>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {deliveredCount}
          </div>
          <div className="text-2xs text-slate-500 mt-1">Proof of delivery captured</div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="surface overflow-hidden">
        <div className="register-toolbar register-toolbar-nowrap justify-between gap-3">
        <div className="flex flex-nowrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium w-fit shrink-0">
          {[
            { id: 'all', label: `All (${notes.length})` },
            { id: 'prepared', label: `Prepared (${preparedCount})` },
            { id: 'in_transit', label: `In Transit (${inTransitCount})` },
            { id: 'delivered', label: `Delivered (${deliveredCount})` },
            { id: 'cancelled', label: 'Cancelled' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id)}
              className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                filterStatus === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex min-w-0 flex-nowrap items-center gap-2">
        <div className="relative w-64 min-w-44">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search DN#, invoice, customer, driver…"
            className="app-input pl-8 pr-7 text-xs"
            aria-label="Search delivery notes"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="w-40 min-w-28">
          <select
            aria-label="Sort delivery notes"
            value={sortBy}
            onChange={e => setSortBy(e.target.value as typeof sortBy)}
            className="app-input"
          >
            <option value="date_desc">Dispatch Date (Newest)</option>
            <option value="date_asc">Dispatch Date (Oldest)</option>
            <option value="number_asc">DN # (A–Z)</option>
            <option value="customer_asc">Customer (A–Z)</option>
          </select>
        </div>
        </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase tracking-wider font-bold text-2xs border-b border-slate-200 dark:border-slate-800 select-none">
              <tr>
                <th className="px-4 py-3">DN Number</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Dispatch Date</th>
                <th className="px-4 py-3">Vehicle / Driver</th>
                <th className="px-4 py-3">Recipient / POD</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {filteredNotes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500 font-sans">
                    No delivery notes found matching current filters.
                  </td>
                </tr>
              ) : (
                filteredNotes.map(note => (
                  <tr
                    key={note.id}
                    onClick={() => openNoteWorkspace(note.id)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-850/50"
                  >
                    <td className="px-4 py-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                      <div>{note.deliveryNumber}</div>
                      {note.invoiceNumber ? (
                        <div className="text-2xs font-medium text-slate-400">Inv {note.invoiceNumber}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {getCustomerName(note.customerId)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {note.dispatchDate}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <div>{note.vehicleReg || '—'}</div>
                      <div className="text-2xs text-slate-400">{note.driverName || 'No driver assigned'}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {note.recipientName ? (
                        <div>
                          <div className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <CheckSquare className="w-3.5 h-3.5" />
                            {note.recipientName}
                          </div>
                          <div className="text-2xs text-slate-400">
                            {note.deliveredAt ? new Date(note.deliveredAt).toLocaleDateString() : ''}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Pending delivery</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {renderStatusBadge(note.status)}
                    </td>
                    <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {canWrite && note.status === 'prepared' && (
                          <button
                            onClick={() => handleDispatch(note)}
                            className="px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold hover:bg-blue-100 text-2xs transition-colors"
                          >
                            Dispatch
                          </button>
                        )}
                        {canWrite && note.status === 'in_transit' && (
                          <button
                            onClick={() => {
                              setDeliverModalNote(note);
                              setRecipientName('');
                              setDeliveryNotes('');
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 font-semibold hover:bg-emerald-100 text-2xs transition-colors"
                          >
                            Confirm POD
                          </button>
                        )}
                        {canWrite && ['prepared', 'in_transit'].includes(note.status) && (
                          <button
                            onClick={() => handleCancelNote(note)}
                            className="px-2.5 py-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 font-semibold text-2xs transition-colors"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Delivery Note Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-label="Delivery note" className="modal-themed flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-[0_30px_80px_rgba(8,40,38,0.28)] dark:border-white/10 dark:bg-slate-900">
            <div className="modal-head flex items-start justify-between gap-3 border-b border-slate-200 px-[22px] py-4 dark:border-white/10">
              <div className="flex min-w-0 items-start gap-3">
                <span className="head-icon grid h-10 w-10 shrink-0 place-items-center rounded-[11px] border border-white/25 bg-white/15 text-white">
                  <Truck className="h-5 w-5" strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[22px] leading-tight tracking-[0.2px]">New Delivery Note</h2>
                  <p className="mt-0.5 text-caption leading-relaxed opacity-80">
                    Dispatch finished work to a customer with a signed proof of delivery
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-white transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateNote} className="space-y-4 p-5 text-body">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">
                    Customer *
                  </label>
                  <select
                    value={newNote.customerId}
                    onChange={e => setNewNote({ ...newNote, customerId: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white"
                    required
                  >
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.companyName || c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">
                    Dispatch Date *
                  </label>
                  <input
                    type="date"
                    value={newNote.dispatchDate}
                    onChange={e => setNewNote({ ...newNote, dispatchDate: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">
                    Vehicle
                  </label>
                  <select
                    value={newNote.vehicleReg}
                    onChange={e => setNewNote({ ...newNote, vehicleReg: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white"
                  >
                    <option value="">— Select Vehicle —</option>
                    {vehicles.map(v => (
                      <option key={v.id} value={v.registration}>
                        {v.registration} ({v.make} {v.model})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">
                    Assigned Driver
                  </label>
                  <select
                    value={newNote.driverName}
                    onChange={e => setNewNote({ ...newNote, driverName: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white"
                  >
                    <option value="">— Select Driver —</option>
                    {drivers.map(d => (
                      <option key={d.id} value={d.name}>
                        {d.name} ({d.licenseNumber})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">Items to Dispatch</span>
                  <button
                    type="button"
                    onClick={addLine}
                    className="text-blue-600 font-semibold hover:underline text-2xs"
                  >
                    + Add Item
                  </button>
                </div>

                {newNote.lines.map((line, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Item description (e.g. Exam papers batch A)"
                      value={line.description}
                      onChange={e => updateLine(idx, 'description', e.target.value)}
                      className="flex-1 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white"
                      required
                    />
                    <input
                      type="number"
                      placeholder="Qty"
                      min={1}
                      value={line.quantityDispatched}
                      onChange={e => updateLine(idx, 'quantityDispatched', Number(e.target.value))}
                      className="w-20 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white text-right"
                      required
                    />
                    {newNote.lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">
                  Delivery Instructions / Notes
                </label>
                <textarea
                  rows={2}
                  value={newNote.notes}
                  onChange={e => setNewNote({ ...newNote, notes: e.target.value })}
                  placeholder="Gate pass required, delivery instructions..."
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white"
                />
              </div>

              <div className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <span className="modal-status">{newNote.lines.length} line{newNote.lines.length === 1 ? '' : 's'} to dispatch</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="btn btn-secondary modal-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn modal-btn-primary"
                  >
                    Create Delivery Note
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create From Invoice Modal */}
      {showFromInvoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-label="Create delivery note from invoice" className="modal-themed flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-[0_30px_80px_rgba(8,40,38,0.28)] dark:border-white/10 dark:bg-slate-900">
            <div className="modal-head flex items-start justify-between gap-3 border-b border-slate-200 px-[22px] py-4 dark:border-white/10">
              <div className="flex min-w-0 items-start gap-3">
                <span className="head-icon grid h-10 w-10 shrink-0 place-items-center rounded-[11px] border border-white/25 bg-white/15 text-white">
                  <FileText className="h-5 w-5" strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[22px] leading-tight tracking-[0.2px]">Generate Delivery Note</h2>
                  <p className="mt-0.5 text-caption leading-relaxed opacity-80">Create a prepared delivery note from an existing invoice.</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowFromInvoiceModal(false)} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-white transition-colors">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateFromInvoice} className="space-y-4 p-5 text-body">
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">Invoice *</label>
                <select
                  value={fromInvoiceForm.invoiceId}
                  onChange={e => setFromInvoiceForm({ ...fromInvoiceForm, invoiceId: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white"
                  required
                >
                  <option value="">— Select Invoice —</option>
                  {invoiceOptions.map((inv: any) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber || inv.invoice_number} — {inv.customerName || inv.customer_name || `Customer #${inv.customerId || inv.customer_id}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">Dispatch Date</label>
                <input
                  type="date"
                  value={fromInvoiceForm.dispatchDate}
                  onChange={e => setFromInvoiceForm({ ...fromInvoiceForm, dispatchDate: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={fromInvoiceForm.notes}
                  onChange={e => setFromInvoiceForm({ ...fromInvoiceForm, notes: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 text-slate-900 dark:text-white"
                  placeholder="Optional delivery instructions"
                />
              </div>
              <div className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <span className="modal-status">Invoice lines will be copied to the delivery note</span>
                <div className="flex items-center gap-2.5">
                  <button type="button" onClick={() => setShowFromInvoiceModal(false)} className="btn btn-secondary modal-btn-secondary">Cancel</button>
                  <button type="submit" className="btn modal-btn-primary">Generate Delivery Note</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm POD Modal */}
      {podModal}
    </div>
  );
};
