import React from 'react';
import { X } from 'lucide-react';

/**
 * Shared quotation editor building blocks.
 *
 * Extracted from QuotesView so the list view and the dedicated details
 * workspace can both render the same revision editor and status/date
 * helpers without duplicating them.
 */

export type LineDraft = {
  description: string;
  quantity: string;
  rate: string;
  unitCost?: string;
  itemId?: number | null;
  fulfillmentType?: 'stock' | 'custom_print';
  bomComponentCount?: number;
  depositPercent?: string;
  preDeliveryInvoiceAllowed?: boolean;
  printSpec?: {
    paper?: string;
    substrate?: string;
    dimensions?: string;
    sidesOrColors?: string;
    finishing?: string;
    artworkProofStatus?: string;
    notes?: string;
  };
};

export const emptyLine = (): LineDraft => ({
  description: '',
  quantity: '1',
  rate: '0',
  unitCost: '',
  itemId: null,
  depositPercent: '0',
  preDeliveryInvoiceAllowed: false,
  printSpec: {},
});

export const STATUS_TONE: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  sent: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  accepted: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  declined: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  expired: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  converted: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  converted_to_sales_order: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
};

export const statusLabel = (status: string) => status.replace(/_/g, ' ');
export const shortDate = (value?: string | null) => (value ? String(value).slice(0, 10) : '—');

