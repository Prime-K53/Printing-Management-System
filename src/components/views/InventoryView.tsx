import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useAccounting } from '../../context/AccountingContext';
import { downloadSafeCsv } from '../../utils/csv';
import { useAuth } from '../../context/AuthContext';
import { commercialApi } from '../../services/commercialApi';
import {
  BomComponent,
  INVOICEABLE_ITEM_TYPES,
  InventoryItem,
  ItemVariant,
  ITEM_TYPE_LABELS,
  STOCKED_ITEM_TYPES,
} from '../../types/accounting';
import { formatCurrency, getCurrencySymbol } from '../../utils/currency';
import { appDialog } from '../../design-system';
import { AdvancedActionsMenu } from '../actions/AdvancedActionsMenu';
import { resolveActions } from '../../actions/evaluateActions';
import type { ActionEligibilityContext, AdvancedActionDefinition } from '../../actions/types';
import {
  TransactionDetailDrawer,
  TransactionActionMenu,
  TransactionContextMenu,
  TransactionSelectionProvider,
  useTransactionSelection,
  type DetailSection,
} from '../../transaction-interaction';
import {
  Package,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  Layers,
  X,
  FileText,
  Copy,
  SlidersHorizontal,
  Trash2,
  Save,
  Tags,
  Calculator,
  PackageMinus,
  Truck,
  ClipboardList,
  History,
  Boxes,
  BarChart3,
  ShoppingCart,
  Pencil,
  Download,
  Upload,
  Loader2,
  ChevronDown,
} from 'lucide-react';
import { InventoryItemDrawer } from '../inventory/InventoryItemDrawer';
import { ItemDetailsWorkspace } from '../inventory/ItemDetailsWorkspace';
import { NewItemModal } from '../modals/NewItemModal';
import { ExcelImportModal } from '../modals/ExcelImportModal';
import { excelApi } from '../../services/excelApi';
import { Button, ModalHeader, ModalShell, PageHeader, PageShell } from '../common/ui';
import { TableSelectionBar } from '../common/TableSelectionBar';
import { RecordNumberLink } from '../common/RecordNumberLink';
import {
  OPEN_INVENTORY_EVENT,
  consumePendingInventoryTarget,
  type GenericRecordOpenTarget,
} from '../../services/recordNavigation';

type DrawerTabId =
  | 'overview'
  | 'ledger'
  | 'movements'
  | 'bom'
  | 'consumption'
  | 'transactions'
  | 'suppliers';

/**
 * Open the detail drawer on a specific tab. Every drill-down menu item funnels
 * through here so a "View Stock Ledger" action lands on the ledger, not on a
 * generic overview.
 */
const openDetail = (
  itemId: number | string,
  sku: string,
  name: string,
  tab: DrawerTabId,
  setItem: (id: number | null) => void,
  setLabel: (v: { sku?: string; name?: string }) => void,
  setTab: (t: DrawerTabId) => void
) => {
  setLabel({ sku, name });
  setTab(tab);
  setItem(Number(itemId));
};
import { StockDamageModal } from '../inventory/StockDamageModal';
import { StockTransferModal } from '../inventory/StockTransferModal';
import { StockCountModal } from '../inventory/StockCountModal';
import { TransferReceiveModal } from '../inventory/TransferReceiveModal';

interface InventoryTableProps<TRow extends { id: string | number }> {
  rows: TRow[];
  colSpan: number;
  emptyMessage: string;
  renderHeader: () => React.ReactNode;
  renderCells: (row: TRow) => React.ReactNode;
  onRowClick: (row: TRow) => void;
  onRowContextMenu: (row: TRow, point: { x: number; y: number }) => void;
  selectedId: string | number | null;
  highlightedId?: string | number | null;
  notify: (message: string, tone?: 'success' | 'error' | 'warning' | 'info') => void;
  exportName: string;
  exportHeader: string[];
  exportRows: (rows: TRow[]) => any[][];
}

