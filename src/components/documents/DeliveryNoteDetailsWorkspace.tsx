import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Calendar,
  CheckCircle2,
  Lock,
  Printer,
  RefreshCw,
  Send,
  Truck,
} from 'lucide-react';
import { commercialApi } from '../../services/commercialApi';
import { useAccounting } from '../../context/AccountingContext';
import { formatCurrency } from '../../utils/currency';
import {
  openCustomerRecord,
  openInvoiceRecord,
  navigateByRecordReference,
} from '../../services/recordNavigation';
import {
  Button,
  EmptyState,
  InlineAlert,
  StatusBadge,
  Tabs,
  type TabOption,
} from '../common/ui';
import { TransactionAuditTimeline } from '../../transaction-interaction';
import { printVerifiedBackendDocument } from '../../pdf/verifiedPrint';
import { appDialog } from '../../design-system';
import {
  docStatusTone,
  fmtDate,
  fmtDateTime,
  fmtQty,
  humanizeStatus,
  RelatedDocNode,
  WorkspaceAttachmentsCard,
  WorkspaceErrorState,
  WorkspaceKpiTile,
  WorkspaceLoadingState,
  WorkspaceRelatedTree,
  WorkspaceSpecRow,
} from './DocumentWorkspaceParts';
import { SendDocumentModal } from '../modals/SendDocumentModal';

export interface DeliveryNoteWorkspaceProps {
  noteId: number;
  refreshSignal?: number;
  onBack: () => void;
  onDispatch: (note: { id: number; deliveryNumber: string }) => void;
  onConfirmPod: (note: { id: number; deliveryNumber: string; customerId: number }) => void;
  onCancel: (note: { id: number; deliveryNumber: string }) => void;
}

type DnTabId = 'items' | 'schedules' | 'related' | 'attachments' | 'audit';