export function LineEditor({ lines, onChange, onAdd, onRemove, catalogItems = [] }: {
  lines: LineDraft[];
  onChange: (idx: number, patch: Partial<LineDraft>) => void;
  onAdd: () => void;
  onRemove: (idx: number) => void;
  catalogItems?: any[];
}) {
  const setSpec = (idx: number, patch: Record<string, string>) => {
    const cur = lines[idx]?.printSpec || {};
    onChange(idx, { printSpec: { ...cur, ...patch } });
  };
  const onPickItem = (idx: number, itemIdRaw: string) => {
    if (!itemIdRaw) { onChange(idx, { itemId: null, unitCost: '' }); return; }
    const item = catalogItems.find((c: any) => String(c.id) === String(itemIdRaw));
    if (!item) return;
    const itemType = String(item.item_type || item.itemType || '').toLowerCase();
    const fulfillmentType = itemType === 'stationery' ? 'stock' : 'custom_print';
    const bomCount = Number(item.bom_component_count ?? item.bomComponentCount ?? 0);
    const resolvedUnitCost =
      bomCount > 0 && item.bom_unit_cost != null
        ? Number(item.bom_unit_cost)
        : Number(item.effective_unit_cost ?? item.effectiveUnitCost ?? item.unit_cost ?? item.unitCost ?? 0);
    onChange(idx, {
      itemId: Number(item.id),
      description: item.name || item.description || lines[idx].description,
      rate: String(item.sales_price ?? item.salesPrice ?? item.unit_cost ?? item.unitCost ?? 0),
      unitCost: Number.isFinite(resolvedUnitCost) ? String(resolvedUnitCost) : '',
      fulfillmentType,
      bomComponentCount: bomCount,
    });
  };
  return (
    <div className="space-y-3">
      {lines.map((l, i) => {
        const selected = catalogItems.find((c: any) => String(c.id) === String(l.itemId ?? ''));
        const itemType = String(selected?.item_type || selected?.itemType || '').toLowerCase();
        const fulfillmentType = l.fulfillmentType || (itemType === 'stationery' ? 'stock' : 'custom_print');
        const bomCount = Number(selected?.bom_component_count ?? selected?.bomComponentCount ?? l.bomComponentCount ?? 0);
        const unitCostVal =
          l.unitCost !== undefined && l.unitCost !== ''
            ? Number(l.unitCost)
            : selected
              ? bomCount > 0 && selected.bom_unit_cost != null
                ? Number(selected.bom_unit_cost)
                : Number(selected.effective_unit_cost ?? selected.effectiveUnitCost ?? selected.unit_cost ?? selected.unitCost ?? 0)
              : null;
        const rateVal = Number(l.rate || 0);
        const unitProfit = unitCostVal != null && Number.isFinite(unitCostVal) ? rateVal - unitCostVal : null;
        const marginPct = unitProfit != null && rateVal > 0 ? (unitProfit / rateVal) * 100 : null;
        return (
          <div key={i} className="rounded-lg border border-slate-200 dark:border-white/10 p-3 space-y-2">
            <div className="grid grid-cols-12 gap-2 items-center">
              <select value={l.itemId ? String(l.itemId) : ''} onChange={e => onPickItem(i, e.target.value)} aria-label={`Catalogue item for line ${i + 1}`} className="col-span-4 app-input">
                <option value="">Manual / custom line</option>
                {catalogItems.map((it: any) => (
                  <option key={it.id} value={String(it.id)}>{it.name} ({String(it.item_type || it.itemType)})</option>
                ))}
              </select>
              <input value={l.description} onChange={e => onChange(i, { description: e.target.value })} placeholder="Description" aria-label={`Description for revision line ${i + 1}`} className="col-span-3 app-input" />
              <input type="number" min="0" step="0.0001" value={l.quantity} onChange={e => onChange(i, { quantity: e.target.value })} placeholder="Qty" aria-label={`Quantity for revision line ${i + 1}`} className="col-span-1 app-input" />
              <input type="number" min="0" step="0.0001" value={l.rate} onChange={e => onChange(i, { rate: e.target.value })} placeholder="Rate" aria-label={`Rate for revision line ${i + 1}`} className="col-span-1 app-input" />
              <input type="number" min="0" max="100" step="0.01" value={l.depositPercent || '0'} onChange={e => onChange(i, { depositPercent: e.target.value })} placeholder="Dep %" aria-label={`Deposit percent for revision line ${i + 1}`} className="col-span-2 app-input" />
              <button type="button" onClick={() => onRemove(i)} aria-label={`Remove revision line ${i + 1}`} className="col-span-1 inline-flex h-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1 text-2xs">
              <span className={`rounded px-1.5 py-0.5 font-semibold ${fulfillmentType === 'stock' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' : 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300'}`}>{fulfillmentType === 'stock' ? 'Stock' : 'Custom Print'}</span>
              {fulfillmentType === 'stock' ? (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">No BOM required (Stock)</span>
              ) : (
                <span className={`rounded px-1.5 py-0.5 ${bomCount > 0 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'}`}>{bomCount > 0 ? 'BOM configured' : 'No BOM defined'}</span>
              )}
              {unitCostVal != null && Number.isFinite(unitCostVal) && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  Cost {unitCostVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  {marginPct != null ? ` · GM ${marginPct.toFixed(2)}%` : ''}
                </span>
              )}
              {Number(l.depositPercent || 0) > 0 && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">Deposit {l.depositPercent}%</span>}
            </div>
            <details className="text-2xs">
              <summary className="cursor-pointer font-semibold text-slate-500">Print specs / milestone</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input value={l.printSpec?.paper || ''} onChange={e => setSpec(i, { paper: e.target.value })} placeholder="Paper/substrate" className="app-input" />
                <input value={l.printSpec?.dimensions || ''} onChange={e => setSpec(i, { dimensions: e.target.value })} placeholder="Dimensions" className="app-input" />
                <input value={l.printSpec?.sidesOrColors || ''} onChange={e => setSpec(i, { sidesOrColors: e.target.value })} placeholder="Sides/colors" className="app-input" />
                <input value={l.printSpec?.finishing || ''} onChange={e => setSpec(i, { finishing: e.target.value })} placeholder="Finishing" className="app-input" />
                <input value={l.printSpec?.artworkProofStatus || ''} onChange={e => setSpec(i, { artworkProofStatus: e.target.value })} placeholder="Artwork/proof status" className="app-input" />
                <label className="flex items-center gap-2 px-1 text-slate-600 dark:text-slate-300">
                  <input type="checkbox" checked={Boolean(l.preDeliveryInvoiceAllowed) || Number(l.depositPercent || 0) > 0} onChange={e => onChange(i, { preDeliveryInvoiceAllowed: e.target.checked })} /> Allow pre-delivery/milestone billing
                </label>
              </div>
            </details>
          </div>
        );
      })}
      <button type="button" onClick={onAdd} className="text-2xs font-semibold text-blue-600">+ Add line</button>
    </div>
  );
}
