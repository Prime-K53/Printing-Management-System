import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SidebarNavigator } from './SidebarNavigator';

const accountingState = {
  currentView: 'dashboard',
  setCurrentView: vi.fn(),
  invoices: [
    { status: 'overdue', dueDate: '2025-01-01', balanceDue: 500 },
    { status: 'paid', dueDate: '2025-02-01', balanceDue: 0 },
  ],
  bills: [{ status: 'open' }],
  inventoryItems: [{ type: 'stationery', onHand: 1, reorderPoint: 5 }],
  quickPrintJobs: [{}],
  examPapers: [{ status: 'completed' }],
  printingContracts: [{ status: 'active' }],
  financialYears: [
    {
      id: 1,
      yearNumber: 2,
      code: 'FY26',
      label: 'Financial Year 2026',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      isCurrent: true,
      status: 'open',
      stats: { invoiceCount: 10, revenueTotal: 10000 },
    },
  ],
  activeFinancialYear: {
    id: 1,
    yearNumber: 2,
    code: 'FY26',
    label: 'Financial Year 2026',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    isCurrent: true,
    status: 'open',
    stats: { invoiceCount: 10, revenueTotal: 10000 },
  },
  activeFinancialYearId: 1,
  setActiveFinancialYearId: vi.fn(),
  openSettingsDestination: vi.fn(),
  companyProfile: { currency: 'K' },
  triggerShortcutNotice: vi.fn(),
  setIsNewInvoiceOpen: vi.fn(),
  setIsReceivePaymentOpen: vi.fn(),
  setIsEnterBillOpen: vi.fn(),
  setIsWriteCheckOpen: vi.fn(),
  setIsPosModalOpen: vi.fn(),
  isSidebarCollapsed: false,
  setIsSidebarCollapsed: vi.fn(),
  isMobileDrawerOpen: false,
  setIsMobileDrawerOpen: vi.fn(),
};

let authState: {
  permissions: string[];
  activeCompany: { id: number; name: string; role: string } | undefined;
  companies: Array<{ id: number; name: string; role: string }>;
  switchCompany: ReturnType<typeof vi.fn>;
  user: { username: string } | undefined;
} = {
  permissions: [],
  activeCompany: { id: 1, name: 'Prime Printing Ltd', role: 'Admin' },
  companies: [{ id: 1, name: 'Prime Printing Ltd', role: 'Admin' }],
  switchCompany: vi.fn(),
  user: { username: 'admin' },
};

