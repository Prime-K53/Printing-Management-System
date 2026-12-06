import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, AlertTriangle, Info, Loader2, WifiOff } from 'lucide-react';
import { useAccounting } from '../../../context/AccountingContext';
import { useAuth } from '../../../context/AuthContext';
import { financeControlsApi, type DashboardAlerts } from '../../../services/financeControlsApi';
import { ACCOUNTING_UPDATED_EVENT } from '../../../services/accountingApi';
import { formatCurrency } from '../../../utils/currency';
import { DropdownPanel } from './DropdownPanel';

interface NotificationsBellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Map an alert key to the module that clears it (same routing as DashboardView). */
function alertTargetView(key: string): string {
  const k = key.toLowerCase();
  if (k.includes('pay')) return 'bills';
  if (k.includes('receiv') || k.includes('invoice')) return 'invoices';
  if (k.includes('stock') || k.includes('inventory')) return 'inventory';
  if (k.includes('bank') || k.includes('recon')) return 'reconciliation';
  if (k.includes('approval')) return 'finance-controls';
  if (k.includes('job') || k.includes('production')) return 'production-schedule';
  if (k.includes('polic') || k.includes('email')) return 'finance-controls';
  return 'reports';
}

const SEVERITY_TILE: Record<string, string> = {
  critical: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  warning: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  info: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300',
};

const SEVERITY_ICON: Record<string, React.ElementType> = {
  critical: AlertTriangle,
  warning: AlertTriangle,
  info: Info,
};

/**
 * Header notifications bell.
 *
 * Unread count and list come from the server's `/api/dashboard/alerts`
 * (permission-gated by `reports:read`), so the badge reflects real operational
 * exceptions — never a fabricated counter. Rendered only for roles that may
 * read the feed.
 */
export const NotificationsBell: React.FC<NotificationsBellProps> = ({ open, onOpenChange }) => {
  const { setCurrentView, companyProfile } = useAccounting();
  const { hasPermission } = useAuth();
  const canRead = hasPermission('reports:read');
  const currency = companyProfile.currency || 'K';

  const [alerts, setAlerts] = useState<DashboardAlerts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const buttonId = 'hdr-bell-button';
  const panelId = 'hdr-bell-menu';

  const load = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const result = await financeControlsApi.dashboardAlerts();
      setAlerts(result);
      setError(null);
    } catch {
      setError('Alert feed unavailable');
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  // Load once on mount so the badge is meaningful without opening the panel,
  // refresh whenever data changes, and refetch on open for freshness.
  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load();
    window.addEventListener(ACCOUNTING_UPDATED_EVENT, handler);
    return () => window.removeEventListener(ACCOUNTING_UPDATED_EVENT, handler);
  }, [load]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  if (!canRead) return null;

  const list = alerts?.alerts ?? [];
  const unread = list.length;

  const handleSelect = (target: string) => {
    onOpenChange(false);
    setCurrentView(target);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={buttonId}
        type="button"
        className="hdr-icon-btn hdr-bell"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={
          unread > 0
            ? `Notifications, ${unread} unread operational alert${unread === 1 ? '' : 's'}`
            : 'Notifications, no unread alerts'
        }
        title={unread > 0 ? `${unread} operational alert${unread === 1 ? '' : 's'}` : 'No operational alerts'}
        onClick={() => onOpenChange(!open)}
      >
        <Bell aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
        {unread > 0 && (
          <span className="hdr-bell-badge" aria-hidden="true">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      <DropdownPanel
        id={panelId}
        open={open}
        onClose={() => onOpenChange(false)}
        anchorRef={triggerRef}
        labelledBy={buttonId}
        align="end"
        className="hdr-bell-panel"
      >
        <div className="hdr-bell-heading">
          <span>Notifications</span>
          <span className="hdr-bell-count">
            {loading && !alerts
              ? 'Loading…'
              : unread > 0
                ? `${unread} active`
                : error
                  ? '—'
                  : 'All clear'}
          </span>
        </div>

        {error && !alerts && (
          <div className="hdr-bell-empty flex flex-col items-center gap-2">
            <WifiOff className="h-4 w-4 text-rose-500" aria-hidden="true" />
            <span>{error}</span>
            <button
              type="button"
              data-menu-item
              className="hdr-menu-item"
              onClick={() => void load()}
            >
              <span className="hdr-menu-item-label">Retry</span>
            </button>
          </div>
        )}

        {!error && !alerts && loading && (
          <div className="hdr-bell-empty flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-hidden="true" />
            <span>Loading alerts…</span>
          </div>
        )}

        {alerts && list.length === 0 && (
          <div className="hdr-bell-empty">
            No operational alerts. Receivables, payables, stock and period controls are clear.
          </div>
        )}

        {alerts &&
          list.map(alert => {
            const SeverityIcon = SEVERITY_ICON[alert.severity] ?? Info;
            const tileClass = SEVERITY_TILE[alert.severity] ?? SEVERITY_TILE.info;
            return (
              <button
                key={alert.key}
                type="button"
                data-menu-item
                className="hdr-menu-item"
                onClick={() => handleSelect(alertTargetView(alert.key))}
                title={alert.detail ?? alert.title}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tileClass}`} aria-hidden="true">
                  <SeverityIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
                <span className="hdr-menu-item-label min-w-0 flex-1">
                  <span className="block truncate font-semibold">{alert.title}</span>
                  {alert.detail && (
                    <span className="block truncate text-2xs font-normal opacity-70">{alert.detail}</span>
                  )}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5 text-2xs tabular-nums opacity-80">
                  {typeof alert.count === 'number' && <span>{alert.count} item(s)</span>}
                  {alert.amount && <span className="font-semibold">{formatCurrency(Number(alert.amount), currency)}</span>}
                </span>
              </button>
            );
          })}
      </DropdownPanel>
    </>
  );
};
