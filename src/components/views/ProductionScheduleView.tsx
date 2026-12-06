import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { printingApi, ApiPrintingJob } from '../../services/printingApi';
import { commercialApi } from '../../services/commercialApi';
import { useAccounting } from '../../context/AccountingContext';
import { formatCurrency } from '../../utils/currency';
import { Loader2, Printer, RefreshCw, Wrench, X, TrendingUp } from 'lucide-react';
import { Button, PageHeader, PageShell, ModalHeader, ModalShell } from '../common/ui';
import { appDialog } from '../../design-system';

/** Preferred left-to-right column order; any other statuses append in alpha order. */
const STATUS_ORDER = [
  'draft',
  'approved',
  'scheduled',
  'printing',
  'in_progress',
  'qc_hold',
  'qc_passed',
  'completed',
  'invoiced',
  'cancelled',
];

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  approved: 'Approved',
  scheduled: 'Scheduled',
  printing: 'Printing',
  in_progress: 'Printing',
  qc_hold: 'QC Hold',
  qc_passed: 'QC Passed',
  completed: 'Completed',
  invoiced: 'Invoiced',
  cancelled: 'Cancelled',
};

/**
 * Production scheduling board: every printing job grouped by its lifecycle
 * status into kanban columns, with a drill-down showing the job's live
 * profitability (revenue, cost, gross profit, margin) from the server.
 */
