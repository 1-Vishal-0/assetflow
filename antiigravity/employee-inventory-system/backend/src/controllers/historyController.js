const { pool } = require('../config/database');

// GET /api/history/assets/:id
const getAssetHistory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [asset] = await pool.query(
      'SELECT a.*, c.name AS category_name FROM assets a JOIN categories c ON a.category_id = c.id WHERE a.id = ?',
      [id]
    );
    if (asset.length === 0) return res.status(404).json({ success: false, message: 'Asset not found.' });

    const [events] = await pool.query(`
      SELECT ae.id, ae.event_type, ae.notes, ae.timestamp,
        e.id AS employee_id, e.name AS employee_name, e.email AS employee_email, e.department,
        dr.severity, dr.description AS damage_description, dr.photo_url
      FROM asset_events ae
      LEFT JOIN employees e ON ae.employee_id = e.id
      LEFT JOIN damage_reports dr ON dr.event_id = ae.id
      WHERE ae.asset_id = ?
      ORDER BY ae.timestamp DESC
    `, [id]);

    res.json({ success: true, asset: asset[0], events });
  } catch (err) { next(err); }
};

// GET /api/history/employees/:id
const getEmployeeHistory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [employee] = await pool.query('SELECT * FROM employees WHERE id = ?', [id]);
    if (employee.length === 0) return res.status(404).json({ success: false, message: 'Employee not found.' });

    const [events] = await pool.query(`
      SELECT ae.id AS event_id, ae.event_type, ae.notes, ae.timestamp,
        a.id AS asset_id, a.asset_name, a.serial_number, a.model, c.name AS category_name
      FROM asset_events ae
      JOIN assets a ON ae.asset_id = a.id
      JOIN categories c ON a.category_id = c.id
      WHERE ae.employee_id = ?
      ORDER BY ae.timestamp DESC
    `, [id]);

    res.json({ success: true, employee: employee[0], events });
  } catch (err) { next(err); }
};

// GET /api/history
const getAllHistory = async (req, res, next) => {
  try {
    const { page = 1, limit = 15, event_type } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const params = event_type ? [event_type, parseInt(limit), offset] : [parseInt(limit), offset];

    const [rows] = await pool.query(`
      SELECT ae.id, ae.event_type, ae.notes, ae.timestamp,
        a.asset_name, a.serial_number, c.name AS category_name,
        e.name AS employee_name, e.department
      FROM asset_events ae
      JOIN assets a ON ae.asset_id = a.id
      JOIN categories c ON a.category_id = c.id
      LEFT JOIN employees e ON ae.employee_id = e.id
      ${event_type ? 'WHERE ae.event_type = ?' : ''}
      ORDER BY ae.timestamp DESC LIMIT ? OFFSET ?
    `, params);

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM asset_events ae ${event_type ? 'WHERE ae.event_type = ?' : ''}`,
      event_type ? [event_type] : []
    );

    res.json({
      success: true, data: rows,
      pagination: { page: parseInt(page), limit: parseInt(limit), total: countRows[0].total, pages: Math.ceil(countRows[0].total / parseInt(limit)) },
    });
  } catch (err) { next(err); }
};

module.exports = { getAssetHistory, getEmployeeHistory, getAllHistory };
