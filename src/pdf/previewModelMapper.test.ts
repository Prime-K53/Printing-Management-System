import { describe, expect, it } from 'vitest';
import type { DocumentPreviewModel } from '../types/documents';
import { mapPreviewModelToPrimeDoc } from './previewModelMapper';
import { validateDocumentData } from './documentValidation';

const makePosPreviewModel = (
  posMetaOverrides: Partial<NonNullable<DocumentPreviewModel['posMeta']>> = {}
): DocumentPreviewModel => ({
  kind: 'sales_receipt',
  id: 199,
  backendId: 199,
  title: 'POS Sales Receipt',
  documentNumber: 'POS-00099',
  status: 'completed',
  documentDate: '2026-12-08',
  currencyCode: 'MWK',
  company: { name: 'Prime Printing', currency: 'K' },
  counterparty: { roleLabel: 'Customer', name: 'Walk-In Cash Customer' },
  lines: [],
  totals: { subtotal: 250, taxRate: 16, taxAmount: 40, total: 290 },
  posMeta: {
    paymentMethod: 'Cash',
    amountTendered: 290,
    changeGiven: 0,
    discount: 0,
    items: [{ desc: 'POS Counter Sale (SR-00199)', qty: 1, price: 250, total: 250 }],
    ...posMetaOverrides,
  },
});

describe('POS receipt preview mapping', () => {
  it('defaults a missing cashier name so receipt preview validation passes', () => {
    const model = makePosPreviewModel();
    const mapped = mapPreviewModelToPrimeDoc(model);
    expect(mapped?.type).toBe('POS_RECEIPT');
    // Company snapshot rides along so the receipt header prints address/contact.
    expect((mapped?.data as any).company).toEqual(model.company);
    expect((mapped?.data as any).cashierName).toBe('System User');
    expect(validateDocumentData('POS_RECEIPT', mapped?.data)).toEqual({ valid: true });
  });

  it('treats a whitespace-only cashier name as missing', () => {
    const mapped = mapPreviewModelToPrimeDoc(makePosPreviewModel({ cashierName: '   ' }));
    expect((mapped?.data as any).cashierName).toBe('System User');
    expect(validateDocumentData('POS_RECEIPT', mapped?.data).valid).toBe(true);
  });

  it('preserves a real cashier name from the order', () => {
    const mapped = mapPreviewModelToPrimeDoc(makePosPreviewModel({ cashierName: 'amina' }));
    expect((mapped?.data as any).cashierName).toBe('amina');
    expect(validateDocumentData('POS_RECEIPT', mapped?.data)).toEqual({ valid: true });
  });

  it('validation still rejects a blank cashier name on raw receipt data', () => {
    const result = validateDocumentData('POS_RECEIPT', {
      receiptNumber: 'POS-00099',
      cashierName: '',
      paymentMethod: 'Cash',
      date: '2026-12-08',
      total: 290,
      items: [{ desc: 'Sale', qty: 1, price: 250, total: 250 }],
    });
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Cashier name');
  });
});