export const ProductionScheduleView: React.FC = () => {
  const { companyProfile } = useAccounting();
  const currency = companyProfile.currency || 'K';

  const [jobs, setJobs] = useState<ApiPrintingJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<ApiPrintingJob | null>(null);
  const [expandedParent, setExpandedParent] = useState<number | null>(null);
  const [profit, setProfit] = useState<any | null>(null);
  const [profitLoading, setProfitLoading] = useState(false);
  const [profitError, setProfitError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await printingApi.listJobs();
      setJobs(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load production jobs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openJob = async (job: ApiPrintingJob) => {
    setSelected(job);
    setProfit(null);
    setProfitError(null);
    setProfitLoading(true);
    try {
      const report = await printingApi.getJobProfitability(job.id);
      setProfit(report);
    } catch (err: any) {
      setProfitError(err?.message || 'Profitability unavailable for this job');
    } finally {
      setProfitLoading(false);
    }
  };

  const columns = useMemo(() => {
    // Examination parent jobs and their children are shown as one expandable
    // group above the board; they are excluded from the status columns.
    const standalone = jobs.filter(
      j => j.jobType !== 'exam_batch' && j.parentJobId == null
    );
    const groups = new Map<string, ApiPrintingJob[]>();
    for (const job of standalone) {
      const key = job.status || 'draft';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(job);
    }
    const known = STATUS_ORDER.filter(s => groups.has(s));
    const extra = Array.from(groups.keys())
      .filter(s => !STATUS_ORDER.includes(s))
      .sort();
    return [...known, ...extra].map(status => ({ status, jobs: groups.get(status)! }));
  }, [jobs]);

  const examParents = useMemo(() => {
    const parents = jobs.filter(j => j.jobType === 'exam_batch');
    const childrenByParent = new Map<number, ApiPrintingJob[]>();
    for (const j of jobs) {
      if (j.parentJobId != null) {
        const list = childrenByParent.get(j.parentJobId) || [];
        list.push(j);
        childrenByParent.set(j.parentJobId, list);
      }
    }
    return parents.map(p => ({ parent: p, children: childrenByParent.get(p.id) || [] }));
  }, [jobs]);

  return (
    <PageShell>
      <PageHeader
        title="Production Schedule"
        subtitle={`${jobs.length} job(s) across ${columns.length} stage(s). Select a job to see its live profitability.`}
        icon={<Printer className="h-5 w-5" />}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={load}
            loading={loading}
            loadingLabel="Refreshing…"
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      <div className="surface p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"><Wrench className="w-3.5 h-3.5" />Machine Ops</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const jobRaw = await appDialog.prompt({
                title: 'Assign Machine to Job',
                message: 'Enter the printing job ID to assign.',
                label: 'Job ID',
                inputType: 'number',
                required: true,
              });
              if (!jobRaw) return;
              const machineRaw = await appDialog.prompt({
                title: 'Select Machine',
                message: 'Enter the machine ID to assign to this job.',
                label: 'Machine ID',
                inputType: 'number',
                required: true,
              });
              const jobId = Number(jobRaw);
              const machineId = Number(machineRaw);
              if (!jobId || !machineId) return;
              try {
                await commercialApi.assignJobMachine(jobId, { machineId });
                await appDialog.alert({ title: 'Machine Assigned', message: `Machine #${machineId} assigned to Job #${jobId}.`, tone: 'emerald' });
              } catch (e: any) {
                await appDialog.alert({ title: 'Assignment Failed', message: e?.message || 'Failed to assign machine.', tone: 'rose' });
              }
            }}
          >
            Assign Machine
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const jobRaw = await appDialog.prompt({
                title: 'Move Job Stage',
                message: 'Enter the printing job ID to update.',
                label: 'Job ID',
                inputType: 'number',
                required: true,
              });
              if (!jobRaw) return;
              const toStatus = await appDialog.prompt({
                title: 'Target Production Stage',
                message: 'Specify the new status (queued, in_production, finishing, qc_pending, ready, completed).',
                label: 'New status',
                defaultValue: 'in_production',
                required: true,
              });
              const jobId = Number(jobRaw);
              if (!jobId || !toStatus) return;
              try {
                await commercialApi.moveJobStage(jobId, { toStatus });
                await appDialog.alert({ title: 'Stage Updated', message: `Job #${jobId} moved to ${toStatus}.`, tone: 'emerald' });
                load();
              } catch (e: any) {
                await appDialog.alert({ title: 'Stage Update Failed', message: e?.message || 'Failed to move job stage.', tone: 'rose' });
              }
            }}
          >
            Move Stage
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const raw = await appDialog.prompt({ title: 'Cancel Job', message: 'Enter the printing job ID to cancel.', label: 'Job ID', inputType: 'number', required: true });
              const id = Number(raw);
              if (!id) return;
              const reason = await appDialog.prompt({ title: 'Cancellation Reason', message: 'Why is this job being cancelled?', label: 'Reason', required: false });
              try {
                await printingApi.cancelJob(id, reason || undefined);
                await appDialog.alert({ title: 'Job Cancelled', message: `Job #${id} cancelled.`, tone: 'emerald' });
                load();
              } catch (e: any) {
                await appDialog.alert({ title: 'Cancel Failed', message: e?.message || 'Failed to cancel job.', tone: 'rose' });
              }
            }}
          >
            Cancel Job
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const raw = await appDialog.prompt({ title: 'Invoice Job', message: 'Enter the printing job ID to invoice.', label: 'Job ID', inputType: 'number', required: true });
              const id = Number(raw);
              if (!id) return;
              try {
                await printingApi.invoiceJob(id);
                await appDialog.alert({ title: 'Job Invoiced', message: `Job #${id} invoiced.`, tone: 'emerald' });
                load();
              } catch (e: any) {
                await appDialog.alert({ title: 'Invoice Failed', message: e?.message || 'Failed to invoice job.', tone: 'rose' });
              }
            }}
          >
            Invoice Job
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const raw = await appDialog.prompt({ title: 'Reprint Job', message: 'Enter the printing job ID to reprint.', label: 'Job ID', inputType: 'number', required: true });
              const id = Number(raw);
              if (!id) return;
              try {
                await printingApi.reprintJob(id);
                await appDialog.alert({ title: 'Reprint Created', message: `Reprint of job #${id} created.`, tone: 'emerald' });
                load();
              } catch (e: any) {
                await appDialog.alert({ title: 'Reprint Failed', message: e?.message || 'Failed to reprint job.', tone: 'rose' });
              }
            }}
          >
            Reprint
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const raw = await appDialog.prompt({ title: 'Approve Job Budget', message: 'Enter the printing job ID to approve the budget.', label: 'Job ID', inputType: 'number', required: true });
              const id = Number(raw);
              if (!id) return;
              try {
                await printingApi.approveBudget(id);
                await appDialog.alert({ title: 'Budget Approved', message: `Budget for job #${id} approved.`, tone: 'emerald' });
                load();
              } catch (e: any) {
                await appDialog.alert({ title: 'Approval Failed', message: e?.message || 'Failed to approve budget.', tone: 'rose' });
              }
            }}
          >
            Approve Budget
          </button>
          {([
            ['Reserve', (id: number, p: any) => printingApi.reserveJobMaterials(id, p)],
            ['Issue', (id: number, p: any) => printingApi.issueJobMaterials(id, p)],
            ['Consume', (id: number, p: any) => printingApi.consumeJobMaterials(id, p)],
            ['Return', (id: number, p: any) => printingApi.returnJobMaterials(id, p)],
            ['Operation', (id: number, p: any) => printingApi.recordJobOperation(id, p)],
            ['Finishing', (id: number, p: any) => printingApi.recordJobFinishing(id, p)],
            ['QC', (id: number, p: any) => printingApi.recordJobQc(id, p)],
          ] as Array<[string, (id: number, p: any) => Promise<any>]>).map(([label, fn]) => (
            <button
              key={label}
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={async () => {
                const raw = await appDialog.prompt({ title: `${label} — Job`, message: 'Enter the printing job ID.', label: 'Job ID', inputType: 'number', required: true });
                const id = Number(raw);
                if (!id) return;
                const pj = await appDialog.prompt({ title: `${label} — Payload`, message: 'JSON payload (e.g. {"lines":[{"itemId":1,"qty":10}]}), or leave blank.', label: 'Payload (JSON)', required: false });
                let payload: any = {};
                if (pj && pj.trim()) {
                  try { payload = JSON.parse(pj); } catch { await appDialog.alert({ title: 'Invalid JSON', message: 'Payload must be valid JSON.', tone: 'rose' }); return; }
                }
                try {
                  await fn(id, payload);
                  await appDialog.alert({ title: label, message: `${label} recorded for job #${id}.`, tone: 'emerald' });
                  load();
                } catch (e: any) {
                  await appDialog.alert({ title: `${label} Failed`, message: e?.message || `Failed to ${label.toLowerCase()} job.`, tone: 'rose' });
                }
              }}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const name = await appDialog.prompt({ title: 'New Machine', message: 'Machine name / identifier.', label: 'Name', required: true });
              if (!name) return;
              const type = await appDialog.prompt({ title: 'Machine Type', message: 'e.g. Digital Press, Offset, Finishing', label: 'Type', required: false });
              try {
                await printingApi.createMachine({ name, machineType: type || undefined });
                await appDialog.alert({ title: 'Machine Added', message: `Machine "${name}" created.`, tone: 'emerald' });
                load();
              } catch (e: any) {
                await appDialog.alert({ title: 'Create Failed', message: e?.message || 'Failed to create machine.', tone: 'rose' });
              }
            }}
          >
            New Machine
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              const machineRaw = await appDialog.prompt({
                title: 'Log Machine Downtime',
                message: 'Enter the machine ID experiencing downtime.',
                label: 'Machine ID',
                inputType: 'number',
                required: true,
              });
              const machineId = Number(machineRaw);
              if (!machineId) return;
              const reasonInput = await appDialog.prompt({
                title: 'Downtime Reason',
                message: 'Describe the cause of downtime.',
                label: 'Reason',
                defaultValue: 'Maintenance',
                required: true,
              });
              if (reasonInput === null) return;
              const reason = reasonInput.trim() || 'Maintenance';
              try {
                await commercialApi.logMachineDowntime(machineId, { reason, startTime: new Date().toISOString(), endTime: new Date().toISOString() });
                await appDialog.alert({ title: 'Downtime Logged', message: `Recorded downtime for Machine #${machineId}.`, tone: 'emerald' });
              } catch (e: any) {
                await appDialog.alert({ title: 'Log Failed', message: e?.message || 'Failed to log downtime.', tone: 'rose' });
              }
            }}
          >
            Log Downtime
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs">
          {error}
        </div>
      )}

      {examParents.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            <Printer className="w-3.5 h-3.5" /> Examination Production
          </div>
          {examParents.map(({ parent, children }) => {
            const done = children.filter(c => ['completed', 'qc_passed', 'packed', 'dispatched', 'delivered', 'invoiced'].includes(c.status)).length;
            const pct = children.length > 0 ? Math.round((done / children.length) * 100) : 0;
            const open = expandedParent === parent.id;
            return (
              <div key={parent.id} className="rounded-lg border border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setExpandedParent(open ? null : parent.id)}
                  className="w-full text-left p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-2xs font-bold text-slate-500">{parent.jobNumber}</span>
                    <span className="text-2xs text-slate-400">{STATUS_LABEL[parent.status] || parent.status}</span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {parent.title || '(untitled)'}
                  </div>
                  <div className="text-2xs text-slate-500 truncate">{parent.customerName || '—'}</div>
                  <div className="mt-2 flex items-center justify-between text-2xs text-slate-500">
                    <span>{children.length} subject item(s)</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{pct}% complete</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                </button>
                {open && (
                  <div className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                    {children.length === 0 ? (
                      <div className="p-3 text-2xs text-slate-400">No subject items linked yet.</div>
                    ) : (
                      children.map(c => (
                        <div key={c.id} className="flex items-center justify-between gap-2 p-2.5 text-2xs">
                          <div className="min-w-0">
                            <div className="font-mono text-2xs text-slate-400">{c.jobNumber}</div>
                            <div className="truncate text-slate-700 dark:text-slate-200">{c.title || '(untitled)'}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-slate-500">
                              {c.copies} copies · {formatCurrency(Number(c.totalCost) || 0, currency)}
                            </div>
                            <div className="text-slate-400">{STATUS_LABEL[c.status] || c.status}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="p-10 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading production jobs…
        </div>
      ) : columns.length === 0 ? (
        <div className="p-10 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs text-slate-500">
          No production jobs yet.
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {columns.map(col => (
            <div key={col.status} className="flex-shrink-0 w-72">
              <div className="flex items-center justify-between px-1 pb-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  {STATUS_LABEL[col.status] || col.status}
                </h2>
                <span className="text-2xs font-bold text-slate-400">{col.jobs.length}</span>
              </div>
              <div className="space-y-2">
                {col.jobs.map(job => (
                  <button
                    key={job.id}
                    onClick={() => openJob(job)}
                    className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 hover:border-blue-400 dark:hover:border-blue-500 transition-colors shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-2xs font-bold text-slate-500">{job.jobNumber}</span>
                      <span className="text-2xs text-slate-400">{String(job.jobDate || '').slice(0, 10)}</span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {job.title || '(untitled)'}
                    </div>
                    <div className="text-2xs text-slate-500 truncate">{job.customerName || '—'}</div>
                    <div className="mt-2 flex items-center justify-between text-2xs">
                      <span className="text-slate-400">
                        {job.sheetsUsed || job.copies} shts · {job.pages} pp
                      </span>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                        {    formatCurrency(Number(job.manualSellingPrice) || 0, currency)}
                      </span>
                    </div>
                  </button>
                ))}
                {col.jobs.length === 0 && (
                  <div className="text-2xs text-slate-400 px-1 py-2">No jobs</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Job detail / profitability drawer */}
      {selected && (
        <ModalShell open onClose={() => setSelected(null)} titleId="job-detail-title" size="lg">
          <ModalHeader
            titleId="job-detail-title"
            title={selected.title || '(Untitled job)'}
            subtitle={`${selected.jobNumber} · ${selected.customerName || 'No customer'}`}
            icon={<Printer className="h-5 w-5" />}
            tone="brand"
            onClose={() => setSelected(null)}
          />
            <div className="min-h-0 flex-1 overflow-y-auto space-y-4 p-5 text-body">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Status" value={STATUS_LABEL[selected.status] || selected.status} />
                <Field label="Job type" value={selected.jobType} />
                <Field label="Pages × copies" value={`${selected.pages} × ${selected.copies}`} />
                <Field label="Sheets / impressions" value={`${selected.sheetsUsed} / ${selected.impressionsUsed}`} />
                <Field label="Paper cost" value={formatCurrency(Number(selected.paperCost) || 0, currency)} />
                <Field label="Toner cost" value={formatCurrency(Number(selected.tonerCost) || 0, currency)} />
                <Field label="Total cost (WIP)" value={formatCurrency(Number(selected.totalCost) || 0, currency)} />
                <Field label="Selling price" value={formatCurrency(Number(selected.manualSellingPrice) || 0, currency)} />
              </div>

              <div className="modal-paper p-3">
                <div className="modal-section-title mb-2"><span><TrendingUp className="mr-1 inline h-3.5 w-3.5" /> Profitability</span></div>
                {profitLoading ? (
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading profitability…
                  </div>
                ) : profitError ? (
                  <div className="text-rose-600 dark:text-rose-400">{profitError}</div>
                ) : profit ? (
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(profit)
                      .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
                      .map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between gap-2">
                          <span className="truncate text-slate-600 dark:text-slate-500">{humanize(k)}</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {typeof v === 'number' ? formatCurrency(v, currency) : String(v)}
                          </span>
                        </div>
                      ))}
                  </div>
                ) : (
                  <div className="text-slate-600 dark:text-slate-500">No profitability data recorded yet.</div>
                )}
              </div>
            </div>

            <div className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-[22px] py-3.5 dark:border-white/10">
              <span className="modal-status">{STATUS_LABEL[selected.status] || selected.status}</span>
              <button type="button" onClick={() => setSelected(null)} className="btn btn-secondary modal-btn-secondary">
                Close
              </button>
            </div>
        </ModalShell>
      )}
    </PageShell>
  );
};

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-2xs uppercase font-bold text-slate-400">{label}</div>
      <div className="text-slate-800 dark:text-slate-200 font-semibold mt-0.5">{value}</div>
    </div>
  );
}

function humanize(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, c => c.toUpperCase())
    .trim();
}