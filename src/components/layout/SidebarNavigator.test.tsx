import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SidebarNavigator } from './SidebarNavigator';

const accountingState = {
  currentView: 'dashboard',
  setCurrentView: vi.fn(),
  invoices: [{ status: 'sent' }, { status: 'paid' }],
  bills: [{ status: 'open' }],
  inventoryItems: [{ type: 'stationery', onHand: 1, reorderPoint: 5 }],
  quickPrintJobs: [{}],
  examPapers: [{ status: 'completed' }],
  printingContracts: [{ status: 'active' }],
  setIsNewInvoiceOpen: vi.fn(),
  setIsReceivePaymentOpen: vi.fn(),
  setIsEnterBillOpen: vi.fn(),
  setIsWriteCheckOpen: vi.fn(),
  setIsPosModalOpen: vi.fn(),
  isSidebarCollapsed: false,
  isMobileDrawerOpen: false,
  setIsMobileDrawerOpen: vi.fn(),
};

vi.mock('../../context/AccountingContext', () => ({
  useAccounting: () => accountingState,
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ permissions: [], activeCompany: undefined, user: undefined }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  accountingState.currentView = 'dashboard';
  accountingState.isSidebarCollapsed = false;
  window.localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, json: async () => ({}) }))
  );
});

describe('SidebarNavigator', () => {
  it('restores the module filter and matches by label, alias and group', async () => {
    render(<SidebarNavigator />);

    const filter = await screen.findByLabelText('Filter navigation modules');
    expect(filter).toBeInTheDocument();

    // Default-collapsed groups stay collapsed until needed.
    expect(screen.queryByRole('button', { name: /Payroll Center/ })).toBeNull();

    fireEvent.change(filter, { target: { value: 'payroll' } });
    expect(await screen.findByRole('button', { name: /Payroll Center/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Executive Dashboard/ })).toBeNull();

    fireEvent.change(filter, { target: { value: 'accounts receivable' } });
    expect(await screen.findByRole('button', { name: /Invoices & A\/R/ })).toBeInTheDocument();

    fireEvent.change(filter, { target: { value: 'zzzz-no-match' } });
    expect(await screen.findByText(/No modules match/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear module filter' }));
    expect((screen.getByLabelText('Filter navigation modules') as HTMLInputElement).value).toBe('');
  });

  it('badges use semantic tone classes and a descriptive accessible name', async () => {
    render(<SidebarNavigator />);

    const billsButton = await screen.findByRole('button', { name: /Bills & A\/P: 1 open bills/ });
    const badge = billsButton.querySelector('.nav-count-warning');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toBe('1');
  });

  it('shows recently visited modules (excluding the active view)', async () => {
    const { rerender } = render(<SidebarNavigator />);
    expect(await screen.findByRole('button', { name: /Executive Dashboard/ })).toBeInTheDocument();

    accountingState.currentView = 'invoices';
    rerender(<SidebarNavigator />);

    await waitFor(() => expect(screen.getByText('Recent')).toBeInTheDocument());
    expect(screen.getAllByRole('button', { name: /Executive Dashboard/ }).length).toBeGreaterThan(0);
  });

  it('collapsed rail shows count dots and opens a group flyout on hover', async () => {
    accountingState.isSidebarCollapsed = true;
    render(<SidebarNavigator />);

    const billsButton = await screen.findByRole('button', { name: /Bills & A\/P: 1 open bills/ });
    expect(billsButton.querySelector('.nav-count-dot')).not.toBeNull();

    fireEvent.mouseEnter(billsButton);
    expect(await screen.findByText('Vendors & Expenses')).toBeInTheDocument();

    const vendorButtons = screen.getAllByRole('button', { name: /Vendor Center/ });
    fireEvent.click(vendorButtons[vendorButtons.length - 1]);
    expect(accountingState.setCurrentView).toHaveBeenCalledWith('vendors');
  });
});
