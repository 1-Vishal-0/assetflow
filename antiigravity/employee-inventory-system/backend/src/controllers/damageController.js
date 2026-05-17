const { pool } = require('../config/database');

// POST /api/damages
const reportDamage = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { asset_id, description, severity } = req.body;
    const photo_url = req.file ? `/uploads/${req.file.filename}` : null;

    // Check asset exists
    const [asset] = await connection.query('SELECT id FROM assets WHERE id = ?', [asset_id]);
    if (asset.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Asset not found.' });
    }

    // Create damage event
    const [eventResult] = await connection.query(
      `INSERT INTO asset_events (asset_id, event_type, notes) VALUES (?, 'damaged', ?)`,
      [asset_id, description]
    );

    // Create damage report
    const [reportResult] = await connection.query(
      `INSERT INTO damage_reports (asset_id, event_id, description, severity, photo_url) VALUES (?,?,?,?,?)`,
      [asset_id, eventResult.insertId, description, severity || 'medium', photo_url]
    );

    await connection.commit();
    res.status(201).json({
      success: true,
      message: 'Damage report submitted successfully.',
      reportId: reportResult.insertId,
      eventId: eventResult.insertId,
    });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
};

// GET /api/damages
const getDamageReports = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, severity } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = `
      SELECT dr.*, a.asset_name, a.serial_number, c.name AS category_name
      FROM damage_reports dr
      JOIN assets a ON dr.asset_id = a.id
      JOIN categories c ON a.category_id = c.id
      ${severity ? 'WHERE dr.severity = ?' : ''}
      ORDER BY dr.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const params = severity ? [severity, parseInt(limit), offset] : [parseInt(limit), offset];
    const [rows] = await pool.query(query, params);

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM damage_reports ${severity ? 'WHERE severity = ?' : ''}`,
      severity ? [severity] : []
    );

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

module.exports = { reportDamage, getDamageReports };
