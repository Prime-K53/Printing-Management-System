import crypto from 'node:crypto';
import { Transaction } from '@electric-sql/pglite';
import { writeAuditLog } from '../audit.ts';
import { AccountingError, type ActorContext } from './accountingEngine.ts';
import { checkRouteIdempotency, generateNextDocNumber, saveRouteIdempotency } from './commercialHelpers.ts';

export interface Vehicle { id: number; companyId: number; registration: string; make: string | null; model: string | null; capacityKg: string | null; capacityVolume: string | null; status: string; createdAt: string; }
export interface Driver { id: number; companyId: number; employeeId: number | null; name: string; phone: string | null; licenseNumber: string; licenseExpiry: string | null; status: string; createdAt: string; }
export interface DeliverySchedule { id: number; companyId: number; deliveryNoteId: number; scheduledDate: string; timeWindow: string | null; assignedDriverId: number | null; assignedVehicleId: number | null; status: string; createdAt: string; }

export async function listVehicles(tx: Transaction, companyId: number): Promise<Vehicle[]> {
  const res = await tx.query<any>(`SELECT * FROM vehicles WHERE company_id = $1 ORDER BY registration`, [companyId]);
  return res.rows.map((r: any) => ({ id: Number(r.id), companyId: Number(r.company_id), registration: r.registration, make: r.make, model: r.model, capacityKg: r.capacity_kg, capacityVolume: r.capacity_volume, status: r.status, createdAt: r.created_at }));
}

