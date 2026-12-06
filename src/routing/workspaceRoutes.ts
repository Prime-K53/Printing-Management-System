import {
  openBillRecord,
  openContractRecord,
  openCustomerRecord,
  openExamRecord,
  openInventoryRecord,
  openInvoiceRecord,
  openJournalRecord,
  openQuoteRecord,
  openVendorRecord,
} from '../services/recordNavigation';

export const WORKSPACE_HASH_PREFIX = '#/workspace/';
export const WORKSPACE_PATH_PREFIX = '/workspace/';

export interface ParsedWorkspaceRoute {
  view: string;
  recordId: number | null;
  recordRef: string | null;
}

function parseRecordSegment(rawSegment: string | undefined): {
  recordId: number | null;
  recordRef: string | null;
} {
  if (!rawSegment) return { recordId: null, recordRef: null };
  const decoded = decodeURIComponent(rawSegment).trim();
  if (!decoded || !/^[a-z0-9_.-]+$/i.test(decoded)) {
    return { recordId: null, recordRef: null };
  }
  const asNum = Number(decoded);
  if (Number.isInteger(asNum) && asNum > 0) {
    return { recordId: asNum, recordRef: decoded };
  }
  return { recordId: null, recordRef: decoded };
}

function parseWorkspaceSuffix(suffix: string): ParsedWorkspaceRoute | null {
  const trimmed = suffix.replace(/^\/+|\/+$/g, '');
  if (!trimmed) return null;
  const [rawView, rawRecord] = trimmed.split('/');
  const view = decodeURIComponent(rawView || '').trim();
  if (!/^[a-z0-9-]+$/i.test(view)) return null;
  const { recordId, recordRef } = parseRecordSegment(rawRecord);
  return { view, recordId, recordRef };
}

/**
 * Parse canonical workspace route from either `#/workspace/<view>[/<record>]`
 * or direct history path `/workspace/<view>[/<record>]`.
 */
export function parseWorkspaceLocation(
  loc: Pick<Location, 'hash' | 'pathname'> = window.location
): ParsedWorkspaceRoute | null {
  const hash = loc.hash || '';
  if (hash.startsWith(WORKSPACE_HASH_PREFIX)) {
    return parseWorkspaceSuffix(hash.slice(WORKSPACE_HASH_PREFIX.length));
  }
  const pathname = loc.pathname || '';
  if (pathname.startsWith(WORKSPACE_PATH_PREFIX)) {
    return parseWorkspaceSuffix(pathname.slice(WORKSPACE_PATH_PREFIX.length));
  }
  return null;
}

export function buildWorkspaceHash(view: string, recordId?: number | string | null): string {
  const base = `${WORKSPACE_HASH_PREFIX}${encodeURIComponent(view)}`;
  if (recordId === null || recordId === undefined || String(recordId).trim() === '') {
    return base;
  }
  return `${base}/${encodeURIComponent(String(recordId).trim())}`;
}

/**
 * Dispatch a record-level deep link to the owning workspace view so direct
 * links like `#/workspace/invoices/42` or `/workspace/quotes/18` select/open
 * the target record after the view mounts.
 */
export function dispatchRecordDeepLink(route: ParsedWorkspaceRoute): void {
  const { view, recordId, recordRef } = route;
  if (!recordId && !recordRef) return;

  switch (view) {
    case 'invoices':
      openInvoiceRecord({
        invoiceId: recordId ?? undefined,
        invoiceNumber: !recordId ? recordRef ?? undefined : undefined,
        tab: 'invoices',
        mode: recordId ? 'workspace' : 'highlight',
      });
      break;
    case 'quotes':
    case 'estimates':
      openQuoteRecord({
        recordId: recordId ?? undefined,
        recordNumber: !recordId ? recordRef ?? undefined : undefined,
      });
      break;
    case 'customers':
      if (recordId) openCustomerRecord(recordId);
      break;
    case 'vendors':
      if (recordId) openVendorRecord(recordId);
      break;
    case 'bills':
      openBillRecord({
        billId: recordId ?? undefined,
        billNumber: !recordId ? recordRef ?? undefined : undefined,
        tab: 'bills',
      });
      break;
    case 'contracts':
      openContractRecord({
        recordId: recordId ?? undefined,
        recordNumber: !recordId ? recordRef ?? undefined : undefined,
      });
      break;
    case 'examinations':
      openExamRecord({
        recordId: recordId ?? undefined,
        recordNumber: !recordId ? recordRef ?? undefined : undefined,
      });
      break;
    case 'inventory':
      openInventoryRecord({
        recordId: recordId ?? undefined,
        recordNumber: !recordId ? recordRef ?? undefined : undefined,
      });
      break;
    case 'accounts':
      openJournalRecord({
        recordId: recordId ?? undefined,
        recordNumber: !recordId ? recordRef ?? undefined : undefined,
      });
      break;
    default:
      break;
  }
}
