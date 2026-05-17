const { pool } = require('../config/database');

const getDashboardStats = async (req, res) => {
  try {
    // ── Core stats ────────────────────────────────────────────────
    const [[{ total_assets }]] = await pool.query(
      `SELECT COUNT(*) AS total_assets FROM assets`
    );

    const [[{ total_employees }]] = await pool.query(
      `SELECT COUNT(*) AS total_employees FROM employees`
    );

    const [[{ total_damages }]] = await pool.query(
      `SELECT COUNT(*) AS total_damages FROM damage_reports`
    );

    // Assets by derived status (latest event per asset)
    const [statusRows] = await pool.query(`
      SELECT
        COALESCE(latest.event_type, 'in_stock') AS status,
        COUNT(*) AS cnt
      FROM assets a
      LEFT JOIN (
        SELECT ae1.asset_id, ae1.event_type
        FROM asset_events ae1
        INNER JOIN (
          SELECT asset_id, MAX(id) AS max_id FROM asset_events GROUP BY asset_id
        ) ae2 ON ae1.asset_id = ae2.asset_id AND ae1.id = ae2.max_id
      ) latest ON a.id = latest.asset_id
      GROUP BY status
    `);

    const statusMap = { in_stock: 0, allocated: 0, damaged: 0, returned: 0, added: 0 };
    statusRows.forEach(r => {
      const key = r.status === 'added' ? 'in_stock' : r.status;
      statusMap[key] = (statusMap[key] || 0) + Number(r.cnt);
    });

    // ── Assets by category ────────────────────────────────────────
    const [byCategory] = await pool.query(`
      SELECT c.name AS category, COUNT(a.id) AS count
      FROM categories c
      LEFT JOIN assets a ON a.category_id = c.id
      GROUP BY c.id, c.name
      ORDER BY count DESC
    `);

    // ── Events by type ────────────────────────────────────────────
    const [byEventType] = await pool.query(`
      SELECT event_type, COUNT(*) AS count
      FROM asset_events
      GROUP BY event_type
      ORDER BY count DESC
    `);

    // ── Recent events (last 10) ───────────────────────────────────
    const [recentEvents] = await pool.query(`
      SELECT
        ae.id,
        ae.event_type,
        ae.timestamp,
        ae.notes,
        a.asset_name,
        a.serial_number,
        e.name AS employee_name
      FROM asset_events ae
      JOIN assets a ON ae.asset_id = a.id
      LEFT JOIN employees e ON ae.employee_id = e.id
      ORDER BY ae.timestamp DESC
      LIMIT 10
    `);

    // ── Low stock alert (categories with < 2 available assets) ────
    const [lowStock] = await pool.query(`
      SELECT c.name AS category, COUNT(a.id) AS available_count
      FROM categories c
      JOIN assets a ON a.category_id = c.id
      LEFT JOIN (
        SELECT ae1.asset_id, ae1.event_type
        FROM asset_events ae1
        INNER JOIN (
          SELECT asset_id, MAX(id) AS max_id FROM asset_events GROUP BY asset_id
        ) ae2 ON ae1.asset_id = ae2.asset_id AND ae1.id = ae2.max_id
      ) latest ON a.id = latest.asset_id
      WHERE COALESCE(latest.event_type, 'in_stock') IN ('in_stock', 'added', 'returned')
      GROUP BY c.id, c.name
      HAVING available_count < 2
    `);

    res.json({
      success: true,
      data: {
        stats: {
          total_assets,
          in_stock:        statusMap.in_stock,
          allocated:       statusMap.allocated,
          damaged:         statusMap.damaged,
          total_employees,
          total_damages,
        },
        byCategory,
        byEventType,
        recentEvents,
        lowStock,
      },
    });

  } catch (error) {
    console.error('Dashboard Error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getDashboardStats };