export async function createVehicle(tx: Transaction, companyId: number, input: any): Promise<Vehicle> {
  const res = await tx.query<any>(`INSERT INTO vehicles (company_id, registration, make, model, capacity_kg, capacity_volume) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [companyId, input.registration, input.make || null, input.model || null, input.capacityKg || null, input.capacityVolume || null]);
  const r = res.rows[0];
  return { id: Number(r.id), companyId: Number(r.company_id), registration: r.registration, make: r.make, model: r.model, capacityKg: r.capacity_kg, capacityVolume: r.capacity_volume, status: r.status, createdAt: r.created_at };
}

export async function listDrivers(tx: Transaction, companyId: number): Promise<Driver[]> {
  const res = await tx.query<any>(`SELECT * FROM drivers WHERE company_id = $1 ORDER BY name`, [companyId]);
  return res.rows.map((r: any) => ({ id: Number(r.id), companyId: Number(r.company_id), employeeId: r.employee_id ? Number(r.employee_id) : null, name: r.name, phone: r.phone, licenseNumber: r.license_number, licenseExpiry: r.license_expiry, status: r.status, createdAt: r.created_at }));
}

export async function createDriver(tx: Transaction, companyId: number, input: any): Promise<Driver> {
  const res = await tx.query<any>(`INSERT INTO drivers (company_id, name, phone, license_number, license_expiry, employee_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [companyId, input.name, input.phone || null, input.licenseNumber, input.licenseExpiry || null, input.employeeId || null]);
  const r = res.rows[0];
  return { id: Number(r.id), companyId: Number(r.company_id), employeeId: r.employee_id ? Number(r.employee_id) : null, name: r.name, phone: r.phone, licenseNumber: r.license_number, licenseExpiry: r.license_expiry, status: r.status, createdAt: r.created_at };
}

export async function listSchedules(tx: Transaction, companyId: number): Promise<DeliverySchedule[]> {
  const res = await tx.query<any>(`SELECT * FROM delivery_schedules WHERE company_id = $1 ORDER BY scheduled_date`, [companyId]);
  return res.rows.map((r: any) => ({ id: Number(r.id), companyId: Number(r.company_id), deliveryNoteId: Number(r.delivery_note_id), scheduledDate: r.scheduled_date, timeWindow: r.time_window, assignedDriverId: r.assigned_driver_id ? Number(r.assigned_driver_id) : null, assignedVehicleId: r.assigned_vehicle_id ? Number(r.assigned_vehicle_id) : null, status: r.status, createdAt: r.created_at }));
}

export async function createSchedule(tx: Transaction, companyId: number, input: any): Promise<DeliverySchedule> {
  const res = await tx.query<any>(`INSERT INTO delivery_schedules (company_id, delivery_note_id, scheduled_date, time_window, assigned_driver_id, assigned_vehicle_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [companyId, input.deliveryNoteId, input.scheduledDate, input.timeWindow || null, input.assignedDriverId || null, input.assignedVehicleId || null]);
  const r = res.rows[0];
  return { id: Number(r.id), companyId: Number(r.company_id), deliveryNoteId: Number(r.delivery_note_id), scheduledDate: r.scheduled_date, timeWindow: r.time_window, assignedDriverId: r.assigned_driver_id ? Number(r.assigned_driver_id) : null, assignedVehicleId: r.assigned_vehicle_id ? Number(r.assigned_vehicle_id) : null, status: r.status, createdAt: r.created_at };
}

// ─── Delivery Note interfaces ────────────────────────────────────────────────

export interface DeliveryNote {
  id: number; companyId: number; deliveryNumber: string; customerId: number;
  invoiceId: number | null; invoiceNumber?: string | null;
  dispatchDate: string; deliveredAt: string | null; driverName: string | null;
  vehicleReg: string | null; recipientName: string | null; status: string;
  notes: string | null; deliveryCost: string; createdAt: string;
  lines?: DeliveryNoteLine[];
}

export interface DeliveryNoteLine {
  id: number; companyId: number; deliveryNoteId: number;
  printingJobId: number | null; examPaperId: number | null;
  salesOrderLineId: number | null; workOrderId: number | null; stockReservationId: number | null;
  description: string; quantityDispatched: string;
}

function mapNote(r: any): DeliveryNote {
  return {
    id: Number(r.id),
    companyId: Number(r.company_id),
    deliveryNumber: r.delivery_number,
    customerId: Number(r.customer_id),
    invoiceId: r.invoice_id != null ? Number(r.invoice_id) : null,
    invoiceNumber: r.invoice_number ?? null,
    dispatchDate: r.dispatch_date,
    deliveredAt: r.delivered_at ?? null,
    driverName: r.driver_name ?? null,
    vehicleReg: r.vehicle_reg ?? null,
    recipientName: r.recipient_name ?? null,
    status: r.status,
    notes: r.notes ?? null,
    deliveryCost: r.delivery_cost ?? '0',
    createdAt: r.created_at,
  };
}

function mapLine(l: any): DeliveryNoteLine {
  return {
    id: Number(l.id),
    companyId: Number(l.company_id),
    deliveryNoteId: Number(l.delivery_note_id),
    printingJobId: l.printing_job_id != null ? Number(l.printing_job_id) : null,
    examPaperId: l.exam_paper_id != null ? Number(l.exam_paper_id) : null,
    salesOrderLineId: l.sales_order_line_id != null ? Number(l.sales_order_line_id) : null,
    workOrderId: l.work_order_id != null ? Number(l.work_order_id) : null,
    stockReservationId: l.stock_reservation_id != null ? Number(l.stock_reservation_id) : null,
    description: l.description,
    quantityDispatched: l.quantity_dispatched,
  };
}

// ─── Delivery Note CRUD ──────────────────────────────────────────────────────

export async function listDeliveryNotes(tx: Transaction, companyId: number): Promise<DeliveryNote[]> {
  const res = await tx.query<any>(
    `SELECT dn.*, inv.invoice_number
       FROM delivery_notes dn
       LEFT JOIN invoices inv ON inv.company_id = dn.company_id AND inv.id = dn.invoice_id
      WHERE dn.company_id = $1
      ORDER BY dn.dispatch_date DESC, dn.id DESC`,
    [companyId]
  );
  return res.rows.map(mapNote);
}

export async function getDeliveryNote(tx: Transaction, companyId: number, id: number): Promise<DeliveryNote> {
  const noteRes = await tx.query<any>(
    `SELECT dn.*, inv.invoice_number
       FROM delivery_notes dn
       LEFT JOIN invoices inv ON inv.company_id = dn.company_id AND inv.id = dn.invoice_id
      WHERE dn.company_id = $1 AND dn.id = $2`,
    [companyId, id]
  );
  if (!noteRes.rows.length) throw new AccountingError(404, 'Delivery note not found', 'NOT_FOUND');
  const note = mapNote(noteRes.rows[0]);
  const linesRes = await tx.query<any>(
    `SELECT * FROM delivery_note_lines WHERE company_id = $1 AND delivery_note_id = $2 ORDER BY id ASC`,
    [companyId, id]
  );
  note.lines = linesRes.rows.map(mapLine);
  return note;
}

export async function createDeliveryNote(
  tx: Transaction,
  companyId: number,
  input: any,
  actor?: ActorContext
): Promise<DeliveryNote & { idempotentReplay?: boolean }> {
  const customerId = Number(input.customerId);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new AccountingError(400, 'customerId is required', 'INVALID_CUSTOMER');
  }
  if (!input.dispatchDate) {
    throw new AccountingError(400, 'dispatchDate is required', 'INVALID_DATE');
  }

  const idem = await checkRouteIdempotency<{ deliveryNote: DeliveryNote }>(
    tx,
    companyId,
    'delivery_note_create',
    input.idempotencyKey,
    { ...input, idempotencyKey: undefined }
  );
  if (idem.hit) return { ...idem.response.deliveryNote, idempotentReplay: true };

  const invoiceId = input.invoiceId != null ? Number(input.invoiceId) : null;
  if (invoiceId != null) {
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      throw new AccountingError(400, 'invoiceId must be a positive integer', 'INVALID_INVOICE');
    }
    const invRes = await tx.query<{ id: number; customer_id: number; status: string }>(
      `SELECT id, customer_id, status FROM invoices WHERE company_id = $1 AND id = $2 FOR UPDATE`,
      [companyId, invoiceId]
    );
    if (invRes.rows.length === 0) {
      throw new AccountingError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
    }
    const inv = invRes.rows[0];
    if (inv.status === 'voided') {
      throw new AccountingError(409, 'Cannot create a delivery note for a voided invoice', 'INVOICE_VOIDED');
    }
    if (Number(inv.customer_id) !== customerId) {
      throw new AccountingError(409, 'Delivery note customer must match invoice customer', 'CUSTOMER_MISMATCH');
    }
  }

  // Guard against creating duplicate or over-covering Delivery Notes on Sales Order lines
  if (Array.isArray(input.lines) && input.lines.length > 0) {
    const requestedBySol = new Map<number, number>();
    for (const line of input.lines) {
      if (line.salesOrderLineId != null) {
        const solId = Number(line.salesOrderLineId);
        if (!Number.isInteger(solId) || solId <= 0) {
          throw new AccountingError(400, 'Invalid salesOrderLineId on delivery note line', 'INVALID_LINE');
        }
        const qty = Number(line.quantityDispatched);
        if (Number.isFinite(qty) && qty > 0) {
          requestedBySol.set(solId, (requestedBySol.get(solId) ?? 0) + qty);
        }
      }
    }

    const solIds = Array.from(requestedBySol.keys()).sort((a, b) => a - b);
    if (solIds.length > 0) {
      const solRes = await tx.query<any>(
        `SELECT id, quantity::text, qty_delivered::text, qty_cancelled::text, status, description
           FROM sales_order_lines
          WHERE company_id = $1 AND id = ANY($2::BIGINT[])
          ORDER BY id ASC
          FOR UPDATE`,
        [companyId, solIds]
      );
      if (solRes.rows.length !== solIds.length) {
        throw new AccountingError(404, 'Sales order line not found', 'SO_LINE_NOT_FOUND');
      }

      const pendingRes = await tx.query<{ sales_order_line_id: number; pending_qty: string }>(
        `SELECT dnl.sales_order_line_id,
                COALESCE(SUM(dnl.quantity_dispatched), 0)::text AS pending_qty
           FROM delivery_note_lines dnl
           JOIN delivery_notes dn ON dn.company_id = dnl.company_id AND dn.id = dnl.delivery_note_id
          WHERE dnl.company_id = $1
            AND dnl.sales_order_line_id = ANY($2::BIGINT[])
            AND dn.status IN ('prepared', 'in_transit')
          GROUP BY dnl.sales_order_line_id`,
        [companyId, solIds]
      );
      const pendingBySol = new Map<number, number>();
      for (const r of pendingRes.rows) {
        pendingBySol.set(Number(r.sales_order_line_id), Number(r.pending_qty));
      }

      for (const sol of solRes.rows) {
        const solId = Number(sol.id);
        const activeOrdered = Math.max(0, Number(sol.quantity) - Number(sol.qty_cancelled));
        const delivered = Number(sol.qty_delivered);
        const pending = pendingBySol.get(solId) ?? 0;
        const covered = delivered + pending;
        const req = requestedBySol.get(solId) ?? 0;
        if (sol.status === 'cancelled' || activeOrdered <= 1e-9) {
          throw new AccountingError(409, `Sales order line "${sol.description}" is cancelled`, 'SO_LINE_CANCELLED');
        }
        if (covered >= activeOrdered - 1e-9) {
          throw new AccountingError(
            409,
            `Sales order line "${sol.description}" is already delivered or covered by an active delivery note.`,
            'DELIVERY_NOTE_ALREADY_EXISTS'
          );
        }
        if (covered > 1e-9 && covered + req > activeOrdered + 1e-9) {
          throw new AccountingError(
            409,
            `Requested delivery quantity (${req}) exceeds remaining undelivered quantity (${Math.max(0, activeOrdered - covered)}) for "${sol.description}".`,
            'OVER_DELIVERY'
          );
        }
      }
    }
  }

  const deliveryNumber = await generateNextDocNumber(tx, companyId, 'delivery_notes', 'delivery_number', 'DN');

  const res = await tx.query<any>(
    `INSERT INTO delivery_notes (
       company_id, delivery_number, customer_id, invoice_id, dispatch_date, driver_name, vehicle_reg, recipient_name, notes, delivery_cost, delivered_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      companyId,
      deliveryNumber,
      customerId,
      invoiceId,
      input.dispatchDate,
      input.driverName || null,
      input.vehicleReg || null,
      input.recipientName || null,
      input.notes || null,
      input.deliveryCost || 0,
      actor?.userId ?? null,
    ]
  );
  const note = mapNote(res.rows[0]);

  if (Array.isArray(input.lines) && input.lines.length > 0) {
    const lines: DeliveryNoteLine[] = [];
    for (const line of input.lines) {
      const description = String(line.description || '').trim();
      const qty = Number(line.quantityDispatched);
      if (!description) throw new AccountingError(400, 'Delivery note line description is required', 'INVALID_LINE');
      if (!Number.isFinite(qty) || qty <= 0) throw new AccountingError(400, 'Delivery note line quantityDispatched must be > 0', 'INVALID_LINE');
      const lr = await tx.query<any>(
        `INSERT INTO delivery_note_lines (company_id, delivery_note_id, printing_job_id, exam_paper_id, description, quantity_dispatched, sales_order_line_id, work_order_id, stock_reservation_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [companyId, note.id, line.printingJobId || null, line.examPaperId || null, description, qty, line.salesOrderLineId || null, line.workOrderId || null, line.stockReservationId || null]
      );
      lines.push(mapLine(lr.rows[0]));
    }
    note.lines = lines;
  } else {
    note.lines = [];
  }

  await writeAuditLog(tx, {
    companyId,
    actorUserId: actor?.userId,
    actorUsername: actor?.username,
    action: 'DELIVERY_NOTE_CREATED',
    tableName: 'delivery_notes',
    recordId: note.id,
    newValues: {
      deliveryNumber,
      customerId,
      invoiceId,
      status: note.status,
      lineCount: note.lines?.length || 0,
    },
  });

  await saveRouteIdempotency(
    tx,
    companyId,
    'delivery_note_create',
    input.idempotencyKey,
    idem.payloadHash,
    201,
    { deliveryNote: note },
    actor?.userId ?? 0
  );

  // Re-fetch to include joined invoice_number when present
  return getDeliveryNote(tx, companyId, note.id);
}

export async function createDeliveryNoteFromInvoice(
  tx: Transaction,
  companyId: number,
  invoiceId: number,
  input: any,
  actor?: ActorContext,
  idempotencyKey?: string | null
): Promise<DeliveryNote & { idempotentReplay?: boolean }> {
  const idem = await checkRouteIdempotency<{ deliveryNote: DeliveryNote }>(
    tx,
    companyId,
    'delivery_note_from_invoice',
    idempotencyKey,
    { invoiceId, dispatchDate: input.dispatchDate ?? null, notes: input.notes ?? null, driverName: input.driverName ?? null, vehicleReg: input.vehicleReg ?? null, recipientName: input.recipientName ?? null }
  );
  if (idem.hit) return { ...idem.response.deliveryNote, idempotentReplay: true };

  const invRes = await tx.query<any>(
    `SELECT id, invoice_number, customer_id, status, is_sales_receipt
       FROM invoices
      WHERE company_id = $1 AND id = $2
      FOR UPDATE`,
    [companyId, invoiceId]
  );
  if (invRes.rows.length === 0) {
    throw new AccountingError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
  }
  const inv = invRes.rows[0];
  if (inv.status === 'voided') {
    throw new AccountingError(409, 'Cannot generate a delivery note for a voided invoice', 'INVOICE_VOIDED');
  }

  const existingDn = await tx.query<{ id: number; delivery_number: string; status: string }>(
    `SELECT id, delivery_number, status
       FROM delivery_notes
      WHERE company_id = $1 AND invoice_id = $2 AND status <> 'cancelled'
      ORDER BY id DESC
      LIMIT 1
      FOR UPDATE`,
    [companyId, invoiceId]
  );
  if (existingDn.rows.length > 0) {
    const existing = existingDn.rows[0];
    throw new AccountingError(
      409,
      `Invoice ${inv.invoice_number} already has an active delivery note (${existing.delivery_number}, ${existing.status})`,
      'DELIVERY_NOTE_ALREADY_EXISTS'
    );
  }

  const linesRes = await tx.query<any>(
    `SELECT id, description, quantity::text, item_id, variant_id
       FROM invoice_lines
      WHERE company_id = $1 AND invoice_id = $2
      ORDER BY line_order ASC, id ASC`,
    [companyId, invoiceId]
  );
  if (linesRes.rows.length === 0) {
    throw new AccountingError(409, 'Invoice has no lines to dispatch', 'INVOICE_NO_LINES');
  }

  const dispatchDate = input.dispatchDate || new Date().toISOString().slice(0, 10);
  const customerId = Number(inv.customer_id);
  const deliveryNumber = await generateNextDocNumber(tx, companyId, 'delivery_notes', 'delivery_number', 'DN');

  const dnIns = await tx.query<any>(
    `INSERT INTO delivery_notes (
       company_id, delivery_number, customer_id, invoice_id, dispatch_date, driver_name, vehicle_reg, recipient_name, notes, delivery_cost, delivered_by, status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'prepared')
     RETURNING *`,
    [
      companyId,
      deliveryNumber,
      customerId,
      invoiceId,
      dispatchDate,
      input.driverName || null,
      input.vehicleReg || null,
      input.recipientName || null,
      input.notes || null,
      Number(input.deliveryCost || 0),
      actor?.userId ?? null,
    ]
  );
  const note = mapNote(dnIns.rows[0]);

  const lines: DeliveryNoteLine[] = [];
  for (const l of linesRes.rows) {
    const qty = Number(l.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const lr = await tx.query<any>(
      `INSERT INTO delivery_note_lines (
         company_id, delivery_note_id, printing_job_id, exam_paper_id, description, quantity_dispatched
       ) VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [companyId, note.id, null, null, l.description, qty]
    );
    lines.push(mapLine(lr.rows[0]));
  }
  if (lines.length === 0) {
    throw new AccountingError(409, 'Invoice has no dispatchable lines', 'INVOICE_NO_LINES');
  }
  note.lines = lines;

  await writeAuditLog(tx, {
    companyId,
    actorUserId: actor?.userId,
    actorUsername: actor?.username,
    action: 'DELIVERY_NOTE_CREATED_FROM_INVOICE',
    tableName: 'delivery_notes',
    recordId: note.id,
    newValues: {
      deliveryNumber,
      customerId,
      invoiceId,
      invoiceNumber: inv.invoice_number,
      status: 'prepared',
      lineCount: lines.length,
    },
  });

  await saveRouteIdempotency(
    tx,
    companyId,
    'delivery_note_from_invoice',
    idempotencyKey,
    idem.payloadHash,
    201,
    { deliveryNote: note },
    actor?.userId ?? 0
  );

  return getDeliveryNote(tx, companyId, note.id);
}

export async function dispatchDeliveryNote(
  tx: Transaction,
  companyId: number,
  id: number,
  input: { driverName?: string; vehicleReg?: string; assignedDriverId?: number; assignedVehicleId?: number }
): Promise<DeliveryNote> {
  const check = await tx.query<any>(
    `SELECT status FROM delivery_notes WHERE company_id = $1 AND id = $2`,
    [companyId, id]
  );
  if (!check.rows.length) throw new AccountingError(404, 'Delivery note not found', 'NOT_FOUND');
  if (check.rows[0].status !== 'prepared') {
    throw new AccountingError(422, `Cannot dispatch: delivery note is '${check.rows[0].status}', expected 'prepared'`, 'INVALID_STATUS');
  }

  const res = await tx.query<any>(
    `UPDATE delivery_notes
     SET status = 'in_transit',
         driver_name = COALESCE($3, driver_name),
         vehicle_reg = COALESCE($4, vehicle_reg)
     WHERE company_id = $1 AND id = $2
     RETURNING *`,
    [companyId, id, input.driverName || null, input.vehicleReg || null]
  );
  return mapNote(res.rows[0]);
}

async function applySalesOrderFulfillmentForDelivery(
  tx: Transaction,
  companyId: number,
  deliveryNoteId: number,
  actor?: { userId?: number | null; username?: string | null }
) {
  const linesRes = await tx.query<any>(
    `SELECT * FROM delivery_note_lines WHERE company_id = $1 AND delivery_note_id = $2 ORDER BY id ASC FOR UPDATE`,
    [companyId, deliveryNoteId]
  );
  const touchedSoIds = new Set<number>();
  for (const line of linesRes.rows) {
    const solId = line.sales_order_line_id == null ? null : Number(line.sales_order_line_id);
    if (solId == null) continue;
    const qty = Number(line.quantity_dispatched);
    if (!Number.isFinite(qty) || qty <= 0) continue;

    const solRes = await tx.query<any>(
      `SELECT sol.*, so.status AS so_status
         FROM sales_order_lines sol
         JOIN sales_orders so ON so.company_id = sol.company_id AND so.id = sol.sales_order_id
        WHERE sol.company_id = $1 AND sol.id = $2
        FOR UPDATE`,
      [companyId, solId]
    );
    if (solRes.rows.length === 0) throw new AccountingError(404, `Sales order line ${solId} not found`, 'SO_LINE_NOT_FOUND');
    const sol = solRes.rows[0];
    touchedSoIds.add(Number(sol.sales_order_id));

    const ordered = Number(sol.quantity);
    const delivered = Number(sol.qty_delivered);
    if (delivered + qty > ordered + 1e-9) {
      throw new AccountingError(409, `Over-delivery on sales order line ${solId}: delivered ${delivered}+${qty} > ordered ${ordered}`, 'OVER_DELIVERY');
    }

    // Stock consumption on delivery confirmation
    if (sol.fulfillment_type === 'stock' && sol.item_id != null) {
      let remainingToConsume = qty;
      const resRes = await tx.query<any>(
        `SELECT * FROM stock_reservations
          WHERE company_id = $1 AND sales_order_line_id = $2 AND status IN ('active','partially_consumed')
          ORDER BY id ASC FOR UPDATE`,
        [companyId, solId]
      );
      for (const r of resRes.rows) {
        if (remainingToConsume <= 1e-9) break;
        const reserved = Number(r.quantity_reserved);
        const released = Number(r.quantity_released);
        const consumed = Number(r.quantity_consumed);
        const availableToConsume = reserved - released - consumed;
        if (availableToConsume <= 1e-9) continue;
        const take = Math.min(availableToConsume, remainingToConsume);

        const itemRes = await tx.query<any>(
          `SELECT id, on_hand::text, COALESCE(reserved_qty,0)::text AS reserved_qty
             FROM inventory_items WHERE company_id = $1 AND id = $2 FOR UPDATE`,
          [companyId, Number(r.item_id)]
        );
        if (itemRes.rows.length === 0) throw new AccountingError(404, `Inventory item ${r.item_id} not found`, 'ITEM_NOT_FOUND');
        const item = itemRes.rows[0];
        const nextOnHand = Number(item.on_hand) - take;
        const nextReserved = Math.max(0, Number(item.reserved_qty) - take);
        if (nextOnHand < -1e-9) throw new AccountingError(409, 'Delivery would make stock negative', 'NEGATIVE_STOCK');
        await tx.query(
          `UPDATE inventory_items SET on_hand = $3::NUMERIC(19,6), reserved_qty = $4::NUMERIC(19,6) WHERE company_id = $1 AND id = $2`,
          [companyId, Number(r.item_id), nextOnHand.toFixed(6), nextReserved.toFixed(6)]
        );
        if (r.variant_id != null) {
          const vRes = await tx.query<any>(
            `SELECT id, on_hand::text, COALESCE(reserved_qty,0)::text AS reserved_qty
               FROM item_variants WHERE company_id = $1 AND id = $2 AND item_id = $3 FOR UPDATE`,
            [companyId, Number(r.variant_id), Number(r.item_id)]
          );
          if (vRes.rows.length > 0) {
            const v = vRes.rows[0];
            const vNextOnHand = Number(v.on_hand) - take;
            const vNextReserved = Math.max(0, Number(v.reserved_qty) - take);
            if (vNextOnHand < -1e-9) throw new AccountingError(409, 'Delivery would make variant stock negative', 'NEGATIVE_STOCK');
            await tx.query(
              `UPDATE item_variants SET on_hand = $4::NUMERIC(19,6), reserved_qty = $5::NUMERIC(19,6) WHERE company_id = $1 AND item_id = $2 AND id = $3`,
              [companyId, Number(r.item_id), Number(r.variant_id), vNextOnHand.toFixed(6), vNextReserved.toFixed(6)]
            );
          }
        }

        const newConsumed = consumed + take;
        const newStatus = (newConsumed + released >= reserved - 1e-9) ? 'consumed' : 'partially_consumed';
        await tx.query(
          `UPDATE stock_reservations
              SET quantity_consumed = $3::NUMERIC(19,6), status = $4, consumed_at = NOW(), updated_at = NOW()
            WHERE company_id = $1 AND id = $2`,
          [companyId, Number(r.id), newConsumed.toFixed(6), newStatus]
        );
        remainingToConsume -= take;
      }
      // If no reservations cover it (legacy/manual line), still decrement on_hand? Be conservative: require reservation or decrement if available.
      if (remainingToConsume > 1e-9) {
        const itemRes = await tx.query<any>(
          `SELECT id, on_hand::text, COALESCE(reserved_qty,0)::text AS reserved_qty FROM inventory_items WHERE company_id = $1 AND id = $2 FOR UPDATE`,
          [companyId, Number(sol.item_id)]
        );
        if (itemRes.rows.length > 0) {
          const item = itemRes.rows[0];
          const nextOnHand = Number(item.on_hand) - remainingToConsume;
          if (nextOnHand < -1e-9) throw new AccountingError(409, 'Insufficient stock to deliver unreserved quantity', 'INSUFFICIENT_STOCK');
          await tx.query(
            `UPDATE inventory_items SET on_hand = $3::NUMERIC(19,6) WHERE company_id = $1 AND id = $2`,
            [companyId, Number(sol.item_id), nextOnHand.toFixed(6)]
          );
        }
      }
    }

    const newDelivered = delivered + qty;
    const newStatus = newDelivered >= ordered - 1e-9 ? 'delivered' : 'partially_delivered';
    await tx.query(
      `UPDATE sales_order_lines SET qty_delivered = $3::NUMERIC(19,6), status = $4, updated_at = NOW()
        WHERE company_id = $1 AND id = $2`,
      [companyId, solId, newDelivered.toFixed(6), newStatus]
    );

    if (line.work_order_id != null) {
      const woId = Number(line.work_order_id);
      const woRes = await tx.query<any>(`SELECT quantity_ordered::text, quantity_delivered::text FROM work_orders WHERE company_id = $1 AND id = $2 FOR UPDATE`, [companyId, woId]);
      if (woRes.rows.length > 0) {
        const wo = woRes.rows[0];
        const woDelivered = Number(wo.quantity_delivered) + qty;
        const woOrdered = Number(wo.quantity_ordered);
        if (woDelivered > woOrdered + 1e-9) throw new AccountingError(409, 'Over-delivery on work order', 'OVER_DELIVERY');
        const woStatus = woDelivered >= woOrdered - 1e-9 ? 'delivered' : 'partially_delivered';
        await tx.query(
          `UPDATE work_orders SET quantity_delivered = $3::NUMERIC(19,6), status = $4, updated_at = NOW() WHERE company_id = $1 AND id = $2`,
          [companyId, woId, woDelivered.toFixed(6), woStatus]
        );
      }
    }
  }

  for (const soId of touchedSoIds) {
    const agg = await tx.query<any>(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered,
              COUNT(*) FILTER (WHERE status IN ('partially_delivered','delivered'))::int AS any_delivered
         FROM sales_order_lines WHERE company_id = $1 AND sales_order_id = $2`,
      [companyId, soId]
    );
    const a = agg.rows[0];
    const nextStatus = a.delivered === a.total && a.total > 0 ? 'fulfilled' : (a.any_delivered > 0 ? 'partially_fulfilled' : null);
    if (nextStatus) {
      await tx.query(`UPDATE sales_orders SET status = $3, updated_at = NOW() WHERE company_id = $1 AND id = $2 AND status NOT IN ('cancelled','closed')`, [companyId, soId, nextStatus]);
    }
  }

  await writeAuditLog(tx, {
    companyId,
    actorUserId: actor?.userId,
    actorUsername: actor?.username,
    action: 'DELIVERY_FULFILLMENT_APPLIED',
    tableName: 'delivery_notes',
    recordId: deliveryNoteId,
    newValues: { salesOrderIds: Array.from(touchedSoIds) },
  });
}

export async function markDelivered(
  tx: Transaction,
  companyId: number,
  id: number,
  input: { recipientName?: string; notes?: string },
  actor?: { userId?: number | null; username?: string | null }
): Promise<DeliveryNote> {
  const check = await tx.query<any>(
    `SELECT status FROM delivery_notes WHERE company_id = $1 AND id = $2 FOR UPDATE`,
    [companyId, id]
  );
  if (!check.rows.length) throw new AccountingError(404, 'Delivery note not found', 'NOT_FOUND');
  if (check.rows[0].status !== 'in_transit') {
    throw new AccountingError(422, `Cannot mark delivered: delivery note is '${check.rows[0].status}', expected 'in_transit'`, 'INVALID_STATUS');
  }

  await applySalesOrderFulfillmentForDelivery(tx, companyId, id, actor);

  const res = await tx.query<any>(
    `UPDATE delivery_notes
     SET status = 'delivered',
         delivered_at = NOW(),
         recipient_name = COALESCE($3, recipient_name),
         notes = COALESCE($4, notes)
     WHERE company_id = $1 AND id = $2
     RETURNING *`,
    [companyId, id, input.recipientName || null, input.notes || null]
  );
  return mapNote(res.rows[0]);
}

export async function cancelDeliveryNote(tx: Transaction, companyId: number, id: number): Promise<DeliveryNote> {
  const check = await tx.query<any>(
    `SELECT status FROM delivery_notes WHERE company_id = $1 AND id = $2`,
    [companyId, id]
  );
  if (!check.rows.length) throw new AccountingError(404, 'Delivery note not found', 'NOT_FOUND');
  if (!['prepared', 'in_transit'].includes(check.rows[0].status)) {
    throw new AccountingError(422, `Cannot cancel: delivery note is '${check.rows[0].status}'`, 'INVALID_STATUS');
  }

  const res = await tx.query<any>(
    `UPDATE delivery_notes SET status = 'cancelled' WHERE company_id = $1 AND id = $2 RETURNING *`,
    [companyId, id]
  );
  return mapNote(res.rows[0]);
}