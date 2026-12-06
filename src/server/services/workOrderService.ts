import { Transaction } from '@electric-sql/pglite';
import { writeAuditLog } from '../audit.ts';
import { AccountingError, type ActorContext } from './accountingEngine.ts';
import { generateNextDocNumber } from './commercialHelpers.ts';

export async function createWorkOrderForSalesOrderLine(
  tx: Transaction,
  companyId: number,
  actor: ActorContext,
  input: {
    salesOrderId: number;
    salesOrderLineId: number;
    customerId: number;
    itemId?: number | null;
    quantityOrdered: number;
    dueDate?: string | null;
    bomSnapshotJson?: any;
    specJson?: any;
    notes?: string | null;
  }
) {
  const existing = await tx.query<any>(
    `SELECT * FROM work_orders WHERE company_id = $1 AND sales_order_line_id = $2 LIMIT 1`,
    [companyId, input.salesOrderLineId]
  );
  if (existing.rows.length > 0) return { workOrder: existing.rows[0], idempotentReplay: true };

  const woNumber = await generateNextDocNumber(tx, companyId, 'work_orders', 'work_order_number', 'WO');
  const ins = await tx.query<any>(
    `INSERT INTO work_orders (
       company_id, work_order_number, sales_order_id, sales_order_line_id, customer_id, item_id,
       bom_snapshot_json, spec_json, quantity_ordered, due_date, status, notes, created_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7::JSONB,$8::JSONB,$9::NUMERIC(19,6),$10::DATE,'pending',$11,$12)
     RETURNING *`,
    [
      companyId, woNumber, input.salesOrderId, input.salesOrderLineId, input.customerId, input.itemId ?? null,
      input.bomSnapshotJson == null ? null : JSON.stringify(input.bomSnapshotJson),
      input.specJson == null ? null : JSON.stringify(input.specJson),
      Number(input.quantityOrdered).toFixed(6), input.dueDate || null, input.notes || null, actor.userId
    ]
  );
  const wo = ins.rows[0];

  await tx.query(
    `UPDATE sales_order_lines SET qty_in_production = $3::NUMERIC(19,6), status = 'in_production', updated_at = NOW()
      WHERE company_id = $1 AND id = $2`,
    [companyId, input.salesOrderLineId, Number(input.quantityOrdered).toFixed(6)]
  );

  await writeAuditLog(tx, {
    companyId,
    actorUserId: actor.userId,
    actorUsername: actor.username,
    action: 'WORK_ORDER_CREATED',
    tableName: 'work_orders',
    recordId: Number(wo.id),
    newValues: { workOrderNumber: woNumber, salesOrderId: input.salesOrderId, salesOrderLineId: input.salesOrderLineId, quantityOrdered: input.quantityOrdered },
  });

  return { workOrder: wo, idempotentReplay: false };
}

const WO_TRANSITIONS: Record<string, string[]> = {
  pending: ['scheduled', 'in_production', 'cancelled'],
  scheduled: ['in_production', 'cancelled'],
  in_production: ['qc', 'ready', 'partially_delivered', 'cancelled'],
  qc: ['ready', 'in_production', 'cancelled'],
  ready: ['partially_delivered', 'delivered', 'cancelled'],
  partially_delivered: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export async function updateWorkOrderStatus(
  tx: Transaction,
  companyId: number,
  actor: ActorContext,
  workOrderId: number,
  status: string
) {
  const allowed = new Set(['pending','scheduled','in_production','qc','ready','partially_delivered','delivered','cancelled']);
  if (!allowed.has(status)) throw new AccountingError(400, 'Invalid work order status', 'INVALID_WO_STATUS');
  const res = await tx.query<any>(`SELECT * FROM work_orders WHERE company_id = $1 AND id = $2 FOR UPDATE`, [companyId, workOrderId]);
  if (res.rows.length === 0) throw new AccountingError(404, 'Work order not found', 'WO_NOT_FOUND');
  const wo = res.rows[0];
  const from = String(wo.status);
  if (from === status) return { workOrder: wo, idempotentReplay: true };
  const nexts = WO_TRANSITIONS[from] || [];
  if (!nexts.includes(status)) throw new AccountingError(409, `Cannot transition work order from ${from} to ${status}`, 'INVALID_WO_TRANSITION');
  const upd = await tx.query<any>(
    `UPDATE work_orders SET status = $3, updated_at = NOW() WHERE company_id = $1 AND id = $2 RETURNING *`,
    [companyId, workOrderId, status]
  );
  await writeAuditLog(tx, { companyId, actorUserId: actor.userId, actorUsername: actor.username, action: 'WORK_ORDER_STATUS_CHANGED', tableName: 'work_orders', recordId: workOrderId, oldValues: { status: from }, newValues: { status } });
  return { workOrder: upd.rows[0] };
}

export async function listWorkOrders(tx: Transaction, companyId: number) {
  const res = await tx.query<any>(
    `SELECT wo.*, so.sales_order_number, c.company_name AS customer_name
       FROM work_orders wo
       LEFT JOIN sales_orders so ON so.company_id = wo.company_id AND so.id = wo.sales_order_id
       LEFT JOIN customers c ON c.company_id = wo.company_id AND c.id = wo.customer_id
      WHERE wo.company_id = $1 ORDER BY wo.id DESC`,
    [companyId]
  );
  return res.rows;
}