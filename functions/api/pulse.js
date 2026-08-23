export async function onRequestGet({ request, env }) {
  const res = await env.DB.prepare(`
    SELECT MAX(ts) as version FROM (
      SELECT MAX(updated_at) as ts FROM items
      UNION ALL
      SELECT MAX(updated_at) as ts FROM payments
      UNION ALL
      SELECT MAX(timestamp) as ts FROM activity_logs
      UNION ALL
      SELECT MAX(dispatched_at) as ts FROM showroom_consignments WHERE is_active = 1
      UNION ALL
      SELECT MAX(completed_at) as ts FROM item_milestones WHERE completed_at IS NOT NULL
    )
  `).first();
  
  return Response.json({ version: String(res?.version || Date.now()) });
}