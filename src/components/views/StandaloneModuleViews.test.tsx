import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../../context/AccountingContext', () => ({
  useAccounting: () => ({
    openSettingsDestination: vi.fn(),
    setCurrentView: vi.fn(),
    triggerShortcutNotice: vi.fn(),
  }),
}));

vi.mock('./InvoicesView', () => ({
  InvoicesView: ({ lockedTab, title, subtitle }: any) => (
    <div
      data-testid="invoices-view"
      data-locked-tab={lockedTab ?? ''}
      data-title={title ?? ''}
      data-subtitle={subtitle ?? ''}
    />
  ),
  CustomerPaymentsTable: () => null,
}));

vi.mock('./smart-ops/MarketingMessagesTab', () => ({
  MarketingMessagesTab: () => <div data-testid="marketing-messages-tab" />,
}));
vi.mock('./smart-ops/PriceCardsTab', () => ({
  PriceCardsTab: () => <div data-testid="price-cards-tab" />,
}));
vi.mock('./smart-ops/ReferralsTab', () => ({
  ReferralsTab: () => <div data-testid="referrals-tab" />,
}));
vi.mock('./smart-ops/PromotionsTab', () => ({
  PromotionsTab: () => <div data-testid="promotions-tab" />,
}));
vi.mock('./smart-ops/TranscriptionRedesignTab', () => ({
  TranscriptionRedesignTab: () => <div data-testid="transcription-tab" />,
}));
vi.mock('../pos/ShiftManager', () => ({
  ShiftManager: () => <div data-testid="shift-manager" />,
}));
vi.mock('../pos/SuspendedSalesView', () => ({
  SuspendedSalesView: () => <div data-testid="suspended-sales" />,
}));
vi.mock('../pos/RefundPanel', () => ({
  RefundPanel: () => <div data-testid="refund-panel" />,
}));
vi.mock('../pos/BarcodeScanner', () => ({
  BarcodeScanner: () => <div data-testid="barcode-scanner" />,
}));
vi.mock('../pos/OnlineStatusBanner', () => ({
  OnlineStatusBanner: () => <div data-testid="online-status-banner" />,
}));

import { CreditMemosView } from './CreditMemosView';
import { RecurringInvoicesView } from './RecurringInvoicesView';
import { RemindersLogView } from './RemindersLogView';
import { MarketingMessagesView } from './MarketingMessagesView';
import { PriceCardsView } from './PriceCardsView';
import { ReferralsView } from './ReferralsView';
import { CashierShiftView } from './CashierShiftView';
import { PromotionsView } from './PromotionsView';
import { TranscriptionRedesignView } from './TranscriptionRedesignView';

describe('standalone invoice-section module views', () => {
  it('pin their ledger section with module title/subtitle', () => {
    const { rerender } = render(<CreditMemosView />);
    let el = screen.getByTestId('invoices-view');
    expect(el.getAttribute('data-locked-tab')).toBe('creditMemos');
    expect(el.getAttribute('data-title')).toBe('Credit Memos');

    rerender(<RecurringInvoicesView />);
    el = screen.getByTestId('invoices-view');
    expect(el.getAttribute('data-locked-tab')).toBe('recurring');
    expect(el.getAttribute('data-title')).toBe('Recurring');

    rerender(<RemindersLogView />);
    el = screen.getByTestId('invoices-view');
    expect(el.getAttribute('data-locked-tab')).toBe('collections');
    expect(el.getAttribute('data-title')).toBe('Reminders & Log');
  });
});

describe('standalone Operations Hub module views', () => {
  it('render only their own section under a module header', () => {
    const { rerender } = render(<MarketingMessagesView />);
    expect(screen.getByRole('heading', { name: 'Marketing Messages' })).toBeInTheDocument();
    expect(screen.getByTestId('marketing-messages-tab')).toBeInTheDocument();

    rerender(<PriceCardsView />);
    expect(screen.getByRole('heading', { name: 'Price Cards' })).toBeInTheDocument();
    expect(screen.getByTestId('price-cards-tab')).toBeInTheDocument();

    rerender(<ReferralsView />);
    expect(screen.getByRole('heading', { name: 'Referrals' })).toBeInTheDocument();
    expect(screen.getByTestId('referrals-tab')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Configure in Master Settings Centre/ })).toBeInTheDocument();

    rerender(<CashierShiftView />);
    expect(screen.getByRole('heading', { name: 'Cashier Shift' })).toBeInTheDocument();
    expect(screen.getByTestId('shift-manager')).toBeInTheDocument();
    expect(screen.getByTestId('suspended-sales')).toBeInTheDocument();
    expect(screen.getByTestId('barcode-scanner')).toBeInTheDocument();
    expect(screen.getByTestId('refund-panel')).toBeInTheDocument();

    rerender(<PromotionsView />);
    expect(screen.getByRole('heading', { name: 'Promotions' })).toBeInTheDocument();
    expect(screen.getByTestId('promotions-tab')).toBeInTheDocument();

    rerender(<TranscriptionRedesignView />);
    expect(screen.getByRole('heading', { name: 'Transcription & Redesign' })).toBeInTheDocument();
    expect(screen.getByTestId('transcription-tab')).toBeInTheDocument();
  });
});
