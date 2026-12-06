import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  buildWorkspaceHash,
  dispatchRecordDeepLink,
  parseWorkspaceLocation,
} from './workspaceRoutes';
import {
  consumePendingInvoiceTarget,
  consumePendingQuoteTarget,
  consumePendingCustomer,
  consumePendingContractTarget,
} from '../services/recordNavigation';

describe('workspaceRoutes', () => {
  beforeEach(() => {
    consumePendingInvoiceTarget();
    consumePendingQuoteTarget();
    consumePendingCustomer();
    consumePendingContractTarget();
    vi.restoreAllMocks();
  });

  it('parses workspace view hashes and record-level hashes', () => {
    expect(parseWorkspaceLocation({ hash: '#/workspace/invoices', pathname: '/' })).toEqual({
      view: 'invoices',
      recordId: null,
      recordRef: null,
    });
    expect(parseWorkspaceLocation({ hash: '#/workspace/invoices/42', pathname: '/' })).toEqual({
      view: 'invoices',
      recordId: 42,
      recordRef: '42',
    });
    expect(parseWorkspaceLocation({ hash: '#/workspace/contracts/CTR-009', pathname: '/' })).toEqual({
      view: 'contracts',
      recordId: null,
      recordRef: 'CTR-009',
    });
  });

  it('parses non-hash history paths for server-rendered SPA routes', () => {
    expect(parseWorkspaceLocation({ hash: '', pathname: '/workspace/quotes/15' })).toEqual({
      view: 'quotes',
      recordId: 15,
      recordRef: '15',
    });
    expect(parseWorkspaceLocation({ hash: '', pathname: '/unknown/route' })).toBeNull();
  });

  it('builds canonical workspace hashes with optional record id', () => {
    expect(buildWorkspaceHash('dashboard')).toBe('#/workspace/dashboard');
    expect(buildWorkspaceHash('invoices', 99)).toBe('#/workspace/invoices/99');
  });

  it('dispatches record-level deep links to recordNavigation targets', () => {
    dispatchRecordDeepLink({ view: 'invoices', recordId: 101, recordRef: '101' });
    expect(consumePendingInvoiceTarget()).toMatchObject({ invoiceId: 101, mode: 'workspace' });

    dispatchRecordDeepLink({ view: 'quotes', recordId: 55, recordRef: '55' });
    expect(consumePendingQuoteTarget()).toMatchObject({ recordId: 55 });

    dispatchRecordDeepLink({ view: 'customers', recordId: 12, recordRef: '12' });
    expect(consumePendingCustomer()).toBe(12);

    dispatchRecordDeepLink({ view: 'contracts', recordId: null, recordRef: 'CTR-11' });
    expect(consumePendingContractTarget()).toMatchObject({ recordNumber: 'CTR-11' });
  });
});
