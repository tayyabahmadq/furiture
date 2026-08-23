import { parseToken, readCookie } from './_auth';

const j = (o, s = 200) => Response.json(o, { status: s });
const uuid = () => crypto.randomUUID();
const now = () => Date.now();

function logStmt(env, { event, admin, item, src, dst, amount = 0, meta = null }) {
  return env.DB.prepare(
    `INSERT INTO activity_logs (id, event, admin_name, item_id, item_name, category, source_location, destination_location, amount, metadata, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(uuid(), event, admin, item?.id ?? null, item?.name ?? 'Unknown', item?.category ?? '', src, dst, Number(amount) || 0, meta ? JSON.stringify(meta) : null, now());
}

export async function onRequestPost(context) {
  const { request, env, data } = context;
  const admin = data?.adminName || await parseToken(readCookie(request), env) || 'Admin 1';
  const body = await request.json().catch(() => null);
  if (!body) return j({ error: 'Invalid JSON' }, 400);

  const { action, payload = {} } = body;
  const B = env.DB;

  try {
    switch (action) {
      case 'CREATE_ITEM': {
        const { name, category = 'Table', description = '', price = 0, cost = 0, photo_url = null, total_steps = 4 } = payload;
        const steps = Math.min(12, Math.max(1, parseInt(total_steps) || 4));
        const id = uuid();
        const ts = now();

        await B.batch([
          B.prepare(`INSERT INTO items (id, name, category, description, cost, price, total_steps, photo_url, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .bind(id, String(name).trim(), category, String(description).trim(), Number(cost) || 0, Number(price) || 0, steps, photo_url, admin, ts, ts),
          ...Array.from({ length: steps }, (_, i) => B.prepare('INSERT INTO item_milestones (id, item_id, step_number, title) VALUES (?, ?, ?, ?)').bind(uuid(), id, i + 1, `Step ${i + 1}`)),
          logStmt(env, { event: 'PROJECT_CREATED', admin, item: { id, name }, src: 'Workshop Setup', dst: 'Step 1', amount: Number(price) || 0 }),
        ]);
        break;
      }

      case 'ADVANCE_STEP': {
        const item = await B.prepare('SELECT * FROM items WHERE id = ?').bind(payload.id).first();
        if (!item) return j({ error: 'Item not found' }, 404);

        const curStep = item.current_step;
        const next = curStep + 1;
        const finished = next > item.total_steps;
        const ts = now();

        const claimed = await B.prepare(
          `UPDATE items SET current_step = ?, status = ?, updated_at = ? 
           WHERE id = ? AND status = 'in_workshop' AND current_step = ? 
           RETURNING id`
        ).bind(finished ? item.total_steps : next, finished ? 'in_inventory' : 'in_workshop', ts, payload.id, curStep).first();

        if (!claimed) return j({ error: 'Conflict: Step already updated by another admin.' }, 409);

        const stmts = [
          B.prepare(`UPDATE item_milestones SET is_completed = 1, completed_by = ?, completed_at = ? WHERE item_id = ? AND step_number = ?`).bind(admin, ts, item.id, curStep),
          logStmt(env, { event: 'STEP_COMPLETED', admin, item, src: `Step ${curStep}`, dst: finished ? 'Inventory' : `Step ${next}`, amount: item.price }),
        ];
        if (finished) stmts.push(logStmt(env, { event: 'MOVED_TO_INVENTORY', admin, item, src: 'Workshop', dst: 'Inventory' }));
        
        await B.batch(stmts);
        break;
      }

      case 'DISPATCH_TO_SHOWROOM': {
        const sr = await B.prepare('SELECT * FROM showrooms WHERE id = ?').bind(payload.showroomId).first();
        if (!sr) return j({ error: 'Showroom not found' }, 404);
        const ts = now();

        const claimed = await B.prepare(
          `UPDATE items SET status = 'in_showroom', showroom_id = ?, updated_at = ? 
           WHERE id = ? AND status = 'in_inventory' RETURNING id`
        ).bind(sr.id, ts, payload.id).first();

        if (!claimed) return j({ error: 'Conflict: Item no longer in inventory.' }, 409);

        await B.batch([
          B.prepare(`UPDATE showroom_consignments SET is_active = 0, returned_at = ? WHERE item_id = ? AND is_active = 1`).bind(ts, payload.id),
          B.prepare(`INSERT INTO showroom_consignments (id, item_id, showroom_id, dispatched_by, dispatched_at) VALUES (?, ?, ?, ?, ?)`).bind(uuid(), payload.id, sr.id, admin, ts),
          logStmt(env, { event: 'DISPATCHED_TO_SHOWROOM', admin, item: { id: payload.id, name: 'Unknown' }, src: 'Inventory', dst: sr.name }),
        ]);
        break;
      }

      case 'COMPLETE_SALE': {
        const total = Number(payload.totalAmount);
        const advance = Math.min(Number(payload.advancePaid || 0), total); 
        const due = +(total - advance).toFixed(2);
        const status = advance <= 0 ? 'unpaid' : due <= 0 ? 'settled' : 'partially_paid';
        const payId = uuid();
        const ts = now();

        const claimed = await B.prepare(
          `UPDATE items SET status = 'sold', showroom_id = NULL, updated_at = ? 
           WHERE id = ? AND status IN ('in_inventory', 'in_showroom') RETURNING id`
        ).bind(ts, payload.id).first();

        if (!claimed) return j({ error: 'Conflict: Item already sold or unavailable.' }, 409);

        const stmts = [
          B.prepare(`UPDATE showroom_consignments SET is_active = 0, returned_at = ? WHERE item_id = ? AND is_active = 1`).bind(ts, payload.id),
          B.prepare(`INSERT INTO payments (id, item_id, item_name, client_name, client_phone, total_amount, paid_amount, balance_due, sold_by, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .bind(payId, payload.id, payload.itemName || 'Item', payload.clientName, payload.clientPhone, total, advance, due, admin, status, ts, ts),
          logStmt(env, { event: 'MOVED_TO_PAYMENT', admin, item: { id: payload.id, name: payload.itemName }, src: 'Inventory', dst: `Client: ${payload.clientName}`, amount: total }),
        ];

        if (advance > 0) {
          stmts.push(B.prepare(`INSERT INTO payment_transactions (id, payment_id, amount, collected_by, collected_at) VALUES (?, ?, ?, ?, ?)`).bind(uuid(), payId, advance, admin, ts));
          stmts.push(logStmt(env, { event: 'PAYMENT_RECORDED', admin, item: { id: payload.id, name: payload.itemName }, src: `Client: ${payload.clientName}`, dst: 'Studio Account', amount: advance }));
        }
        await B.batch(stmts);
        break;
      }

      case 'RECORD_INSTALLMENT': {
        const amt = Number(payload.amount);
        const p = await B.prepare('SELECT * FROM payments WHERE id = ?').bind(payload.paymentId).first();
        if (!p) return j({ error: 'Payment record not found' }, 404);

        const ts = now();
        const claimed = await B.prepare(
          `UPDATE payments SET paid_amount = paid_amount + ?, balance_due = balance_due - ?, updated_at = ? 
           WHERE id = ? AND balance_due >= ? RETURNING balance_due`
        ).bind(amt, amt, ts, p.id, amt).first();

        if (!claimed) return j({ error: 'Conflict: Amount exceeds balance or already settled.' }, 409);

        const due = claimed.balance_due;
        const status = due <= 0 ? 'settled' : 'partially_paid';
        await B.batch([
          B.prepare(`UPDATE payments SET status = ? WHERE id = ?`).bind(status, p.id),
          B.prepare(`INSERT INTO payment_transactions (id, payment_id, amount, collected_by, collected_at) VALUES (?, ?, ?, ?, ?)`).bind(uuid(), p.id, amt, admin, ts),
          logStmt(env, { event: 'PAYMENT_RECORDED', admin, item: { id: p.item_id, name: p.item_name }, src: `Client: ${p.client_name}`, dst: 'Studio Account', amount: amt }),
        ]);
        break;
      }

      case 'DELETE_ITEM': {
        const activeConsign = await B.prepare("SELECT id FROM showroom_consignments WHERE item_id = ? AND is_active = 1").bind(payload.id).first();
        if (activeConsign) return j({ error: 'Cannot delete: Item is in a showroom.' }, 409);
        const pendingPay = await B.prepare("SELECT id FROM payments WHERE item_id = ? AND balance_due > 0").bind(payload.id).first();
        if (pendingPay) return j({ error: 'Cannot delete: Outstanding payments exist.' }, 409);

        await B.prepare("DELETE FROM items WHERE id = ?").bind(payload.id).run();
        break;
      }

      default:
        return j({ error: 'Unknown action' }, 400);
    }
    return j({ ok: true });
  } catch (err) {
    console.error('Action error:', action, err);
    return j({ error: err.message }, 500);
  }
}