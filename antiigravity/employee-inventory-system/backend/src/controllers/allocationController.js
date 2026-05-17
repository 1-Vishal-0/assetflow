const { pool } = require('../config/database');

// POST /api/allocations
const allocateAsset = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { asset_id, employee_id, notes } = req.body;

    // Check asset exists
    const [asset] = await connection.query('SELECT id FROM assets WHERE id = ?', [asset_id]);
    if (asset.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Asset not found.' });
    }

    // Check employee exists
    const [emp] = await connection.query('SELECT id FROM employees WHERE id = ?', [employee_id]);
    if (emp.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Employee not found.' });
    }

    // Derive current status from latest event
    const [latestEvent] = await connection.query(
      `SELECT event_type FROM asset_events WHERE asset_id = ? ORDER BY timestamp DESC LIMIT 1`,
      [asset_id]
    );

    const currentStatus = latestEvent.length > 0 ? latestEvent[0].event_type : 'in_stock';

    if (currentStatus === 'allocated') {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'Asset is already allocated. Cannot allocate again.' });
    }

    // Create allocation event
    const [result] = await connection.query(
      `INSERT INTO asset_events (asset_id, employee_id, event_type, notes) VALUES (?, ?, 'allocated', ?)`,
      [asset_id, employee_id, notes || null]
    );

    await connection.commit();
    res.status(201).json({ success: true, message: 'Asset allocated successfully.', eventId: result.insertId });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
};

// GET /api/allocations — active allocations
const getActiveAllocations = async (req, res, next) => {
  try {
    const { search = '', page = 1, limit = 10 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const searchParam = `%${search}%`;

    // Get all assets whose latest event is 'allocated'
    const [rows] = await pool.query(`
      SELECT
        ae.id AS event_id,
        ae.asset_id,
        ae.employee_id,
        ae.notes,
        ae.timestamp AS allocated_at,
        a.asset_name,
        a.serial_number,
        a.model,
        c.name AS category_name,
        e.name AS employee_name,
        e.email AS employee_email,
        e.department
      FROM asset_events ae
      JOIN assets a ON ae.asset_id = a.id
      JOIN categories c ON a.category_id = c.id
      JOIN employees e ON ae.employee_id = e.id
      WHERE ae.event_type = 'allocated'
        AND ae.id = (
          SELECT id FROM asset_events ae2
          WHERE ae2.asset_id = ae.asset_id
          ORDER BY ae2.timestamp DESC LIMIT 1
        )
        AND (a.asset_name LIKE ? OR a.serial_number LIKE ? OR e.name LIKE ? OR e.department LIKE ?)
      ORDER BY ae.timestamp DESC
      LIMIT ? OFFSET ?
    `, [searchParam, searchParam, searchParam, searchParam, parseInt(limit), offset]);

    const [countRows] = await pool.query(`
      SELECT COUNT(*) AS total
      FROM asset_events ae
      JOIN assets a ON ae.asset_id = a.id
      JOIN categories c ON a.category_id = c.id
      JOIN employees e ON ae.employee_id = e.id
      WHERE ae.event_type = 'allocated'
        AND ae.id = (
          SELECT id FROM asset_events ae2
          WHERE ae2.asset_id = ae.asset_id
          ORDER BY ae2.timestamp DESC LIMIT 1
        )
        AND (a.asset_name LIKE ? OR a.serial_number LIKE ? OR e.name LIKE ? OR e.department LIKE ?)
    `, [searchParam, searchParam, searchParam, searchParam]);

    res.json({
      success: true,
      data: rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countRows[0].total,
        pages: Math.ceil(countRows[0].total / parseInt(limit)),
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { allocateAsset, getActiveAllocations };
