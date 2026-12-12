import { describe, expect, it } from 'vitest';
import { VIEW_REQUIRED_PERMISSION } from './viewPermissions';
import {
  ALL_HUB_MODULES,
  BUSINESS_HUBS,
  GLOBAL_WORKSPACE_ITEMS,
  getAuthorizedGlobalItems,
  getAuthorizedHubs,
  getAuthorizedModulesForHub,
  getHubActionableBadgeCount,
  isHubViewId,
  resolveHubForView,
  resolveModuleBadge,
  searchNavigation,
} from './navigationConfig';

describe('navigationConfig', () => {
  it('defines the 3 global workspace destinations and 10 business hubs', () => {
    expect(GLOBAL_WORKSPACE_ITEMS.map(g => g.label)).toEqual([
      'Executive Dashboard',
      'Flow Navigator',
      'All Documents',
    ]);

    expect(BUSINESS_HUBS.map(h => h.title)).toEqual([
      'Customers & Sales',
      'Operations Hub',
      'Purchasing & Suppliers',
      'Inventory & Materials',
      'Production & Printing',
      'Finance & Accounting',
      'People & Compliance',
      'Communications',
      'Analytics & Reports',
      'Administration',
    ]);
  });

  it('covers every existing view in VIEW_REQUIRED_PERMISSION without silent omissions', () => {
    const mappedRoutes = new Set<string>([
      ...GLOBAL_WORKSPACE_ITEMS.map(g => g.routeViewId),
      ...ALL_HUB_MODULES.map(m => m.routeViewId),
      ...ALL_HUB_MODULES.flatMap(m => m.routeAliases ?? []),
    ]);

    for (const viewId of Object.keys(VIEW_REQUIRED_PERMISSION)) {
      expect(mappedRoutes.has(viewId)).toBe(true);
    }
  });

  it('has unique module IDs and valid hub references', () => {
    const ids = ALL_HUB_MODULES.map(m => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const mod of ALL_HUB_MODULES) {
      expect(isHubViewId(mod.hubId)).toBe(true);
    }
  });

  it('resolves parent hub for direct hubs, standard modules, aliases, and tab-scoped modules', () => {
    expect(resolveHubForView('hub-customers-sales')?.hub.id).toBe('hub-customers-sales');
    expect(resolveHubForView('invoices')?.hub.id).toBe('hub-customers-sales');
    expect(resolveHubForView('estimates')?.hub.id).toBe('hub-customers-sales');
    expect(resolveHubForView('lots')?.hub.id).toBe('hub-inventory-materials');
    expect(resolveHubForView('marketing-messages')?.hub.id).toBe('hub-operations');
    // Legacy Smart Operations host view resolves into Operations Hub via alias
    expect(resolveHubForView('smart-operations')?.hub.id).toBe('hub-operations');
    expect(resolveHubForView('health')?.hub.id).toBe('hub-administration');

    // Standalone purchasing modules resolve to Purchasing & Suppliers hub
    const poMatch = resolveHubForView('purchase-orders');
    expect(poMatch?.hub.id).toBe('hub-purchasing-suppliers');
    expect(poMatch?.module?.id).toBe('purchase-orders');

    for (const viewId of [
      'auto-replenish',
      'requisitions',
      'goods-receipts',
      'bill-payments',
      'vendor-credits',
    ]) {
      const match = resolveHubForView(viewId);
      expect(match?.hub.id).toBe('hub-purchasing-suppliers');
      expect(match?.module?.id).toBe(viewId);
    }

    // Tab-scoped views route to their logical hub
    const expMatch = resolveHubForView('finance-controls', { tab: 'expenses' });
    expect(expMatch?.hub.id).toBe('hub-purchasing-suppliers');
    expect(expMatch?.module?.id).toBe('expenses');

    const fcMatch = resolveHubForView('finance-controls', { tab: 'approvals' });
    expect(fcMatch?.hub.id).toBe('hub-finance-accounting');
    expect(fcMatch?.module?.id).toBe('finance-controls');

    // Payments is a standalone Customers & Sales module/view (not invoices?tab=payments)
    const paymentsMatch = resolveHubForView('payments');
    expect(paymentsMatch?.hub.id).toBe('hub-customers-sales');
    expect(paymentsMatch?.module?.id).toBe('payments');

    const collectionsMatch = resolveHubForView('reminders-log');
    expect(collectionsMatch?.hub.id).toBe('hub-customers-sales');
    expect(collectionsMatch?.module?.id).toBe('reminders-log');

    // Smart Operations sections are standalone Operations Hub modules/views
    const marketingMatch = resolveHubForView('marketing-messages');
    expect(marketingMatch?.hub.id).toBe('hub-operations');
    expect(marketingMatch?.module?.id).toBe('marketing-messages');
  });

  it('filters global items, hubs, modules, and search results by user permissions', () => {
    const limitedPerms = ['invoices:read', 'customers:read'];

    // Globals with null permission remain accessible
    expect(getAuthorizedGlobalItems(limitedPerms).length).toBe(3);

    // Only Customers & Sales has authorized modules for limitedPerms
    const hubs = getAuthorizedHubs(limitedPerms);
    expect(hubs.map(h => h.id)).toEqual(['hub-customers-sales']);
    expect(hubs[0].modules.map(m => m.id)).toEqual([
      'invoices',
      'payments',
      'credit-memos',
      'recurring',
      'reminders-log',
      'customers',
      'quotes',
      'customer-statement',
    ]);

    expect(getAuthorizedModulesForHub('hub-administration', limitedPerms)).toEqual([]);

    // Unauthorized modules do not show up in search
    expect(searchNavigation('payroll', limitedPerms)).toEqual([]);
    const invoiceMatches = searchNavigation('receivable', limitedPerms);
    expect(invoiceMatches[0]).toMatchObject({
      kind: 'module',
      id: 'invoices',
      parentHubTitle: 'Customers & Sales',
    });
  });

  it('resolves primary and fallback badges and consolidates hub alert counts', () => {
    const invoicesMod = ALL_HUB_MODULES.find(m => m.id === 'invoices')!;
    expect(resolveModuleBadge(invoicesMod, { overdueInvoices: 2, openInvoices: 5 })).toMatchObject({
      count: 2,
      suffix: 'overdue',
      isWarning: true,
    });
    expect(resolveModuleBadge(invoicesMod, { overdueInvoices: 0, openInvoices: 5 })).toMatchObject({
      count: 5,
      suffix: 'open',
      isWarning: false,
    });
    expect(resolveModuleBadge(invoicesMod, { overdueInvoices: 0, openInvoices: 0 })).toBeNull();

    const summary = getHubActionableBadgeCount(
      'hub-purchasing-suppliers',
      ['bills:read', 'vendors:read'],
      { openBills: 4 }
    );
    expect(summary).toEqual({ count: 4, tone: 'warning' });
  });
});
