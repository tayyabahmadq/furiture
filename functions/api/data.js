import { parseToken, readCookie } from './_auth';

export async function onRequestGet({ request, env }) {
  try {
    const adminName = await parseToken(readCookie(request), env) || 'Admin 1';
    const [items, showrooms, payments, logs, consignments, milestones, transactions] = await Promise.all([
      env.DB.prepare('SELECT * FROM items ORDER BY updated_at DESC').all(),
      env.DB.prepare('SELECT * FROM showrooms ORDER BY name ASC').all(),
      env.DB.prepare('SELECT * FROM payments ORDER BY created_at DESC').all(),
      env.DB.prepare('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT 500').all(),
      env.DB.prepare(`SELECT sc.*, s.name AS showroom_name FROM showroom_consignments sc JOIN showrooms s ON s.id = sc.showroom_id WHERE sc.is_active = 1`).all(),
      env.DB.prepare('SELECT * FROM item_milestones ORDER BY step_number ASC').all(),
      env.DB.prepare('SELECT * FROM payment_transactions ORDER BY collected_at DESC').all(),
    ]);

    return Response.json({
      currentAdmin: adminName,
      items: items.results || [],
      showrooms: showrooms.results || [],
      payments: payments.results || [],
      logs: logs.results || [],
      consignments: consignments.results || [],
      milestones: milestones.results || [],
      transactions: transactions.results || [],
      _version: String(Date.now()),
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}