export const DeliveryNoteDetailsWorkspace: React.FC<DeliveryNoteWorkspaceProps> = ({
  noteId,
  refreshSignal = 0,
  onBack,
  onDispatch,
  onConfirmPod,
  onCancel,
}) => {
  const { companyProfile, setCurrentView } = useAccounting();
  const currency = companyProfile.currency || 'K';

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DnTabId>('items');
  const [sendOpen, setSendOpen] = useState(false);

  const fmtMoney = useCallback(
    (v: string | number | null | undefined) => formatCurrency(Number(v ?? 0), currency),
    [currency]
  );

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await commercialApi.getDeliveryNoteWorkspace(noteId);
      setData(res?.workspace ?? res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load delivery note workspace');
    } finally {
      setLoading(false);
    }
  }, [noteId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace, refreshSignal]);

  const dn = data?.deliveryNote;
  const customer = data?.customer;
  const totals = data?.totals;
  const lines: any[] = data?.lines || [];
  const schedules: any[] = data?.schedules || [];
  const attachments: any[] = data?.attachments || [];
  const auditEntries: any[] = data?.auditEntries || [];
  const permissions = data?.permissions || {};

  const relatedNodes = useMemo<RelatedDocNode[]>(() => {
    const nodes: RelatedDocNode[] = [];
    if (dn?.invoiceId && dn?.invoiceNumber) {
      nodes.push({
        id: `inv-${dn.invoiceId}`,
        type: 'Invoice',
        number: dn.invoiceNumber,
        status: dn.invoiceStatus || undefined,
        meta: dn.invoiceDate ? `Dated ${fmtDate(dn.invoiceDate)}` : undefined,
        amount: dn.invoiceTotal != null ? fmtMoney(dn.invoiceTotal) : undefined,
        onClick: () => {
          openInvoiceRecord({ invoiceId: dn.invoiceId, invoiceNumber: dn.invoiceNumber, mode: 'workspace' });
          setCurrentView('invoices');
        },
      });
    }
    const seenSo = new Set<number>();
    const seenWo = new Set<number>();
    for (const l of lines) {
      if (l.salesOrderId && l.salesOrderNumber && !seenSo.has(l.salesOrderId)) {
        seenSo.add(l.salesOrderId);
        nodes.push({
          id: `so-${l.salesOrderId}`,
          type: 'Sales Order',
          number: l.salesOrderNumber,
          meta: 'Source customer order',
          onClick: () =>
            navigateByRecordReference({
              recordType: 'sales_order',
              recordId: l.salesOrderId,
              number: l.salesOrderNumber,
              setCurrentView,
            }),
        });
      }
      if (l.workOrderId && l.workOrderNumber && !seenWo.has(l.workOrderId)) {
        seenWo.add(l.workOrderId);
        nodes.push({
          id: `wo-${l.workOrderId}`,
          type: 'Work Order',
          number: l.workOrderNumber,
          meta: 'Linked production job',
          onClick: () =>
            navigateByRecordReference({
              recordType: 'work_order',
              recordId: l.workOrderId,
              number: l.workOrderNumber,
              setCurrentView,
            }),
        });
      }
    }
    return nodes;
  }, [dn, lines, fmtMoney, setCurrentView]);

  const tabs = useMemo<TabOption<DnTabId>[]>(
    () => [
      { id: 'items', label: 'Dispatched Items', badge: lines.length },
      { id: 'schedules', label: 'Schedules', badge: schedules.length },
      { id: 'related', label: 'Related Docs', badge: relatedNodes.length },
      { id: 'attachments', label: 'Attachments', badge: attachments.length },
      { id: 'audit', label: 'Audit Trail', badge: auditEntries.length },
    ],
    [lines.length, schedules.length, relatedNodes.length, attachments.length, auditEntries.length]
  );

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-7xl p-6">
        <WorkspaceLoadingState backLabel="Delivery Notes" onBack={onBack} label="Loading delivery note workspace…" />
      </div>
    );
  }

  if (error || !dn) {
    return (
      <div className="mx-auto max-w-7xl p-6">
        <WorkspaceErrorState
          backLabel="Delivery Notes"
          onBack={onBack}
          onRetry={loadWorkspace}
          error={error || 'Delivery note not found'}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-6">
      {/* Top breadcrumb / back bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Delivery Notes
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={loadWorkspace} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void printVerifiedBackendDocument('delivery_note', dn.id).catch(err =>
                void appDialog.alert({
                  title: 'Verification QR Required',
                  message: err?.message || 'Unable to prepare verified delivery note print',
                  tone: 'amber',
                })
              )
            }
          >
            <Printer className="h-3.5 w-3.5" />
            Print Delivery Note / POD
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setSendOpen(true)}>
            <Send className="h-3.5 w-3.5" />
            Send
          </Button>
          {permissions.canDispatch && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => onDispatch({ id: dn.id, deliveryNumber: dn.deliveryNumber })}
            >
              <Send className="h-3.5 w-3.5" />
              Dispatch
            </Button>
          )}
          {permissions.canDeliver && (
            <Button
              size="sm"
              variant="primary"
              onClick={() =>
                onConfirmPod({
                  id: dn.id,
                  deliveryNumber: dn.deliveryNumber,
                  customerId: customer?.id ?? 0,
                })
              }
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirm POD
            </Button>
          )}
          {permissions.canCancel && (
            <Button
              size="sm"
              variant="danger"
              onClick={() => onCancel({ id: dn.id, deliveryNumber: dn.deliveryNumber })}
            >
              <Ban className="h-3.5 w-3.5" />
              Cancel
            </Button>
          )}
        </div>
      </div>

      {/* Main Header Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-white/[0.08] dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Delivery Note
                </span>
                <StatusBadge tone={docStatusTone(dn.status)} showIcon>
                  {humanizeStatus(dn.status)}
                </StatusBadge>
                {dn.immutable && (
                  <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                    <Lock className="h-3 w-3" />
                    Locked
                  </span>
                )}
              </div>
              <h1 className="mt-0.5 font-mono text-xl font-bold text-slate-900 dark:text-white">
                {dn.deliveryNumber}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                {customer?.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      openCustomerRecord(customer.id);
                      setCurrentView('customers');
                    }}
                    className="inline-flex items-center gap-0.5 font-semibold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    {customer.name}
                    <ArrowUpRight className="h-3 w-3 print:hidden" />
                  </button>
                ) : (
                  <span className="font-semibold">{customer?.name || 'Customer'}</span>
                )}
                {dn.invoiceId && dn.invoiceNumber && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        openInvoiceRecord({
                          invoiceId: dn.invoiceId,
                          invoiceNumber: dn.invoiceNumber,
                          mode: 'workspace',
                        });
                        setCurrentView('invoices');
                      }}
                      className="inline-flex items-center gap-0.5 font-mono font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Invoice {dn.invoiceNumber}
                      <ArrowUpRight className="h-3 w-3 print:hidden" />
                    </button>
                  </>
                )}
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span>Dispatch: {fmtDate(dn.dispatchDate)}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <WorkspaceKpiTile
              label="Total Qty Dispatched"
              value={fmtQty(totals?.totalQuantityDispatched)}
              sub={`${totals?.lineCount ?? lines.length} line${(totals?.lineCount ?? lines.length) === 1 ? '' : 's'}`}
            />
            <WorkspaceKpiTile
              label="Delivery Cost"
              value={fmtMoney(totals?.deliveryCost ?? dn.deliveryCost)}
            />
            <WorkspaceKpiTile
              label="POD Status"
              value={dn.recipientName ? 'Signed' : dn.status === 'cancelled' ? 'Cancelled' : 'Pending'}
              sub={dn.deliveredAt ? fmtDate(dn.deliveredAt) : dn.driverName || 'Unassigned'}
              tone={dn.recipientName ? 'success' : dn.status === 'cancelled' ? 'danger' : 'warning'}
            />
          </div>
        </div>

        {/* Summary Two-Column Metadata */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2 dark:border-white/[0.06]">
          <div>
            <h2 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Customer & Destination
            </h2>
            <dl className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              <WorkspaceSpecRow label="Customer" value={customer?.name || '—'} strong />
              {customer?.contactName && customer.contactName !== customer.name && (
                <WorkspaceSpecRow label="Contact" value={customer.contactName} />
              )}
              <WorkspaceSpecRow label="Phone" value={customer?.phone || '—'} />
              <WorkspaceSpecRow label="Email" value={customer?.email || '—'} />
              <WorkspaceSpecRow label="Address" value={customer?.address || '—'} />
            </dl>
          </div>
          <div>
            <h2 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Dispatch & Logistics
            </h2>
            <dl className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              <WorkspaceSpecRow label="Dispatch Date" value={fmtDate(dn.dispatchDate)} mono />
              <WorkspaceSpecRow label="Driver" value={dn.driverName || 'Unassigned'} />
              <WorkspaceSpecRow label="Vehicle Reg" value={dn.vehicleReg || '—'} mono />
              <WorkspaceSpecRow label="Recipient (POD)" value={dn.recipientName || 'Pending signature'} />
              <WorkspaceSpecRow
                label="Delivered At"
                value={dn.deliveredAt ? fmtDateTime(dn.deliveredAt) : '—'}
              />
              {dn.deliveredBy && (
                <WorkspaceSpecRow label="Recorded By" value={dn.deliveredBy} />
              )}
            </dl>
          </div>
        </div>

        {dn.notes && (
          <div className="mt-4 rounded-lg border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-700 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">Notes / Instructions: </span>
            {dn.notes}
          </div>
        )}
      </div>

      {/* Tabs & Content */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs dark:border-white/[0.08] dark:bg-slate-900">
        <div className="border-b border-slate-200/80 px-4 pt-2 print:hidden dark:border-white/[0.08]">
          <Tabs<DnTabId> tabs={tabs} value={activeTab} onChange={setActiveTab} />
        </div>

        <div className="p-4">
          {activeTab === 'items' && (
            lines.length === 0 ? (
              <EmptyState
                icon={<Truck className="h-6 w-6" />}
                title="No dispatched items"
                description="This delivery note has no line items recorded."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-white/[0.08]">
                <table className="w-full text-left text-xs">
                  <thead className="h-8 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                    <tr>
                      <th className="w-10 px-3">#</th>
                      <th className="px-3">Description</th>
                      <th className="px-3">Source Reference</th>
                      <th className="px-3 text-right">Qty Dispatched</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {lines.map((line, idx) => (
                      <tr key={line.id} className="h-9">
                        <td className="px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="px-3 font-medium text-slate-900 dark:text-slate-100">
                          {line.description}
                        </td>
                        <td className="px-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {line.salesOrderNumber && (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateByRecordReference({
                                    recordType: 'sales_order',
                                    recordId: line.salesOrderId,
                                    number: line.salesOrderNumber,
                                    setCurrentView,
                                  })
                                }
                                className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
                              >
                                {line.salesOrderNumber}
                                <ArrowUpRight className="h-3 w-3 print:hidden" />
                              </button>
                            )}
                            {line.workOrderNumber && (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateByRecordReference({
                                    recordType: 'work_order',
                                    recordId: line.workOrderId,
                                    number: line.workOrderNumber,
                                    setCurrentView,
                                  })
                                }
                                className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
                              >
                                {line.workOrderNumber}
                                <ArrowUpRight className="h-3 w-3 print:hidden" />
                              </button>
                            )}
                            {line.printingJobNumber && (
                              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                Job {line.printingJobNumber}
                              </span>
                            )}
                            {!line.salesOrderNumber && !line.workOrderNumber && !line.printingJobNumber && (
                              <span className="text-slate-400">—</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                          {fmtQty(line.quantityDispatched)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="h-9 border-t border-slate-200 bg-slate-50/80 font-semibold dark:border-white/[0.1] dark:bg-white/[0.04]">
                    <tr>
                      <td colSpan={3} className="px-3 text-right text-slate-600 dark:text-slate-300">
                        Total Quantity Dispatched
                      </td>
                      <td className="px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {fmtQty(totals?.totalQuantityDispatched)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )
          )}

          {activeTab === 'schedules' && (
            schedules.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-6 w-6" />}
                title="No dispatch schedules"
                description="No scheduled delivery windows have been linked to this delivery note."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-white/[0.08]">
                <table className="w-full text-left text-xs">
                  <thead className="h-8 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                    <tr>
                      <th className="px-3">Scheduled Date</th>
                      <th className="px-3">Time Window</th>
                      <th className="px-3">Driver</th>
                      <th className="px-3">Vehicle</th>
                      <th className="px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {schedules.map(s => (
                      <tr key={s.id} className="h-9">
                        <td className="px-3 font-mono">{fmtDate(s.scheduledDate)}</td>
                        <td className="px-3 text-slate-600 dark:text-slate-300">{s.timeWindow || '—'}</td>
                        <td className="px-3 text-slate-800 dark:text-slate-200">{s.driverName || '—'}</td>
                        <td className="px-3 font-mono text-slate-600 dark:text-slate-300">{s.vehicleReg || '—'}</td>
                        <td className="px-3">
                          <StatusBadge tone={docStatusTone(s.status)}>{humanizeStatus(s.status)}</StatusBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'related' && (
            <WorkspaceRelatedTree
              rootLabel={dn.deliveryNumber}
              nodes={relatedNodes}
              emptyMessage="No linked invoice, sales order, or work order found for this delivery note."
            />
          )}

          {activeTab === 'attachments' && (
            <WorkspaceAttachmentsCard
              attachments={attachments}
              emptyMessage="No signed POD scans or gate pass files are attached to this delivery note."
            />
          )}

          {activeTab === 'audit' && (
            permissions.canReadAudit ? (
              <TransactionAuditTimeline
                entries={auditEntries}
                loading={false}
                error={null}
                emptyMessage="No audit log entries recorded for this delivery note."
              />
            ) : (
              <InlineAlert tone="info">
                Your role does not include audit log visibility for delivery notes.
              </InlineAlert>
            )
          )}
        </div>
      </div>

      {/* Printable Proof of Delivery (POD) Signature Block */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-white/[0.08] dark:bg-slate-900">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Proof of Delivery (POD) Acknowledgement
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Goods listed above were dispatched and received in good order and full count unless otherwise noted.
        </p>
        <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="space-y-2">
            <div className="border-b border-slate-300 pb-2 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
              {dn.driverName || '\u00A0'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Dispatched by (Driver){dn.vehicleReg ? ` · ${dn.vehicleReg}` : ''}
            </div>
          </div>
          <div className="space-y-2">
            <div className="border-b border-slate-300 pb-2 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
              {dn.recipientName || '\u00A0'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Received &amp; signed by (Customer)
            </div>
          </div>
          <div className="space-y-2">
            <div className="border-b border-slate-300 pb-2 font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
              {dn.deliveredAt ? fmtDateTime(dn.deliveredAt) : '\u00A0'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Date &amp; time received
            </div>
          </div>
        </div>
      </div>
      <SendDocumentModal
        open={sendOpen}
        onClose={() => setSendOpen(false)}
        document={{
          documentType: 'Delivery Note',
          documentNumber: dn.deliveryNumber,
          documentKind: 'delivery_note',
          documentId: dn.id,
          customerId: customer?.id,
          sourceModule: 'delivery_note_workspace',
          recipientName: customer?.name || dn.recipientName || undefined,
          recipientEmail: customer?.email || undefined,
          recipientPhone: customer?.phone || undefined,
          dateLabel: fmtDate(dn.dispatchDate),
          statusLabel: humanizeStatus(dn.status),
          summaryText: [
            `Delivery Note: ${dn.deliveryNumber}`,
            customer?.name ? `Customer: ${customer.name}` : null,
            dn.invoiceNumber ? `Linked Invoice: ${dn.invoiceNumber}` : null,
            `Dispatch Date: ${fmtDate(dn.dispatchDate)} · Items: ${lines.length}`,
          ]
            .filter(Boolean)
            .join('\n'),
        }}
      />
    </div>
  );
};

export default DeliveryNoteDetailsWorkspace;