function InventoryTableInner<TRow extends { id: string | number }>({
  rows,
  colSpan,
  emptyMessage,
  renderHeader,
  renderCells,
  onRowClick,
  onRowContextMenu,
  selectedId,
  highlightedId = null,
  notify,
  exportName,
  exportHeader,
  exportRows,
}: InventoryTableProps<TRow>) {
  const selection = useTransactionSelection();
  useEffect(() => {
    selection.setOrderedIds(rows.map((r) => r.id));
  }, [rows, selection]);
  const selectedRows = rows.filter((r) => selection.isSelected(r.id));
  const allSelected = rows.length > 0 && rows.every((r) => selection.isSelected(r.id));

  const exportSelected = () => {
    downloadSafeCsv(exportName, exportHeader, exportRows(selectedRows));
    notify(`Exported ${selectedRows.length} item(s)`);
  };

  return (
    <>
      <TableSelectionBar
        count={selectedRows.length}
        onExportCsv={exportSelected}
        onClear={() => selection.clear()}
        className="mx-1"
      />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase tracking-wider font-bold text-2xs border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-3 py-3 w-8">
                <input
                  type="checkbox"
                  aria-label="Select all items"
                  checked={allSelected}
                  onChange={() => (allSelected ? selection.clear() : selection.selectAll(rows.map((r) => r.id)))}
                />
              </th>
              {renderHeader()}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={colSpan + 1} className="px-4 py-10 text-center text-slate-500 font-sans">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const isSelected = selection.isSelected(row.id);
                const isHighlighted = highlightedId != null && String(highlightedId) === String(row.id);
                return (
                  <tr
                    key={row.id}
                    data-record-id={`inv-item-${row.id}`}
                    data-highlighted={isHighlighted ? 'true' : undefined}
                    onClick={() => onRowClick(row)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onRowContextMenu(row, { x: e.clientX, y: e.clientY });
                    }}
                    className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850/50 ${
                      isHighlighted
                        ? 'bg-brand-50/95 dark:bg-brand-900/35 ring-2 ring-inset ring-brand-500/80 dark:ring-brand-400/80'
                        : isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-900/20'
                        : selectedId === row.id
                        ? 'bg-blue-50/70 dark:bg-blue-900/20 ring-1 ring-inset ring-blue-200 dark:ring-blue-800'
                        : ''
                    }`}
                  >
                    <td className="px-3 py-3 align-top" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.id}`}
                        checked={isSelected}
                        onChange={(e) => selection.toggle(row.id, { shiftKey: (e.nativeEvent as MouseEvent).shiftKey })}
                      />
                    </td>
                    {renderCells(row)}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function InventoryTable<TRow extends { id: string | number }>(props: InventoryTableProps<TRow>) {
  return (
    <TransactionSelectionProvider>
      <InventoryTableInner {...props} />
    </TransactionSelectionProvider>
  );
}

export const InventoryView: React.FC = () => {
  const {
    companyProfile,
    inventoryItems,
    setIsNewItemOpen,
    setIsNewInvoiceOpen,
    getRawUsageUnitCost,
    computeBomUnitCost,
    getItemUnitCost,
    triggerShortcutNotice,
    setCurrentView,
  } = useAccounting();
  const { hasPermission, authenticated, permissions, activeCompany } = useAuth();
  const canWriteInventory = hasPermission('inventory:write');
  const canAdjustStock = hasPermission('inventory:adjust');
  const canTransferStock = hasPermission('inventory:transfer');
  const canRunStockCount = hasPermission('inventory:count');
  const canRecordDamage = hasPermission('inventory:damage');
  const canDeactivateItem = hasPermission('inventory:deactivate');
  const currency = companyProfile.currency || 'K';
  const currencySymbol = getCurrencySymbol(currency);

  // Advanced operations: detail drawer plus the stock damage / transfer / count dialogs.
  const [detailItemId, setDetailItemId] = useState<number | null>(null);
  const [detailItemLabel, setDetailItemLabel] = useState<{ sku?: string; name?: string }>({});
  const [detailTab, setDetailTab] = useState<DrawerTabId>('overview');
  const [damageItem, setDamageItem] = useState<InventoryItem | null>(null);
  const [editItem, setEditItem] = useState<InventoryItem | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferItemId, setTransferItemId] = useState<string | number | null>(null);
  const [countOpen, setCountOpen] = useState(false);
  const [countItemId, setCountItemId] = useState<string | number | null>(null);
  const [receiveTransferOpen, setReceiveTransferOpen] = useState(false);
  const [importExcelOpen, setImportExcelOpen] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | number | null>(null);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; item: InventoryItem } | null>(null);

  const handleExportExcel = useCallback(async () => {
    setExportingExcel(true);
    try {
      await excelApi.exportEntity('inventory');
      triggerShortcutNotice('Exported inventory items to Excel (.xlsx).', 'success');
    } catch (err) {
      triggerShortcutNotice(
        err instanceof Error ? err.message : 'Failed to export inventory items to Excel.',
        'error'
      );
    } finally {
      setExportingExcel(false);
    }
  }, [triggerShortcutNotice]);

  // Unified full-page Item Details Workspace state (with double-click guard)
  const [workspaceItemId, setWorkspaceItemId] = useState<number | null>(null);
  const [workspaceData, setWorkspaceData] = useState<any | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const openingWorkspaceRef = useRef<{ id: number; at: number } | null>(null);

  const openItemWorkspace = useCallback(async (id: number, opts?: { force?: boolean }) => {
    const numId = Number(id);
    if (!Number.isFinite(numId) || numId <= 0) return;
    const now = Date.now();
    if (
      !opts?.force &&
      openingWorkspaceRef.current &&
      openingWorkspaceRef.current.id === numId &&
      now - openingWorkspaceRef.current.at < 450
    ) {
      return;
    }
    openingWorkspaceRef.current = { id: numId, at: now };
    setWorkspaceItemId(numId);
    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const payload = await commercialApi.getInventoryItemWorkspace(numId);
      setWorkspaceData(payload);
    } catch (err: any) {
      setWorkspaceError(err?.message || 'Failed to load item details workspace.');
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const refreshActiveWorkspace = useCallback(() => {
    if (workspaceItemId != null) {
      void openItemWorkspace(workspaceItemId, { force: true });
    }
  }, [workspaceItemId, openItemWorkspace]);

  const activeWorkspaceInventoryItem = useMemo<InventoryItem | null>(() => {
    if (workspaceItemId == null) return null;
    return inventoryItems.find(i => Number(i.id) === Number(workspaceItemId)) ?? null;
  }, [inventoryItems, workspaceItemId]);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');

  const applyInventoryTarget = React.useCallback(
    (target: GenericRecordOpenTarget) => {
      const match = inventoryItems.find((item) => {
        if (target.recordId && String(item.id) === String(target.recordId)) return true;
        if (target.recordNumber && item.sku.toLowerCase() === target.recordNumber.toLowerCase()) return true;
        return false;
      });
      if (!match) return;
      setSearchQuery('');
      setFilterType('all');
      setSelectedItemId(Number(match.id));
      setHighlightedItemId(String(match.id));
      window.setTimeout(() => {
        const el = document.querySelector(`tr[data-record-id="inv-item-${match.id}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    },
    [inventoryItems]
  );

  useEffect(() => {
    const pending = consumePendingInventoryTarget();
    if (pending) applyInventoryTarget(pending);
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<GenericRecordOpenTarget>).detail;
      if (detail) applyInventoryTarget(detail);
    };
    window.addEventListener(OPEN_INVENTORY_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_INVENTORY_EVENT, onOpen);
  }, [applyInventoryTarget]);
  const [itemToAdjust, setItemToAdjust] = useState<InventoryItem | null>(null);
  const [adjustmentQty, setAdjustmentQty] = useState<number>(0);
  const [adjustmentQtyUnit, setAdjustmentQtyUnit] = useState<'inventory' | 'purchase'>('inventory');
  const [adjustmentReason, setAdjustmentReason] = useState('Physical count audit adjustment');
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [savingItem, setSavingItem] = useState(false);

  // BOM Inspector / Editor state (for Printed Products & Printing Services)
  const [bomEditItem, setBomEditItem] = useState<InventoryItem | null>(null);
  const [draftBomLines, setDraftBomLines] = useState<BomComponent[]>([]);
  const [draftSalesPrice, setDraftSalesPrice] = useState<number>(0);

  // Raw Material Conversion & Cost Editor
  const [rawEditItem, setRawEditItem] = useState<InventoryItem | null>(null);
  const [draftRawCost, setDraftRawCost] = useState<number>(0);
  const [draftPurchaseUnit, setDraftPurchaseUnit] = useState('Ream');
  const [draftUsageUnit, setDraftUsageUnit] = useState('Sheet');
  const [draftConversionFactor, setDraftConversionFactor] = useState<number>(500);

  // Variants Manager Modal (for Stationery & Printed Products)
  const [variantEditItem, setVariantEditItem] = useState<InventoryItem | null>(null);
  const [draftVariants, setDraftVariants] = useState<ItemVariant[]>([]);

  const rawMaterials = useMemo(
    () => inventoryItems.filter(i => i.type === 'raw_material'),
    [inventoryItems]
  );

  const filteredItems = inventoryItems.filter(item => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (item.variants || []).some(
        v => v.name.toLowerCase().includes(q) || v.sku.toLowerCase().includes(q)
      );

    if (!matchesSearch) return false;
    if (filterType === 'low_stock') return STOCKED_ITEM_TYPES.includes(item.type) && item.onHand <= item.reorderPoint;
    if (filterType !== 'all') return item.type === filterType;
    return true;
  });

  // Only raw_material and stationery hold physical stock valuation
  const totalValuation = inventoryItems
    .filter(i => STOCKED_ITEM_TYPES.includes(i.type))
    .reduce((sum, i) => {
      if (i.type === 'stationery' && i.variants && i.variants.length > 0) {
        return sum + i.variants.reduce((vs, v) => vs + v.onHand * v.cost, 0);
      }
      return sum + i.onHand * i.cost;
    }, 0);

  const lowStockItems = inventoryItems.filter(
    i => STOCKED_ITEM_TYPES.includes(i.type) && i.onHand <= i.reorderPoint
  );

  const printedProductCount = inventoryItems.filter(i => i.type === 'printed_product').length;
  const invoiceableCount = inventoryItems.filter(i => INVOICEABLE_ITEM_TYPES.includes(i.type)).length;

  const handleApplyAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemToAdjust || adjustmentQty === 0) return;
    if (!canWriteInventory) {
      setAdjustError('Your role cannot post inventory adjustments (inventory:write).');
      return;
    }

    setAdjusting(true);
    setAdjustError(null);
    try {
      const backendId = Number(itemToAdjust.id);
      if (!Number.isInteger(backendId) || backendId <= 0) {
        throw new Error(
          'This item is not linked to a server record yet. Create it in the catalog so the adjustment can be posted.'
        );
      }
      const result = await commercialApi.adjustInventoryStock(backendId, {
        adjustmentQty,
        quantityUnit: itemToAdjust.type === 'raw_material' ? adjustmentQtyUnit : 'inventory',
        reason: adjustmentReason,
      });
      if (result.approvalRequired) {
        const requestId = result.approvalRequest?.id;
        triggerShortcutNotice(
          result.message ||
            `This write-off requires approval${
              requestId ? ` (request #${requestId})` : ''
            }. It will post once an approver signs off.`,
          'error'
        );
        setItemToAdjust(null);
        refreshActiveWorkspace();
        return;
      }
      const adjustment = result.adjustment;
      triggerShortcutNotice(
        `Adjusted ${adjustment.sku} by ${
          Number(adjustment.quantityDelta) > 0 ? '+' : ''
        }${adjustment.quantityDelta} · posted ${adjustment.entryNumber} (new on hand ${adjustment.onHandAfter})`
      );
      setItemToAdjust(null);
    } catch (err: any) {
      const message = err?.message || 'Failed to post the stock adjustment';
      setAdjustError(message);
      triggerShortcutNotice(message, 'error');
    } finally {
      setAdjusting(false);
    }
  };

  /**
   * Deactivate an item. The server refuses when stock remains or the item is
   * referenced by bills, invoices or job material requirements, so a bad
   * deactivation surfaces as a message rather than silently orphaning history.
   */
  const handleDeactivate = async (item: InventoryItem) => {
    if (!canDeactivateItem) {
      triggerShortcutNotice('Your role cannot deactivate inventory items (inventory:deactivate).', 'error');
      return;
    }
    const backendId = Number(item.id);
    if (!Number.isInteger(backendId) || backendId <= 0) {
      triggerShortcutNotice('This item is not linked to a server record yet.', 'error');
      return;
    }
    const confirmed = await appDialog.confirm({
      title: `Deactivate ${item.sku}`,
      message: `Deactivate ${item.sku} — ${item.name}?\n\nThe item will no longer appear in the active catalog. This cannot be undone from the UI.`,
      confirmLabel: 'Deactivate Item',
      destructive: true,
    });
    if (!confirmed) return;
    try {
      const result = await commercialApi.deactivateInventoryItem(backendId);
      triggerShortcutNotice(`Deactivated ${result.sku} — ${result.name}`);
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to deactivate the item.', 'error');
    }
  };

  const openBomEditor = (item: InventoryItem) => {
    setBomEditItem(item);
    setDraftBomLines(item.bomLines ? [...item.bomLines] : []);
    setDraftSalesPrice(item.salesPrice);
    // Pull the authoritative BOM so the editor doesn't open empty and overwrite.
    const bid = Number(item.id);
    if (Number.isInteger(bid) && bid > 0) {
      commercialApi
        .getInventoryBom(bid)
        .then(res =>
          setDraftBomLines(
            (res.components || []).map((c: any) => ({
              rawMaterialId: String(c.raw_material_item_id),
              quantityPerUnit: Number(c.quantity_per_unit ?? 0),
            }))
          )
        )
        .catch(() => {});
    }
  };

  const handleSaveBom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bomEditItem) return;
    if (!canWriteInventory) {
      triggerShortcutNotice('Your role cannot edit inventory (inventory:write).', 'error');
      return;
    }
    setSavingItem(true);
    try {
      const backendId = Number(bomEditItem.id);
      if (!Number.isInteger(backendId) || backendId <= 0) {
        throw new Error('This item is not linked to a server record yet.');
      }
      await commercialApi.updateInventoryItem(backendId, {
        salesPrice: draftSalesPrice,
      });
      // Persist the BOM structure too (previously discarded — only price was saved).
      if (draftBomLines.length > 0) {
        await commercialApi.setInventoryItemBom(
          backendId,
          draftBomLines.map(l => ({ rawMaterialItemId: Number(l.rawMaterialId), quantityPerUnit: l.quantityPerUnit }))
        );
      }
      triggerShortcutNotice(`Updated BOM & selling price for ${bomEditItem.sku} on the server`);
      setBomEditItem(null);
      refreshActiveWorkspace();
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to update the item', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const openRawEditor = (item: InventoryItem) => {
    const conv = Number(item.conversionFactor ?? 1) || 1;
    const purchaseCost =
      item.purchaseUnitCost ??
      (item.usageUnitCost != null ? item.usageUnitCost * conv : Number(item.cost ?? 0) * conv);
    setRawEditItem(item);
    setDraftRawCost(purchaseCost);
    setDraftPurchaseUnit(item.purchaseUnit || 'Ream');
    setDraftUsageUnit(item.usageUnit || 'Sheet');
    setDraftConversionFactor(conv);
  };

  const handleSaveRawEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawEditItem) return;
    if (!canWriteInventory) {
      triggerShortcutNotice('Your role cannot edit inventory (inventory:write).', 'error');
      return;
    }
    if (!(draftConversionFactor > 0)) {
      triggerShortcutNotice('Conversion factor must be greater than zero.', 'error');
      return;
    }
    setSavingItem(true);
    try {
      const backendId = Number(rawEditItem.id);
      if (!Number.isInteger(backendId) || backendId <= 0) {
        throw new Error('This item is not linked to a server record yet.');
      }
      await commercialApi.updateInventoryItem(backendId, {
        purchaseUnitCost: draftRawCost,
        costBasis: 'purchase',
        purchaseUnit: draftPurchaseUnit,
        usageUnit: draftUsageUnit,
        conversionFactor: draftConversionFactor,
      });
      triggerShortcutNotice(`Updated ${rawEditItem.sku} cost & units on the server`);
      setRawEditItem(null);
      refreshActiveWorkspace();
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to update the item', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const openVariantsEditor = (item: InventoryItem) => {
    setVariantEditItem(item);
    setDraftVariants(item.variants ? item.variants.map(v => ({ ...v })) : []);
  };

  const handleSaveVariants = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variantEditItem) return;
    if (!canWriteInventory) {
      triggerShortcutNotice('Your role cannot edit inventory (inventory:write).', 'error');
      return;
    }
    setSavingItem(true);
    try {
      const backendId = Number(variantEditItem.id);
      if (!Number.isInteger(backendId) || backendId <= 0) {
        throw new Error('This item is not linked to a server record yet.');
      }
      await commercialApi.setInventoryItemVariants(
        backendId,
        draftVariants.map(v => ({
          sku: v.sku,
          name: v.name,
          unitCost: Number(v.cost) || 0,
          salesPrice: Number(v.salesPrice) || 0,
          onHand: Number(v.onHand) || 0,
          reorderPoint: Number(v.reorderPoint) || 0,
        }))
      );
      triggerShortcutNotice(`Saved ${draftVariants.length} variant(s) for ${variantEditItem.sku}`);
      setVariantEditItem(null);
      refreshActiveWorkspace();
    } catch (err: any) {
      triggerShortcutNotice(err?.message || 'Failed to save the variants', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const buildInventoryActionContext = (item: InventoryItem, pendingId?: string | null): ActionEligibilityContext<InventoryItem> => ({
    authenticated,
    permissions,
    role: activeCompany?.role || null,
    companyId: activeCompany?.id ?? null,
    moduleKey: 'inventory',
    entityType: 'inventory_item',
    record: item,
    recordStatus: item.type,
    pendingActionIds: pendingId ? [pendingId] : [],
  });

  const buildInventoryActionDefinitions = (item: InventoryItem): AdvancedActionDefinition<InventoryItem>[] => {
    const defs: AdvancedActionDefinition<InventoryItem>[] = [];
    const isStocked = STOCKED_ITEM_TYPES.includes(item.type);
    const isInvoiceable = INVOICEABLE_ITEM_TYPES.includes(item.type);
    defs.push({
      id: 'inv.view-item',
      label: 'View Item & Stock Detail',
      icon: <Package className="w-3.5 h-3.5 text-blue-600" />,
      group: 'view',
      groupLabel: 'Item',
      requiredPermission: 'inventory:read',
      execute: async () => openDetail(item.id, item.sku, item.name, 'overview', setDetailItemId, setDetailItemLabel, setDetailTab),
    });
    if (isStocked && canAdjustStock) {
      defs.push({ id: 'inv.adjust-stock', label: 'Adjust Stock Qty', icon: <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />, group: 'process', groupLabel: 'Stock', requiredPermission: 'inventory:adjust', execute: async () => { setItemToAdjust(item); setAdjustmentQty(0); } });
    }
    if (isStocked && canTransferStock) {
      defs.push({ id: 'inv.transfer-stock', label: 'Transfer Stock', icon: <Truck className="w-3.5 h-3.5 text-violet-600" />, group: 'process', groupLabel: 'Stock', requiredPermission: 'inventory:transfer', execute: async () => { setTransferItemId(item.id); setTransferOpen(true); } });
    }
    if (isStocked && canRunStockCount) {
      defs.push({ id: 'inv.stock-count', label: 'Count Stock', icon: <ClipboardList className="w-3.5 h-3.5 text-amber-600" />, group: 'process', groupLabel: 'Stock', requiredPermission: 'inventory:count', execute: async () => { setCountItemId(item.id); setCountOpen(true); } });
    }
    if (isStocked && canRecordDamage) {
      defs.push({ id: 'inv.record-damage', label: 'Record Damage / Write-Off', icon: <PackageMinus className="w-3.5 h-3.5 text-rose-600" />, group: 'process', groupLabel: 'Stock', requiredPermission: 'inventory:damage', execute: async () => setDamageItem(item) });
      defs.push({
        id: 'inv.scrap-writeoff',
        label: 'Scrap Write-Off (Job/Reason)',
        icon: <PackageMinus className="w-3.5 h-3.5 text-orange-600" />,
        group: 'process',
        groupLabel: 'Stock',
        requiredPermission: 'inventory:damage',
        execute: async () => {
          const qty = await appDialog.prompt({
            title: `Scrap Write-Off — ${item.sku}`,
            message: `Enter the scrap quantity for ${item.sku} (${item.name}).`,
            label: 'Scrap quantity',
            defaultValue: '1',
            inputType: 'number',
            required: true,
          });
          if (qty === null) return;
          const reason = await appDialog.prompt({
            title: `Scrap Reason — ${item.sku}`,
            message: 'Provide the scrap reason or job reference.',
            label: 'Scrap reason / job reference',
            defaultValue: 'Production spoilage',
            required: true,
            destructive: true,
          });
          if (reason === null) return;
          if (!reason.trim()) throw new Error('Reason is required');
          await commercialApi.recordScrapWriteOff(Number(item.id), { quantity: Number(qty), reason: reason.trim(), reasonCode: 'scrap', jobReference: reason.trim() });
          triggerShortcutNotice(`Scrap write-off recorded for ${item.sku}`);
        },
      });
    }
    defs.push({ id: 'inv.view-ledger', label: 'View Stock Ledger', icon: <History className="w-3.5 h-3.5 text-slate-500" />, group: 'view', groupLabel: 'Detail', requiredPermission: 'inventory:read', execute: async () => openDetail(item.id, item.sku, item.name, 'ledger', setDetailItemId, setDetailItemLabel, setDetailTab) });
    defs.push({ id: 'inv.view-movements', label: 'View Movements', icon: <Boxes className="w-3.5 h-3.5 text-slate-500" />, group: 'view', groupLabel: 'Detail', requiredPermission: 'inventory:read', execute: async () => openDetail(item.id, item.sku, item.name, 'movements', setDetailItemId, setDetailItemLabel, setDetailTab) });
    defs.push({ id: 'inv.view-consumption', label: 'Material Consumption', icon: <BarChart3 className="w-3.5 h-3.5 text-slate-500" />, group: 'view', groupLabel: 'Detail', requiredPermission: 'inventory:read', execute: async () => openDetail(item.id, item.sku, item.name, 'consumption', setDetailItemId, setDetailItemLabel, setDetailTab) });
    defs.push({ id: 'inv.view-suppliers', label: 'Supplier History', icon: <ShoppingCart className="w-3.5 h-3.5 text-slate-500" />, group: 'view', groupLabel: 'Detail', requiredPermission: 'inventory:read', execute: async () => openDetail(item.id, item.sku, item.name, 'suppliers', setDetailItemId, setDetailItemLabel, setDetailTab) });
    defs.push({ id: 'inv.view-transactions', label: 'Journal Transactions', icon: <FileText className="w-3.5 h-3.5 text-slate-500" />, group: 'view', groupLabel: 'Detail', requiredPermission: 'inventory:read', execute: async () => openDetail(item.id, item.sku, item.name, 'transactions', setDetailItemId, setDetailItemLabel, setDetailTab) });
    if (canWriteInventory) {
      defs.push({ id: 'inv.edit-item', label: 'Edit Item Details / Rename', icon: <Pencil className="w-3.5 h-3.5 text-blue-600" />, group: 'admin', groupLabel: 'Master data', requiredPermission: 'inventory:write', execute: async () => setEditItem(item) });
    }
    if (item.type === 'raw_material') {
      defs.push({ id: 'inv.edit-raw-conversion', label: 'Edit Cost & Unit Conversion', icon: <Calculator className="w-3.5 h-3.5 text-indigo-600" />, group: 'admin', groupLabel: 'Master data', requiredPermission: 'inventory:write', execute: async () => openRawEditor(item) });
    }
    if (item.type === 'printed_product' || item.type === 'printing_service') {
      defs.push({ id: 'inv.edit-bom', label: 'Edit BOM & Selling Price', icon: <Layers className="w-3.5 h-3.5 text-indigo-600" />, group: 'admin', groupLabel: 'Master data', requiredPermission: 'inventory:write', execute: async () => openBomEditor(item) });
    }
    if (item.type === 'stationery' || item.type === 'printed_product') {
      defs.push({ id: 'inv.manage-variants', label: `Manage Variants (${item.variants?.length || 0})`, icon: <Tags className="w-3.5 h-3.5 text-purple-600" />, group: 'admin', groupLabel: 'Master data', requiredPermission: 'inventory:write', execute: async () => openVariantsEditor(item) });
    }
    if (isInvoiceable) {
      defs.push({ id: 'inv.create-invoice', label: 'Create Invoice', icon: <FileText className="w-3.5 h-3.5 text-emerald-600" />, group: 'process', groupLabel: 'Actions', requiredPermission: 'invoices:write', execute: async () => setIsNewInvoiceOpen(true) });
    }
    if (canDeactivateItem) {
      defs.push({ id: 'inv.deactivate-item', label: 'Deactivate Item', icon: <Trash2 className="w-3.5 h-3.5 text-rose-500" />, group: 'danger', groupLabel: 'Sensitive operations', destructive: true, risk: 'destructive', requiredPermission: 'inventory:deactivate', confirmation: { title: `Deactivate ${item.sku}`, message: 'Deactivate this item?', confirmLabel: 'Deactivate', destructive: true }, execute: async () => handleDeactivate(item) });
    }
    defs.push({ id: 'inv.copy-sku', label: 'Copy SKU', icon: <Copy className="w-3.5 h-3.5" />, group: 'admin', groupLabel: 'Other', requiredPermission: 'inventory:read', execute: async () => { await navigator.clipboard?.writeText(item.sku); triggerShortcutNotice(`Copied SKU ${item.sku}`); } });
    return defs;
  };

  const renderInventoryActions = (item: InventoryItem) => {
    const defs = buildInventoryActionDefinitions(item);
    const ctx = buildInventoryActionContext(item, null);
    const resolved = resolveActions(defs, ctx);
    if (resolved.length === 0) return null;
    return (
      <TransactionActionMenu<InventoryItem>
        label={`Actions for ${item.sku}`}
        actions={resolved}
        executionContext={ctx}
        idempotencyRecordKey={item.id}
        notify={(msg, tone) => triggerShortcutNotice(msg, tone)}
        onExecuteAction={async (action) => {
          const def = action.definition;
          if (typeof def.execute === 'function') {
            await def.execute(ctx, { notify: (m, t) => triggerShortcutNotice(m, t) });
          }
        }}
      />
    );
  };

  const isWorkspaceOpen = workspaceItemId !== null;

  return (
    <PageShell>
      {isWorkspaceOpen ? (
        <ItemDetailsWorkspace
          workspace={workspaceData}
          loading={workspaceLoading}
          error={workspaceError}
          onBack={() => {
            setWorkspaceItemId(null);
            setWorkspaceData(null);
            setWorkspaceError(null);
          }}
          onRefresh={refreshActiveWorkspace}
          onSelectItem={(nextId) => {
            setSelectedItemId(nextId);
            void openItemWorkspace(nextId);
          }}
          onEdit={activeWorkspaceInventoryItem ? () => setEditItem(activeWorkspaceInventoryItem) : undefined}
          onEditRawConversion={
            activeWorkspaceInventoryItem && activeWorkspaceInventoryItem.type === 'raw_material'
              ? () => openRawEditor(activeWorkspaceInventoryItem)
              : undefined
          }
          onAdjustStock={
            activeWorkspaceInventoryItem
              ? () => {
                  setItemToAdjust(activeWorkspaceInventoryItem);
                  setAdjustmentQty(0);
                }
              : undefined
          }
          onTransferStock={
            activeWorkspaceInventoryItem
              ? () => {
                  setTransferItemId(activeWorkspaceInventoryItem.id);
                  setTransferOpen(true);
                }
              : undefined
          }
          onRecordDamage={
            activeWorkspaceInventoryItem ? () => setDamageItem(activeWorkspaceInventoryItem) : undefined
          }
          onManageBom={
            activeWorkspaceInventoryItem ? () => openBomEditor(activeWorkspaceInventoryItem) : undefined
          }
          onManageVariants={
            activeWorkspaceInventoryItem ? () => openVariantsEditor(activeWorkspaceInventoryItem) : undefined
          }
          onCreatePO={() => setCurrentView('bills')}
          onCreateQuote={() => setCurrentView('quotes')}
          onOpenProduction={() => setCurrentView('production-schedule')}
        />
      ) : (
        <>
      <PageHeader
        title="Printing Inventory, BOMs, Unit Conversions & Variants"
        subtitle="Raw materials convert purchase units to usage units and drive costs for printed products & printing services; selling prices are entered manually to track real profit."
        icon={<Package className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={
                exportingExcel ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )
              }
              onClick={handleExportExcel}
              disabled={exportingExcel}
            >
              Export Excel
            </Button>
            {canWriteInventory && (
              <Button
                variant="secondary"
                size="sm"
                icon={<Upload className="h-4 w-4" />}
                onClick={() => setImportExcelOpen(true)}
              >
                Import Excel
              </Button>
            )}
            {canTransferStock && (
              <Button
                variant="secondary"
                size="sm"
                icon={<Truck className="h-4 w-4" />}
                onClick={() => setReceiveTransferOpen(true)}
              >
                Receive Transfers
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setIsNewItemOpen(true)}
            >
              New Catalog Item
            </Button>
          </>
        }
      />

      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-2xs font-semibold text-slate-500 uppercase tracking-wider">
              Stock Asset Valuation
            </div>
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
              {formatCurrency(totalValuation, currency)}
            </div>
            <div className="text-2xs text-slate-500 mt-1 font-medium">
              Raw Materials & Stationary on hand
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-2xs font-semibold text-slate-500 uppercase tracking-wider">
              Printed Products (BOM)
            </div>
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
              {printedProductCount}
            </div>
            <div className="text-2xs text-slate-500 mt-1 font-medium">
              Zero shelf stock · Raw-cost driven
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-2xs font-semibold text-slate-500 uppercase tracking-wider">
              Invoiceable Items
            </div>
            <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {invoiceableCount} / {inventoryItems.length}
            </div>
            <div className="text-2xs text-slate-500 mt-1 font-medium">
              Printed, Stationery & Print Services
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => setFilterType(prev => prev === 'low_stock' ? 'all' : 'low_stock')}
          className={`p-4 rounded-xl bg-white dark:bg-slate-900 border transition-all cursor-pointer flex items-center justify-between ${
            filterType === 'low_stock' ? 'border-rose-500 ring-2 ring-rose-500/20 shadow-md' : 'border-slate-200 dark:border-slate-800 hover:border-rose-400'
          }`}
        >
          <div>
            <div className="text-2xs font-semibold text-slate-500 uppercase tracking-wider">
              Low Stock Warnings
            </div>
            <div className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
              {lowStockItems.length} SKUs
            </div>
            <div className="text-2xs text-slate-500 mt-1 font-medium">
              Below reorder threshold · Click to filter
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter Tabs and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium">
          {[
            { id: 'all', label: `All (${inventoryItems.length})` },
            { id: 'low_stock', label: `⚠️ Low Stock (${lowStockItems.length})` },
            { id: 'raw_material', label: `Raw Materials (${inventoryItems.filter(i => i.type === 'raw_material').length})` },
            { id: 'printed_product', label: `Printed Products (${inventoryItems.filter(i => i.type === 'printed_product').length})` },
            { id: 'stationery', label: `Stationary Items (${inventoryItems.filter(i => i.type === 'stationery').length})` },
            { id: 'printing_service', label: `Printing Services (${inventoryItems.filter(i => i.type === 'printing_service').length})` },
          ].map(tab => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setFilterType(tab.id)}
              className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                filterType === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search SKU, variant, item, or BOM..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-xs text-slate-900 dark:text-slate-100 outline-none"
          />
        </div>
      </div>

      {/* Items Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <InventoryTable<InventoryItem>
          rows={filteredItems}
          colSpan={9}
          emptyMessage="No inventory items match the current filter."
          selectedId={selectedItemId}
          highlightedId={highlightedItemId}
          notify={(m, t) => triggerShortcutNotice(m, t)}
          exportName="inventory-selection.csv"
          exportHeader={['SKU', 'Item', 'Category', 'Selling', 'On Hand', 'Reorder']}
          exportRows={(rows) =>
            rows.map((i) => [i.sku, i.name, ITEM_TYPE_LABELS[i.type], i.salesPrice, i.onHand, i.reorderPoint])
          }
          onRowClick={(item) => {
            setHighlightedItemId(null);
            setSelectedItemId(Number(item.id));
            void openItemWorkspace(Number(item.id));
          }}
          onRowContextMenu={(item, pt) => {
            setSelectedItemId(Number(item.id));
            setContextMenu({ x: pt.x, y: pt.y, item });
          }}
          renderHeader={() => (
            <>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">ITEM / CONVERSION / VARIANTS</th>
              <th className="px-4 py-3">CATEGORY</th>
              <th className="px-4 py-3 text-right">COST PRICE</th>
              <th className="px-4 py-3 text-right">SELLING PRICE</th>
              <th className="px-4 py-3 text-right">UNIT PROFIT</th>
              <th className="px-4 py-3 text-right">ON HAND</th>
              <th className="px-4 py-3 text-center">STOCK / BILLING</th>
              <th className="px-4 py-3 text-right">ACTIONS</th>
            </>
          )}
          renderCells={(item) => {
            const isStocked = STOCKED_ITEM_TYPES.includes(item.type);
            const isInvoiceable = INVOICEABLE_ITEM_TYPES.includes(item.type);
            const variantOnHandTotal = item.variants?.reduce((sum, v) => sum + (Number(v.onHand) || 0), 0) ?? 0;
            const effectiveOnHand =
              item.type === 'stationery' && item.variants?.length ? variantOnHandTotal : (Number(item.onHand) || 0);
            const isLow = isStocked && effectiveOnHand <= item.reorderPoint;
            const liveUnitCost = getItemUnitCost(item);
            const variantPrices = (item.variants || [])
              .map(v => Number(v.salesPrice))
              .filter(n => Number.isFinite(n));
            const uniqueVariantPrices = Array.from(new Set(variantPrices.map(n => n.toFixed(4))));
            const hasVariantPriceRange = (item.variants?.length || 0) > 0 && uniqueVariantPrices.length > 1;
            const minVariantPrice = variantPrices.length > 0 ? Math.min(...variantPrices) : (Number(item.salesPrice) || 0);
            const unitProfit = isInvoiceable ? item.salesPrice - liveUnitCost : 0;
            const unitMarginPct = isInvoiceable && item.salesPrice > 0 ? (unitProfit / item.salesPrice) * 100 : 0;
            const conv = item.conversionFactor && item.conversionFactor > 0 ? item.conversionFactor : 1;
            const usageCost = item.type === 'raw_material' ? getRawUsageUnitCost(item.id) : 0;
            const purchaseCost =
              item.type === 'raw_material'
                ? item.purchaseUnitCost ?? usageCost * conv
                : liveUnitCost;
            const onHandPurchaseEquiv =
              item.type === 'raw_material'
                ? item.onHandPurchaseEquivalent ?? Number(item.onHand || 0) / conv
                : Number(item.onHand || 0);
            return (
              <>
                <td className="px-4 py-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                  <RecordNumberLink
                    number={item.sku}
                    title={`Open workspace for ${item.sku}`}
                    onClick={() => {
                      setSelectedItemId(Number(item.id));
                      void openItemWorkspace(Number(item.id));
                    }}
                  />
                </td>
                <td className="px-4 py-3 font-sans">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-900 dark:text-white">{item.name}</span>
                    {item.variants && item.variants.length > 0 && (
                      <span
                        className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300"
                        title={`${item.variants.length} variant${item.variants.length === 1 ? '' : 's'}`}
                      >
                        {item.variants.length} variants
                      </span>
                    )}
                  </div>
                  {item.type !== 'raw_material' && item.description ? (
                    <div className="text-2xs text-slate-500">{item.description}</div>
                  ) : null}
                  {item.type === 'raw_material' && (
                    <div className="mt-1 text-2xs font-mono text-blue-700 dark:text-blue-400 font-semibold">
                      1 {item.purchaseUnit || 'Unit'} = {conv.toLocaleString()} {item.usageUnit || 'Unit'}s
                    </div>
                  )}
                  {(item.type === 'printed_product' || item.type === 'printing_service') && item.bomLines && item.bomLines.length > 0 && (
                    <div className="mt-1 text-2xs text-indigo-600 dark:text-indigo-400 font-medium">
                      BOM:{' '}
                      {item.bomLines.map(b => { const rm = inventoryItems.find(r => r.id === b.rawMaterialId); return `${b.quantityPerUnit} ${rm?.usageUnit || 'Unit'} ${rm?.sku || b.rawMaterialId}`; }).join(' + ')}
                    </div>
                  )}
                  {!item.variants?.length && item.type !== 'raw_material' && (item.type === 'stationery' || item.type === 'printed_product' || item.type === 'printing_service') && (
                    <div className="mt-1 text-2xs text-slate-400">Standard</div>
                  )}
                </td>
                <td className="px-4 py-3 font-sans text-slate-700 dark:text-slate-300 text-2xs font-medium whitespace-nowrap">{ITEM_TYPE_LABELS[item.type]}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">
                  {item.type === 'raw_material' ? (
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(usageCost, currency)} / {item.usageUnit || 'Unit'}
                      </div>
                      <div className="text-2xs text-slate-400">
                        {formatCurrency(purchaseCost, currency)} / {item.purchaseUnit || 'Unit'}
                      </div>
                    </div>
                  ) : (
                    <div>{formatCurrency(liveUnitCost, currency)}</div>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                  {isInvoiceable ? (
                    hasVariantPriceRange ? (
                      <span className="inline-flex items-center justify-end gap-1">
                        <span>From {formatCurrency(minVariantPrice, currency)}</span>
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      </span>
                    ) : (
                      formatCurrency(item.salesPrice, currency)
                    )
                  ) : '—'}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {isInvoiceable ? (
                    <div>
                      <div className={`font-bold ${unitProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{formatCurrency(unitProfit, currency)}</div>
                      <div className="text-2xs text-slate-500">{unitMarginPct.toFixed(2)}%</div>
                    </div>
                  ) : (<span className="text-slate-400">—</span>)}
                </td>
                <td className="px-4 py-3 text-right font-bold text-slate-900 dark:text-white tabular-nums">
                  {item.type === 'raw_material' ? (
                    <div>
                      <div>{Number(item.onHand || 0).toLocaleString()} {item.usageUnit || 'Units'}</div>
                      <div className="text-2xs font-normal text-slate-500">
                        {Number(onHandPurchaseEquiv.toFixed(4)).toLocaleString()} {item.purchaseUnit || 'Units'}
                      </div>
                    </div>
                  ) : item.type === 'stationery' ? Number(effectiveOnHand || 0).toLocaleString() : 'No Stock'}
                </td>
                <td className="px-4 py-3 text-center font-sans text-2xs">
                  {item.type === 'raw_material' ? (
                    <div className="space-y-0.5">
                      <div className={isLow ? 'font-bold text-rose-600 dark:text-rose-400' : 'font-semibold text-emerald-700 dark:text-emerald-400'}>{isLow ? `Reorder (${item.reorderPoint} min)` : 'Stock OK'}</div>
                      <div className="text-2xs text-slate-400">Internal Only</div>
                    </div>
                  ) : item.type === 'stationery' ? (
                    <div className="space-y-0.5">
                      <div className={isLow ? 'font-bold text-rose-600 dark:text-rose-400' : 'font-semibold text-emerald-700 dark:text-emerald-400'}>{isLow ? `Reorder (${item.reorderPoint} min)` : 'In Stock'}</div>
                      <div className="text-2xs text-slate-400">{item.variants?.length ? `${item.variants.length} variants` : 'Invoiceable'}</div>
                    </div>
                  ) : item.type === 'printed_product' ? (
                    <div className="space-y-0.5">
                      <div className="font-semibold text-indigo-600 dark:text-indigo-400">BOM ({(item.bomComponentCount ?? item.bomLines?.length) || 0} inputs)</div>
                      <div className="text-2xs text-slate-400">{item.variants?.length ? `${item.variants.length} variants` : 'Invoiceable'}</div>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      <div className="font-medium text-blue-700 dark:text-blue-400">{(item.bomComponentCount ?? item.bomLines?.length) ? `BOM (${item.bomComponentCount ?? item.bomLines?.length} raw)` : 'Service'}</div>
                      <div className="text-2xs text-slate-400">Invoiceable</div>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-sans">{renderInventoryActions(item)}</td>
              </>
            );
          }}
        />
      </div>
        </>
      )}

      {/* Adjust Inventory Stock Modal (Raw Materials & Stationary Items only) */}
      {itemToAdjust && (
        <ModalShell open onClose={() => setItemToAdjust(null)} titleId="stock-adjust-title" size="md">
          <ModalHeader
            titleId="stock-adjust-title"
            title="Adjust Stock Quantity"
            subtitle="Post a counted correction to the stock ledger"
            icon={<Boxes className="h-5 w-5" />}
            tone="brand"
            onClose={() => setItemToAdjust(null)}
          />

            <form onSubmit={handleApplyAdjustment} className="min-h-0 flex-1 overflow-y-auto space-y-4 p-5 text-body">
              <div className="modal-paper space-y-1 p-3">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {itemToAdjust.name}
                </div>
                <div className="font-mono text-2xs text-slate-600 dark:text-slate-500">
                  SKU {itemToAdjust.sku} · {ITEM_TYPE_LABELS[itemToAdjust.type]}
                </div>
                <div className="pt-1 text-2xs font-semibold text-slate-600 dark:text-slate-500">
                  Current on hand{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {itemToAdjust.onHand.toLocaleString()} {itemToAdjust.usageUnit || 'units'}
                    {itemToAdjust.type === 'raw_material' && (itemToAdjust.conversionFactor || 1) > 1
                      ? ` (${Number((itemToAdjust.onHand / (itemToAdjust.conversionFactor || 1)).toFixed(4)).toLocaleString()} ${itemToAdjust.purchaseUnit || 'units'})`
                      : ''}
                  </span>
                </div>
              </div>

              {itemToAdjust.type === 'raw_material' && (
                <div className="space-y-1">
                  <label htmlFor="stock-adjust-unit" className="app-label">Adjustment unit</label>
                  <select
                    id="stock-adjust-unit"
                    value={adjustmentQtyUnit}
                    onChange={e => setAdjustmentQtyUnit(e.target.value as 'inventory' | 'purchase')}
                    className="app-input"
                  >
                    <option value="inventory">Inventory / usage unit ({itemToAdjust.usageUnit || 'Sheet'})</option>
                    <option value="purchase">Purchase unit ({itemToAdjust.purchaseUnit || 'Ream'} = {itemToAdjust.conversionFactor || 1} {itemToAdjust.usageUnit || 'Sheet'}s)</option>
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="stock-adjust-qty" className="app-label">
                  Adjustment quantity ({itemToAdjust.type === 'raw_material'
                    ? (adjustmentQtyUnit === 'purchase' ? (itemToAdjust.purchaseUnit || 'purchase units') : (itemToAdjust.usageUnit || 'usage units'))
                    : (itemToAdjust.usageUnit || 'units')}) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="stock-adjust-qty"
                  type="number"
                  step="0.01"
                  value={adjustmentQty}
                  onChange={e => setAdjustmentQty(parseFloat(e.target.value) || 0)}
                  placeholder="Use a negative value to subtract"
                  className="app-input text-right font-mono font-semibold tabular-nums"
                  required
                />
                {(() => {
                  const conv = itemToAdjust.type === 'raw_material' ? (itemToAdjust.conversionFactor || 1) : 1;
                  const deltaUsage = itemToAdjust.type === 'raw_material' && adjustmentQtyUnit === 'purchase'
                    ? adjustmentQty * conv
                    : adjustmentQty;
                  const nextUsage = Math.max(0, Math.round((itemToAdjust.onHand + deltaUsage) * 10000) / 10000);
                  return (
                    <div className="text-2xs text-slate-600 dark:text-slate-500">
                      New quantity will be{' '}
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {nextUsage.toLocaleString()} {itemToAdjust.usageUnit || 'units'}
                      </span>
                      {itemToAdjust.type === 'raw_material' && conv > 1 && (
                        <span className="ml-1 font-mono">
                          ({Number((nextUsage / conv).toFixed(4)).toLocaleString()} {itemToAdjust.purchaseUnit || 'units'})
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="space-y-1">
                <label htmlFor="stock-adjust-reason" className="app-label">Adjustment reason</label>
                <select
                  id="stock-adjust-reason"
                  value={adjustmentReason}
                  onChange={e => setAdjustmentReason(e.target.value)}
                  className="app-input"
                >
                  <option value="Physical count audit adjustment">Physical count audit adjustment</option>
                  <option value="Supplier purchase delivery">Supplier purchase delivery</option>
                  <option value="Damaged / spoiled paper or toner write-off">Damaged or spoiled paper / toner write-off</option>
                  <option value="Press room internal production usage">Press room internal production usage</option>
                </select>
              </div>

              {adjustError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-caption text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{adjustError}</span>
                </div>
              )}

              <div className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <span className="modal-status">Stock ledger and GL post together</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setItemToAdjust(null)}
                    className="btn btn-secondary modal-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={adjusting || !canWriteInventory}
                    className="btn modal-btn-primary"
                    title={
                      canWriteInventory
                        ? 'Post the adjustment to the server stock ledger and general ledger'
                        : 'Requires inventory:write permission'
                    }
                  >
                    {adjusting ? (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    ) : null}
                    Apply Adjustment
                  </button>
                </div>
              </div>
            </form>
        </ModalShell>
      )}

      {/* Raw Material Cost & Unit Conversion Editor Modal */}
      {rawEditItem && (
        <ModalShell open onClose={() => setRawEditItem(null)} titleId="raw-edit-title" size="md">
          <ModalHeader
            titleId="raw-edit-title"
            title="Raw Material Units"
            subtitle={`Update unit conversion and cost for ${rawEditItem.sku}`}
            icon={<Calculator className="h-5 w-5" />}
            tone="brand"
            onClose={() => setRawEditItem(null)}
          />
            <form onSubmit={handleSaveRawEdit} className="min-h-0 flex-1 overflow-y-auto space-y-4 p-5 text-body">
              <div className="font-semibold text-slate-900 dark:text-white">
                {rawEditItem.name}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="app-label">Purchase unit</label>
                  <input
                    type="text"
                    value={draftPurchaseUnit}
                    onChange={e => setDraftPurchaseUnit(e.target.value)}
                    className="app-input"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="app-label">Usage unit</label>
                  <input
                    type="text"
                    value={draftUsageUnit}
                    onChange={e => setDraftUsageUnit(e.target.value)}
                    className="app-input"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="app-label">
                    Purchase cost ({currencySymbol} / {draftPurchaseUnit})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={draftRawCost}
                    onChange={e => setDraftRawCost(parseFloat(e.target.value) || 0)}
                    className="app-input text-right font-mono font-semibold tabular-nums"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="app-label">
                    {draftUsageUnit}s per {draftPurchaseUnit}
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={draftConversionFactor}
                    onChange={e => setDraftConversionFactor(parseFloat(e.target.value) || 0)}
                    className="app-input text-right font-mono font-semibold tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="modal-paper space-y-1 p-3 font-mono text-2xs">
                <div>
                  1 {draftPurchaseUnit} = {draftConversionFactor.toLocaleString()} {draftUsageUnit}s
                </div>
                <div className="font-semibold">
                  Usage cost {currencySymbol}
                  {(draftRawCost / Math.max(1, draftConversionFactor)).toFixed(4)} per {draftUsageUnit}
                </div>
                <div className="mt-1 font-sans text-2xs text-slate-600 dark:text-slate-500">
                  Saving recalculates every printed product and printing service that uses this material.
                </div>
              </div>

              <div className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <span className="modal-status">Costs stay tied to this material</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRawEditItem(null)}
                    className="btn btn-secondary modal-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn modal-btn-primary"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save &amp; Sync Costs</span>
                  </button>
                </div>
              </div>
            </form>
        </ModalShell>
      )}

      {/* Bill of Materials & Selling Price Editor Modal (Printed Products & Printing Services) */}
      {bomEditItem && (
        <ModalShell open onClose={() => setBomEditItem(null)} titleId="bom-edit-title" size="xl">
          <ModalHeader
            titleId="bom-edit-title"
            title="BOM & Selling Price"
            subtitle={`Set the material build-up and price for ${bomEditItem.sku}`}
            icon={<Layers className="h-5 w-5" />}
            tone="brand"
            onClose={() => setBomEditItem(null)}
          />
            <form onSubmit={handleSaveBom} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-body">
              <div className="modal-paper p-3">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {bomEditItem.name}
                </div>
                <div className="mt-0.5 text-2xs text-slate-600 dark:text-slate-500">
                  Cost is calculated automatically from raw material usage units. Enter the manual selling price below.
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    Raw Material Inputs (in Usage Units)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      rawMaterials[0] &&
                      setDraftBomLines(prev => [
                        ...prev,
                        { rawMaterialId: rawMaterials[0].id, quantityPerUnit: 1 },
                      ])
                    }
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Material</span>
                  </button>
                </div>

                {draftBomLines.map((row, idx) => {
                  const rm = rawMaterials.find(r => r.id === row.rawMaterialId);
                  const usageCost = rm ? getRawUsageUnitCost(rm.id) : 0;
                  return (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-6">
                        <select
                          value={row.rawMaterialId}
                          onChange={e =>
                            setDraftBomLines(prev =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, rawMaterialId: e.target.value } : r
                              )
                            )
                          }
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100 outline-none"
                        >
                          {rawMaterials.map(mat => (
                            <option key={mat.id} value={mat.id}>
                              {mat.sku} · {mat.name} ({currencySymbol}{getRawUsageUnitCost(mat.id).toFixed(4)}/{mat.usageUnit || 'Unit'})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3 flex items-center gap-1">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={row.quantityPerUnit}
                          onChange={e =>
                            setDraftBomLines(prev =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, quantityPerUnit: parseFloat(e.target.value) || 0 }
                                  : r
                              )
                            )
                          }
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5 text-xs text-right font-mono text-slate-900 dark:text-slate-100 outline-none"
                        />
                        <span className="text-2xs text-slate-500">{rm?.usageUnit || 'Unit'}s</span>
                      </div>
                      <div className="col-span-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <div>{formatCurrency(usageCost * row.quantityPerUnit, currency)}</div>
                        <div className="text-[10px] text-slate-400">
                          @ {formatCurrency(usageCost, currency)}/{rm?.usageUnit || 'Unit'}
                        </div>
                      </div>
                      <div className="col-span-1 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBomLines(prev => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {(() => {
                const bomCost = computeBomUnitCost(draftBomLines);
                const unitProfit = draftSalesPrice - bomCost;
                const marginPct = draftSalesPrice > 0 ? (unitProfit / draftSalesPrice) * 100 : 0;
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="text-2xs font-bold uppercase text-slate-500">Driven BOM Cost</div>
                      <div className="text-base font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                        {formatCurrency(bomCost, currency)}
                      </div>
                    </div>
                    <div>
                      <label className="text-2xs font-bold uppercase text-slate-500 block">
                        Manual Selling Price ({currencySymbol})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={draftSalesPrice}
                        onChange={e => setDraftSalesPrice(parseFloat(e.target.value) || 0)}
                        className="w-full mt-0.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-sm font-mono font-bold text-right outline-none"
                      />
                    </div>
                    <div className="text-right">
                      <div className="text-2xs font-bold uppercase text-slate-500">Real Unit Profit &amp; Margin</div>
                      <div
                        className={`text-base font-mono font-bold mt-0.5 tabular-nums ${
                          unitProfit >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatCurrency(unitProfit, currency)}
                      </div>
                      <div className="text-2xs font-mono text-slate-500">{marginPct.toFixed(2)}% GM</div>
                    </div>
                  </div>
                );
              })()}

              <div className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <span className="modal-status">BOM drives the unit cost</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setBomEditItem(null)}
                    className="btn btn-secondary modal-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bomEditItem.type === 'printed_product' && draftBomLines.length === 0}
                    className="btn modal-btn-primary"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save BOM &amp; Price</span>
                  </button>
                </div>
              </div>
            </form>
        </ModalShell>
      )}

      {/* Manage Variants Modal (for Stationery & Printed Products) */}
      {variantEditItem && (
        <ModalShell open onClose={() => setVariantEditItem(null)} titleId="variant-edit-title" size="2xl">
          <ModalHeader
            titleId="variant-edit-title"
            title="Manage Variants"
            subtitle={`${variantEditItem.name} · ${variantEditItem.sku}`}
            icon={<Tags className="h-5 w-5" />}
            tone="brand"
            onClose={() => setVariantEditItem(null)}
          />
            <form onSubmit={handleSaveVariants} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-body">
              <div className="flex items-center justify-between">
                <div className="text-2xs text-slate-500">
                  {variantEditItem.type === 'stationery'
                    ? 'Stationery variants track separate SKUs, purchase costs, manual selling prices, and shelf stock.'
                    : 'Printed Product variants carry zero stock and derive cost from BOM raw materials while selling prices are manually entered.'}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraftVariants(prev => [
                      ...prev,
                      {
                        id: `var-${Date.now()}-${prev.length + 1}`,
                        name: `New Variant ${prev.length + 1}`,
                        sku: `${variantEditItem.sku}-V${prev.length + 1}`,
                        cost: variantEditItem.cost,
                        salesPrice: variantEditItem.salesPrice,
                        onHand: variantEditItem.type === 'stationery' ? 10 : 0,
                        reorderPoint: variantEditItem.type === 'stationery' ? 5 : 0,
                        bomLines:
                          variantEditItem.type === 'printed_product'
                            ? variantEditItem.bomLines
                              ? [...variantEditItem.bomLines]
                              : []
                            : undefined,
                      },
                    ])
                  }
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-semibold whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Variant</span>
                </button>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-2xs font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-3 py-2">VARIANT NAME</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2 text-right">UNIT COST</th>
                      <th className="px-3 py-2 text-right">SELLING PRICE</th>
                      <th className="px-3 py-2 text-right">PROFIT</th>
                      <th className="px-3 py-2 text-right">ON HAND</th>
                      <th className="px-3 py-2 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {draftVariants.map((v, idx) => {
                      const vCost =
                        variantEditItem.type === 'printed_product' && v.bomLines?.length
                          ? computeBomUnitCost(v.bomLines)
                          : v.cost;
                      const vProfit = v.salesPrice - vCost;
                      return (
                        <tr key={v.id}>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={v.name}
                              onChange={e =>
                                setDraftVariants(prev =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, name: e.target.value } : row
                                  )
                                )
                              }
                              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs outline-none"
                              required
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={v.sku}
                              onChange={e =>
                                setDraftVariants(prev =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, sku: e.target.value } : row
                                  )
                                )
                              }
                              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs font-mono outline-none"
                              required
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              value={vCost}
                              readOnly={variantEditItem.type === 'printed_product'}
                              onChange={e =>
                                setDraftVariants(prev =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, cost: parseFloat(e.target.value) || 0 }
                                      : row
                                  )
                                )
                              }
                              className="w-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs font-mono text-right outline-none"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              value={v.salesPrice}
                              onChange={e =>
                                setDraftVariants(prev =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, salesPrice: parseFloat(e.target.value) || 0 }
                                      : row
                                  )
                                )
                              }
                              className="w-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs font-mono font-bold text-right outline-none"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(vProfit, currency)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {variantEditItem.type === 'stationery' ? (
                              <input
                                type="number"
                                min="0"
                                value={v.onHand}
                                onChange={e =>
                                  setDraftVariants(prev =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? { ...row, onHand: parseFloat(e.target.value) || 0 }
                                        : row
                                    )
                                  )
                                }
                                className="w-16 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs font-mono text-right outline-none"
                              />
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => setDraftVariants(prev => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                              title="Remove Variant"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="modal-foot flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <span className="modal-status">{draftVariants.length} variant{draftVariants.length === 1 ? '' : 's'}</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setVariantEditItem(null)}
                    className="btn btn-secondary modal-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn modal-btn-primary"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Variants</span>
                  </button>
                </div>
              </div>
            </form>
        </ModalShell>
      )}

      {/* Advanced inventory operations */}
      <InventoryItemDrawer
        itemId={detailItemId}
        sku={detailItemLabel.sku}
        name={detailItemLabel.name}
        initialTab={detailTab}
        onClose={() => setDetailItemId(null)}
      />

      <NewItemModal
        key={editItem ? `edit-${editItem.id}` : 'edit-closed'}
        editItem={editItem}
        onClose={() => setEditItem(null)}
        onSuccess={msg => {
          triggerShortcutNotice(msg);
          setEditItem(null);
          refreshActiveWorkspace();
        }}
      />

      <StockDamageModal
        open={damageItem != null}
        item={
          damageItem
            ? {
                id: damageItem.id,
                sku: damageItem.sku,
                name: damageItem.name,
                onHand: damageItem.onHand,
                avgCost: damageItem.cost,
              }
            : null
        }
        onClose={() => setDamageItem(null)}
        onSuccess={msg => {
          triggerShortcutNotice(msg);
          setDamageItem(null);
          refreshActiveWorkspace();
        }}
      />

      <StockTransferModal
        open={transferOpen}
        items={inventoryItems
          .filter(i => STOCKED_ITEM_TYPES.includes(i.type))
          .map(i => ({
            id: i.id,
            sku: i.sku,
            name: i.name,
            onHand: i.onHand,
            usageUnit: i.usageUnit,
            avgCost: i.cost,
          }))}
        initialItemId={transferItemId}
        onClose={() => {
          setTransferOpen(false);
          setTransferItemId(null);
        }}
        onSuccess={msg => {
          triggerShortcutNotice(msg);
          setTransferOpen(false);
          setTransferItemId(null);
          refreshActiveWorkspace();
        }}
      />

      <StockCountModal
        open={countOpen}
        items={inventoryItems
          .filter(i => STOCKED_ITEM_TYPES.includes(i.type))
          .map(i => ({
            id: i.id,
            sku: i.sku,
            name: i.name,
            onHand: i.onHand,
            usageUnit: i.usageUnit,
            avgCost: i.cost,
          }))}
        initialItemId={countItemId}
        onClose={() => {
          setCountOpen(false);
          setCountItemId(null);
        }}
        onSuccess={msg => {
          triggerShortcutNotice(msg);
          setCountOpen(false);
          setCountItemId(null);
        }}
      />

      <TransferReceiveModal
        open={receiveTransferOpen}
        onClose={() => setReceiveTransferOpen(false)}
        onSuccess={msg => {
          triggerShortcutNotice(msg);
          setReceiveTransferOpen(false);
        }}
      />

      <ExcelImportModal
        open={importExcelOpen}
        onClose={() => setImportExcelOpen(false)}
        entity="inventory"
        onImported={() => {
          triggerShortcutNotice('Inventory items updated from Excel import.', 'success');
        }}
      />

      {contextMenu && (() => {
        const defs = buildInventoryActionDefinitions(contextMenu.item);
        const ctx = buildInventoryActionContext(contextMenu.item, null);
        const resolved = resolveActions(defs, ctx);
        return resolved.length > 0 ? (
          <TransactionContextMenu<InventoryItem>
            label={`Actions for ${contextMenu.item.sku}`}
            actions={resolved}
            executionContext={ctx}
            idempotencyRecordKey={contextMenu.item.id}
            notify={(msg, tone) => triggerShortcutNotice(msg, tone)}
            point={{ x: contextMenu.x, y: contextMenu.y }}
            onClose={() => setContextMenu(null)}
            onExecuteAction={async (action) => {
              const def = action.definition;
              if (typeof def.execute === 'function') {
                await def.execute(ctx, { notify: (m, t) => triggerShortcutNotice(m, t) });
              }
            }}
          />
        ) : null;
      })()}
    </PageShell>
  );
};
