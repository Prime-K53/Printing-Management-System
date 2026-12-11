import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Pencil, Plus, Trash2 } from 'lucide-react';
import { commercialApi } from '../../services/commercialApi';
import { useAccounting } from '../../context/AccountingContext';
import type { BomComponent } from '../../types/accounting';
import {
  FormField,
  FormSection,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalShell,
  SummaryRow,
} from '../common/ui';

/**
 * Full edit form for an inventory item — mirrors the New Catalog Item modal.
 *
 * Master data only: it never touches `on_hand` or `avg_cost` (quantities are
 * owned by the perpetual stock ledger, valuation by the general ledger). Cost
 * fields are scoped by item type — a raw material carries a purchase cost and
 * unit conversion, while sellable items carry a selling price. BOM-backed items
 * (printed_product / printing_service) can edit their bill of materials here;
 * the server re-validates everything, so the gating below is a convenience.
 */

export interface EditItemModalProps {
  open: boolean;
  item: {
    id: string | number;
    sku: string;
    name: string;
    type: string;
    isStockManaged?: boolean;
    description?: string;
    reorderPoint?: number;
    cost?: number;
    purchaseUnitCost?: number;
    usageUnitCost?: number;
    salesPrice?: number;
    purchaseUnit?: string;
    usageUnit?: string;
    conversionFactor?: number;
    bomLines?: BomComponent[];
    bomComponentCount?: number;
    cogsAccountId?: string;
    incomeAccountId?: string;
    assetAccountId?: string;
  } | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const EditItemModal: React.FC<EditItemModalProps> = ({
  open,
  item,
  onClose,
  onSuccess,
}) => {
  const { inventoryItems, computeBomUnitCost, getRawUsageUnitCost, accounts } = useAccounting();

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [reorderPoint, setReorderPoint] = useState('0');
  const [unitCost, setUnitCost] = useState('0');
  const [salesPrice, setSalesPrice] = useState('0');
  const [purchaseUnit, setPurchaseUnit] = useState('Unit');
  const [usageUnit, setUsageUnit] = useState('Unit');
  const [conversionFactor, setConversionFactor] = useState('1');
  const [bomLines, setBomLines] = useState<BomComponent[]>([]);
  const [loadingBom, setLoadingBom] = useState(false);
  const [incomeAccountId, setIncomeAccountId] = useState('');
  const [cogsAccountId, setCogsAccountId] = useState('');
  const [isStockManaged, setIsStockManaged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rawMaterials = useMemo(
    () => inventoryItems.filter(i => i.type === 'raw_material'),
    [inventoryItems]
  );

  const isRaw = item?.type === 'raw_material';
  const supportsBom = item?.type === 'printed_product' || item?.type === 'printing_service';

  useEffect(() => {
    if (!open || !item) return;
    setSku(item.sku);
    setName(item.name);
    setDescription(item.description ?? '');
    setReorderPoint(String(item.reorderPoint ?? 0));
    const conv = Number(item.conversionFactor ?? 1) || 1;
    const initialCost =
      item.type === 'raw_material'
        ? item.purchaseUnitCost ??
          (item.usageUnitCost != null ? item.usageUnitCost * conv : Number(item.cost ?? 0))
        : Number(item.cost ?? 0);
    setUnitCost(String(initialCost));
    setSalesPrice(String(item.salesPrice ?? 0));
    setPurchaseUnit(item.purchaseUnit || 'Unit');
    setUsageUnit(item.usageUnit || 'Unit');
    setConversionFactor(String(conv));
    setBomLines(item.bomLines ? [...item.bomLines] : []);
    setIncomeAccountId(item.incomeAccountId || '');
    setCogsAccountId(item.cogsAccountId || '');
    setIsStockManaged(
      Boolean(item.isStockManaged ?? (item.type === 'raw_material' || item.type === 'stationery'))
    );
    setError(null);
    setSubmitting(false);

    // Pull the authoritative BOM from the server (list items don't carry lines).
    const backendId = Number(item.id);
    if (supportsBom && Number.isInteger(backendId) && backendId > 0) {
      setLoadingBom(true);
      commercialApi
        .getInventoryBom(backendId)
        .then(res => {
          setBomLines(
            (res.components || []).map((c: any) => ({
              rawMaterialId: String(c.raw_material_item_id),
              quantityPerUnit: Number(c.quantity_per_unit ?? 0),
            }))
          );
        })
        .catch(() => {})
        .finally(() => setLoadingBom(false));
    } else {
      setLoadingBom(false);
    }
  }, [open, item, supportsBom]);

  if (!open || !item) return null;

  const backendId = Number(item.id);
  const skuChanged = sku.trim().toLowerCase() !== item.sku.toLowerCase();
  const conversionInvalid = Number(conversionFactor) <= 0;
  const numericConv = Number(conversionFactor) > 0 ? Number(conversionFactor) : 1;
  const previewUsageUnitCost = isRaw ? (Number(unitCost) || 0) / numericConv : 0;
  const bomUnitCost = supportsBom ? computeBomUnitCost(bomLines) : 0;
  const sellingPriceNum = Number(salesPrice) || 0;
  const margin = supportsBom && sellingPriceNum > 0 ? sellingPriceNum - bomUnitCost : null;
  const marginPct = supportsBom && sellingPriceNum > 0 ? ((sellingPriceNum - bomUnitCost) / sellingPriceNum) * 100 : null;

  const updateBomLine = (index: number, updates: Partial<BomComponent>) =>
    setBomLines(prev => prev.map((l, i) => (i === index ? { ...l, ...updates } : l)));
  const addBomLine = () =>
    setBomLines(prev => [
      ...prev,
      { rawMaterialId: rawMaterials[0]?.id || '', quantityPerUnit: 1 },
    ]);
  const removeBomLine = (index: number) =>
    setBomLines(prev => prev.filter((_, i) => i !== index));

  const submit = async () => {
    if (submitting) return;
    if (!Number.isInteger(backendId) || backendId <= 0) {
      setError('This item is not linked to a server record yet, so it cannot be updated.');
      return;
    }
    if (!sku.trim()) {
      setError('SKU is required.');
      return;
    }
    if (!name.trim()) {
      setError('Item name is required.');
      return;
    }
    if (isRaw && conversionInvalid) {
      setError('Conversion factor must be greater than zero.');
      return;
    }
    if (supportsBom && bomLines.some(l => !l.rawMaterialId || !(l.quantityPerUnit > 0))) {
      setError('Every BOM line needs a raw material and a quantity greater than zero.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await commercialApi.updateInventoryItem(backendId, {
        sku: sku.trim(),
        name: name.trim(),
        description: description.trim() || null,
        isStockManaged:
          item.type === 'raw_material' || item.type === 'stationery'
            ? true
            : item.type === 'printed_product'
              ? isStockManaged
              : false,
        reorderPoint: reorderPoint.trim() === '' ? 0 : Number(reorderPoint),
        unitCost: !isRaw && !supportsBom ? (unitCost.trim() === '' ? 0 : Number(unitCost)) : undefined,
        purchaseUnitCost: isRaw ? (unitCost.trim() === '' ? 0 : Number(unitCost)) : undefined,
        costBasis: isRaw ? 'purchase' : undefined,
        salesPrice: isRaw ? 0 : salesPrice.trim() === '' ? 0 : Number(salesPrice),
        purchaseUnit: isRaw ? purchaseUnit.trim() || 'Unit' : undefined,
        usageUnit: isRaw ? usageUnit.trim() || 'Unit' : undefined,
        conversionFactor: isRaw ? Number(conversionFactor) : undefined,
        cogsAccountId: !isRaw && cogsAccountId ? Number(cogsAccountId) : undefined,
        incomeAccountId: !isRaw && incomeAccountId ? Number(incomeAccountId) : undefined,
      });
      if (supportsBom) {
        await commercialApi.setInventoryItemBom(
          backendId,
          bomLines.map(l => ({ rawMaterialItemId: Number(l.rawMaterialId), quantityPerUnit: l.quantityPerUnit }))
        );
      }
      const renamed = result.sku !== item.sku;
      onSuccess(
        renamed
          ? `Renamed ${item.sku} to ${result.sku} — ${result.name}`
          : `Updated ${result.sku} — ${result.name}`
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to update the inventory item.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell open={open} onClose={onClose} titleId="edit-item-modal-title" size="2xl">
      <ModalHeader
        titleId="edit-item-modal-title"
        title="Edit Item Details"
        subtitle={`Update master data for ${item.sku}`}
        tone="brand"
        icon={<Pencil className="h-4 w-4" />}
        onClose={onClose}
      />
      <form
        id="edit-item-form"
        onSubmit={e => {
          e.preventDefault();
          submit();
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <ModalBody columns={2}>
          <FormSection title="Identity">
            <FormField
              label="SKU"
              required
              hint={skuChanged ? `Renames ${item.sku} → ${sku.trim() || '…'}` : 'Unique within the company'}
            >
              <input
                type="text"
                value={sku}
                onChange={e => setSku(e.target.value)}
                maxLength={64}
                className="app-input font-mono"
              />
            </FormField>

            <FormField label="Item name" required>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                maxLength={200}
                className="app-input"
              />
            </FormField>

            <FormField label="Description">
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                rows={3}
                placeholder="Optional description"
                className="app-input resize-y"
              />
            </FormField>

            <FormField label="Reorder point" hint="Alert level used by low-stock reporting">
              <input
                type="number"
                min="0"
                step="0.0001"
                value={reorderPoint}
                onChange={e => setReorderPoint(e.target.value)}
                className="app-input font-mono"
              />
            </FormField>

            {item.type === 'printed_product' && (
              <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
                <input
                  type="checkbox"
                  checked={isStockManaged}
                  onChange={e => setIsStockManaged(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>
                  <span className="block font-semibold text-slate-800 dark:text-slate-100">
                    Hold in stock (FIFO Finished Goods)
                  </span>
                  <span className="block text-2xs text-slate-500">
                    Tracks manufactured production lots when completed to stock.
                  </span>
                </span>
              </label>
            )}
          </FormSection>

          <FormSection title={isRaw ? 'Cost & units' : supportsBom ? 'Selling price' : 'Cost & selling price'}>
            {isRaw ? (
              <>
                <FormField label={`Purchase cost (per ${purchaseUnit || 'purchase unit'})`} hint="Purchase-unit cost; inventory unit cost is derived automatically">
                  <input
                    type="number"
                    min="0"
                    step="0.0001"
                    value={unitCost}
                    onChange={e => setUnitCost(e.target.value)}
                    className="app-input font-mono"
                  />
                </FormField>

                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Purchase unit">
                    <input
                      type="text"
                      value={purchaseUnit}
                      onChange={e => setPurchaseUnit(e.target.value)}
                      placeholder="Ream"
                      className="app-input"
                    />
                  </FormField>
                  <FormField label="Usage unit">
                    <input
                      type="text"
                      value={usageUnit}
                      onChange={e => setUsageUnit(e.target.value)}
                      placeholder="Sheet"
                      className="app-input"
                    />
                  </FormField>
                </div>

                <FormField
                  label="Conversion factor"
                  required
                  hint={`1 ${purchaseUnit || 'purchase unit'} = how many ${usageUnit || 'usage units'}?`}
                >
                  <input
                    type="number"
                    min="0.0001"
                    step="0.0001"
                    value={conversionFactor}
                    onChange={e => setConversionFactor(e.target.value)}
                    aria-invalid={conversionInvalid}
                    className="app-input font-mono"
                  />
                </FormField>
                {conversionInvalid && (
                  <p className="text-2xs font-semibold text-rose-600 dark:text-rose-400">
                    Conversion factor must be greater than zero.
                  </p>
                )}

                <div className="rounded-lg border border-blue-200/70 bg-blue-50/70 p-3 font-mono text-2xs text-blue-900 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-200">
                  <div>
                    1 {purchaseUnit || 'purchase unit'} = {numericConv.toLocaleString()} {usageUnit || 'usage unit'}s
                  </div>
                  <div className="mt-0.5 font-semibold">
                    Inventory unit cost: K{previewUsageUnitCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} / {usageUnit || 'usage unit'}
                  </div>
                </div>

                <p className="rounded-lg bg-slate-50 p-3 text-2xs leading-relaxed text-slate-500 dark:bg-white/5 dark:text-slate-400">
                  Raw materials are never sold directly, so they carry no selling price.
                </p>
              </>
            ) : (
              <>
                {!supportsBom && (
                  <FormField label="Unit cost" hint="Standard cost per unit">
                    <input
                      type="number"
                      min="0"
                      step="0.0001"
                      value={unitCost}
                      onChange={e => setUnitCost(e.target.value)}
                      className="app-input font-mono"
                    />
                  </FormField>
                )}
                <FormField label="Selling price">
                  <input
                    type="number"
                    min="0"
                    step="0.0001"
                    value={salesPrice}
                    onChange={e => setSalesPrice(e.target.value)}
                    className="app-input font-mono"
                  />
                </FormField>
                <p className="rounded-lg bg-slate-50 p-3 text-2xs leading-relaxed text-slate-500 dark:bg-white/5 dark:text-slate-400">
                  Selling price does not affect stock quantity or valuation.
                </p>
              </>
            )}
          </FormSection>

          {!isRaw && (
            <FormSection title="Accounts">
              <FormField label="Income account">
                <select
                  value={incomeAccountId}
                  onChange={e => setIncomeAccountId(e.target.value)}
                  className="app-input"
                >
                  <option value="">Default</option>
                  {accounts.map(a => (
                    <option key={a.id} value={String(a.id)}>
                      {a.code ? `${a.code} — ` : ''}{a.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="COGS account">
                <select
                  value={cogsAccountId}
                  onChange={e => setCogsAccountId(e.target.value)}
                  className="app-input"
                >
                  <option value="">Default</option>
                  {accounts.map(a => (
                    <option key={a.id} value={String(a.id)}>
                      {a.code ? `${a.code} — ` : ''}{a.name}
                    </option>
                  ))}
                </select>
              </FormField>
            </FormSection>
          )}

          {supportsBom && (
            <div className="lg:col-span-2">
              <FormSection title="Bill of materials">
                {loadingBom ? (
                  <p className="text-body text-slate-500">Loading BOM…</p>
                ) : (
                  <div className="space-y-2">
                    {bomLines.length === 0 && (
                      <p className="text-2xs text-slate-500">
                        No raw materials yet. Add the components consumed per unit.
                      </p>
                    )}
                    {bomLines.map((line, i) => {
                      const rm = rawMaterials.find(r => r.id === line.rawMaterialId);
                      const rmUnitCost = rm ? getRawUsageUnitCost(rm.id) : 0;
                      const extCost = rmUnitCost * (Number(line.quantityPerUnit) || 0);
                      return (
                        <div key={i} className="grid grid-cols-12 items-end gap-2">
                          <div className="col-span-5">
                            <select
                              value={line.rawMaterialId}
                              onChange={e => updateBomLine(i, { rawMaterialId: e.target.value })}
                              className="app-input"
                            >
                              <option value="">Select raw material…</option>
                              {rawMaterials.map(mat => (
                                <option key={mat.id} value={mat.id}>
                                  {mat.sku} — {mat.name} (K{getRawUsageUnitCost(mat.id).toFixed(2)}/{mat.usageUnit || 'Unit'})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-3 flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0.0001"
                              step="0.0001"
                              value={line.quantityPerUnit}
                              onChange={e => updateBomLine(i, { quantityPerUnit: Number(e.target.value) })}
                              className="app-input font-mono text-right"
                              aria-label={`Quantity per unit for line ${i + 1}`}
                            />
                            <span className="whitespace-nowrap text-2xs text-slate-500 dark:text-slate-400">
                              {rm?.usageUnit || 'Unit'}
                            </span>
                          </div>
                          <div className="col-span-3 text-right font-mono text-xs text-slate-700 dark:text-slate-200 pb-2">
                            <div>K{extCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                            <div className="text-[10px] text-slate-400">
                              @ K{rmUnitCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                            </div>
                          </div>
                          <div className="col-span-1 text-right">
                            <button
                              type="button"
                              onClick={() => removeBomLine(i)}
                              className="rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-white/10 dark:hover:bg-rose-500/10"
                              aria-label={`Remove BOM line ${i + 1}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={addBomLine}
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-body font-medium text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add raw material
                    </button>
                  </div>
                )}
              </FormSection>
              <div className="mt-3 grid grid-cols-3 gap-3">
                <SummaryRow label="Rolled-up unit cost" value={`K${bomUnitCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
                <SummaryRow
                  label="Unit profit"
                  value={margin == null ? '—' : `K${margin.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                />
                <SummaryRow
                  label="Gross margin"
                  value={marginPct == null ? '—' : `${Math.round(marginPct) || 0}%`}
                />
              </div>
            </div>
          )}

          <div className="lg:col-span-2">
            <SummaryRow
              label="Stock & valuation"
              value="Unchanged — quantities live in the stock ledger, not in master data"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-body text-rose-700 lg:col-span-2 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </ModalBody>
        <ModalFooter
          onCancel={onClose}
          submitLabel={skuChanged ? 'Save & Rename' : 'Save Changes'}
          submitIcon={<Pencil className="h-3.5 w-3.5" />}
          busy={submitting}
          disabled={
            !sku.trim() ||
            !name.trim() ||
            (isRaw && conversionInvalid) ||
            !Number.isInteger(backendId) ||
            backendId <= 0
          }
        />
      </form>
    </ModalShell>
  );
};

export default EditItemModal;