vi.mock('../../context/AccountingContext', () => ({
  useAccounting: () => accountingState,
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('../../hooks/useCompanyIdentity', () => ({
  useCompanyIdentity: () => ({
    company: authState.activeCompany
      ? { name: authState.activeCompany.name, baseCurrency: 'MWK' }
      : null,
    loading: false,
    error: null,
    reload: vi.fn(),
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  accountingState.currentView = 'dashboard';
  accountingState.isSidebarCollapsed = false;
  authState = {
    permissions: [],
    activeCompany: { id: 1, name: 'Prime Printing Ltd', role: 'Admin' },
    companies: [{ id: 1, name: 'Prime Printing Ltd', role: 'Admin' }],
    switchCompany: vi.fn(),
    user: { username: 'admin' },
  };
  window.localStorage.clear();
  window.location.hash = '#/workspace/dashboard';
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, json: async () => ({}) }))
  );
});

describe('SidebarNavigator (Hub-Based)', () => {
  it('renders global workspace and 9 business hubs without individual module links', () => {
    render(<SidebarNavigator />);

    expect(screen.getByRole('button', { name: 'Executive Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Flow Navigator' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All Documents' })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Customers & Sales/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Purchasing & Suppliers/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Inventory & Materials/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Production & Printing/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Finance & Accounting/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /People & Compliance/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Communications/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Analytics & Reports/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Administration/ })).toBeInTheDocument();

    // Individual modules are launched from hubs, not stacked in the main sidebar
    expect(screen.queryByRole('button', { name: /Invoices & A\/R/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Payroll Center/ })).toBeNull();
  });

  it('opens a hub landing page on click and highlights active parent hub for child modules', () => {
    accountingState.currentView = 'invoices';
    render(<SidebarNavigator />);

    const salesHub = screen.getByRole('button', { name: /Customers & Sales/ });
    expect(salesHub).toHaveAttribute('data-hub-active', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Purchasing & Suppliers/ }));
    expect(accountingState.setCurrentView).toHaveBeenCalledWith(
      'hub-purchasing-suppliers',
      undefined
    );
  });

  it('searches hubs, modules, and aliases with parent hub labels, keyboard navigation, and empty state', () => {
    render(<SidebarNavigator />);

    const search = screen.getByLabelText('Search hubs and modules');
    fireEvent.change(search, { target: { value: 'purchase order' } });

    const poOption = screen.getByRole('option', { name: /Purchase Orders/ });
    expect(poOption).toBeInTheDocument();
    expect(poOption).toHaveTextContent('Purchasing & Suppliers');

    fireEvent.keyDown(search, { key: 'Enter' });
    expect(accountingState.setCurrentView).toHaveBeenCalledWith('bills', {
      tab: 'purchaseOrders',
    });

    fireEvent.change(search, { target: { value: 'zzzz-no-match' } });
    expect(screen.getByRole('status')).toHaveTextContent(/No hubs or modules match/);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect((search as HTMLInputElement).value).toBe('');
  });

  it('filters hubs and search results strictly by user permissions', () => {
    authState.permissions = ['invoices:read'];
    render(<SidebarNavigator />);

    expect(screen.getByRole('button', { name: /Customers & Sales/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /People & Compliance/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Administration/ })).toBeNull();

    const search = screen.getByLabelText('Search hubs and modules');
    fireEvent.change(search, { target: { value: 'payroll' } });
    expect(screen.getByRole('status')).toHaveTextContent(/No hubs or modules match/);
  });

  it('renders consolidated badge counts on hubs and supports collapsed mode with tooltips', () => {
    const { rerender } = render(<SidebarNavigator />);

    const purchasingHub = screen.getByRole('button', {
      name: /Purchasing & Suppliers: 1 items needing attention/,
    });
    expect(purchasingHub.querySelector('.nav-count-warning')?.textContent).toBe('1');

    accountingState.isSidebarCollapsed = true;
    rerender(<SidebarNavigator />);

    const aside = document.getElementById('app-navigation-sidebar');
    expect(aside?.className).toContain('w-[68px]');

    const collapsedPurchasing = screen.getByRole('button', {
      name: /Purchasing & Suppliers: 1 items needing attention/,
    });
    expect(collapsedPurchasing).toHaveAttribute('data-tooltip', 'Purchasing & Suppliers');
    expect(collapsedPurchasing.querySelector('.nav-count-dot')).not.toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Expand sidebar and search hubs and modules' })
    );
    expect(accountingState.setIsSidebarCollapsed).toHaveBeenCalledWith(false);
  });

  it('renders organisation and financial year controls and shows switcher only for multi-company access', () => {
    const { rerender } = render(<SidebarNavigator />);

    expect(screen.getByText('Prime Printing Ltd')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Year 2 · FY26/ })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Click to switch organisation/ })
    ).toBeNull();

    authState.companies = [
      { id: 1, name: 'Prime Printing Ltd', role: 'Admin' },
      { id: 2, name: 'Prime Stationery Annex', role: 'Manager' },
    ];
    rerender(<SidebarNavigator />);

    const orgTrigger = screen.getByRole('button', {
      name: /Active organisation: Prime Printing Ltd/,
    });
    fireEvent.click(orgTrigger);
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Prime Stationery Annex' }));
    expect(authState.switchCompany).toHaveBeenCalledWith(2);
  });
});
