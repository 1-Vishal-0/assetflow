const { pool } = require('../config/database');

// POST /api/returns
const returnAsset = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { asset_id, notes } = req.body;

    // Check asset exists
    const [asset] = await connection.query('SELECT id FROM assets WHERE id = ?', [asset_id]);
    if (asset.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Asset not found.' });
    }

    // Derive current status
    const [latestEvent] = await connection.query(
      `SELECT event_type, employee_id FROM asset_events WHERE asset_id = ? ORDER BY timestamp DESC LIMIT 1`,
      [asset_id]
    );

    if (latestEvent.length === 0 || latestEvent[0].event_type !== 'allocated') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Cannot return asset. Asset is not currently allocated.',
      });
    }

    // Create return event
    const [result] = await connection.query(
      `INSERT INTO asset_events (asset_id, employee_id, event_type, notes) VALUES (?, ?, 'returned', ?)`,
      [asset_id, latestEvent[0].employee_id, notes || null]
    );

    await connection.commit();
    res.status(201).json({ success: true, message: 'Asset returned successfully.', eventId: result.insertId });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
};

module.exports = { returnAsset };
