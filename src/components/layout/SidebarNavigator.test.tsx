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
  it('renders pinned modules, global workspace and business hub accordions', () => {
    render(<SidebarNavigator />);

    // Pinned daily-work modules are one click away (no hub landing first)
    expect(screen.getByRole('link', { name: /Quick Photocopy & Print/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Invoices & A\/R/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Printing Contracts/ })).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Executive Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Flow Navigator' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All Documents' })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Customers & Sales/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Purchasing & Suppliers/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Inventory & Materials/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Production & Printing/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Finance & Accounting/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /People & Compliance/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Communications/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Analytics & Reports/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Administration/ })).toBeInTheDocument();

    // Non-pinned modules stay hidden until their hub accordion is expanded
    expect(screen.queryByRole('link', { name: /Payroll Center/ })).toBeNull();
  });

  it('opens a hub landing page from the open-hub link and highlights active parent hub for child modules', () => {
    accountingState.currentView = 'invoices';
    render(<SidebarNavigator />);

    const salesHub = screen.getByRole('button', { name: /Customers & Sales/ });
    expect(salesHub).toHaveAttribute('data-hub-active', 'true');

    fireEvent.click(screen.getByRole('link', { name: 'Open Purchasing & Suppliers hub' }));
    expect(accountingState.setCurrentView).toHaveBeenCalledWith(
      'hub-purchasing-suppliers',
      undefined
    );
  });

  it('expands a hub accordion on toggle and navigates to a module with its route query', () => {
    render(<SidebarNavigator />);

    const purchasingToggle = screen.getByRole('button', { name: /Purchasing & Suppliers/ });
    expect(purchasingToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: /^Bills\b/ })).toBeNull();

    fireEvent.click(purchasingToggle);
    expect(purchasingToggle).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('link', { name: /^Bills\b/ }));
    expect(accountingState.setCurrentView).toHaveBeenCalledWith('bills', {
      tab: 'bills',
      filter: 'open',
    });
  });

  it('does not render Quick Action or sidebar navigation search', () => {
    render(<SidebarNavigator />);

    expect(screen.queryByRole('button', { name: 'Quick Action' })).toBeNull();
    expect(screen.queryByLabelText('Search hubs and modules')).toBeNull();
    expect(screen.queryByPlaceholderText(/Search hubs & modules/)).toBeNull();
  });

  it('filters hubs strictly by user permissions', () => {
    authState.permissions = ['invoices:read'];
    render(<SidebarNavigator />);

    expect(screen.getByRole('button', { name: /Customers & Sales/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /People & Compliance/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Administration/ })).toBeNull();
  });

  it('renders consolidated badge counts on hubs and supports collapsed mode with a flyout preview', () => {
    const { rerender } = render(<SidebarNavigator />);

    const purchasingHub = screen.getByRole('button', {
      name: /Purchasing & Suppliers: 1 items needing attention/,
    });
    expect(purchasingHub.querySelector('.nav-count-warning')?.textContent).toBe('1');

    accountingState.isSidebarCollapsed = true;
    rerender(<SidebarNavigator />);

    const aside = document.getElementById('app-navigation-sidebar');
    expect(aside?.className).toContain('w-[68px]');

    const collapsedPurchasing = screen.getByRole('link', {
      name: /Purchasing & Suppliers: 1 items needing attention/,
    });
    expect(collapsedPurchasing.querySelector('.nav-count-dot')).not.toBeNull();

    // Hovering (or focusing) a rail icon opens the fixed flyout with the
    // hub's modules, so collapsed navigation stays one click from a module.
    fireEvent.mouseEnter(collapsedPurchasing);
    const flyout = screen.getByRole('menu', { name: 'Purchasing & Suppliers' });
    expect(flyout.className).toContain('sidebar-flyout');
    fireEvent.click(screen.getByRole('link', { name: /^Bills\b/ }));
    expect(accountingState.setCurrentView).toHaveBeenCalledWith('bills', {
      tab: 'bills',
      filter: 'open',
    });
  });

  it('keeps company and financial-year context out of the desktop sidebar footer', () => {
    render(<SidebarNavigator />);

    // Single source is the topbar context cluster (CompanySwitcher +
    // FinancialYearSwitcher in AppHeader); the desktop footer only collapses.
    expect(screen.queryByRole('button', { name: /Year 2 · FY26/ })).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Click to switch organisation/ })
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(accountingState.setIsSidebarCollapsed).toHaveBeenCalledWith(true);
  });
});
