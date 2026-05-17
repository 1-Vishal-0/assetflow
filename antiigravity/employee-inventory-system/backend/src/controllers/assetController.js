const { pool } = require('../config/database');

// GET /api/assets — with search, filter, pagination
const getAssets = async (req, res, next) => {
  try {
    const { search = '', category_id, status, page = 1, limit = 10 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const searchParam = `%${search}%`;

    let baseQuery = `
      SELECT
        a.id, a.asset_name, a.serial_number, a.model, a.purchase_date, a.location, a.created_at,
        c.id AS category_id, c.name AS category_name,
        (
          SELECT ae.event_type FROM asset_events ae
          WHERE ae.asset_id = a.id
          ORDER BY ae.timestamp DESC LIMIT 1
        ) AS current_status,
        (
          SELECT e.name FROM asset_events ae
          JOIN employees e ON ae.employee_id = e.id
          WHERE ae.asset_id = a.id AND ae.event_type = 'allocated'
          ORDER BY ae.timestamp DESC LIMIT 1
        ) AS allocated_to,
        (
          SELECT e.id FROM asset_events ae
          JOIN employees e ON ae.employee_id = e.id
          WHERE ae.asset_id = a.id AND ae.event_type = 'allocated'
          ORDER BY ae.timestamp DESC LIMIT 1
        ) AS allocated_to_id
      FROM assets a
      JOIN categories c ON a.category_id = c.id
      WHERE (a.asset_name LIKE ? OR a.serial_number LIKE ? OR a.model LIKE ? OR c.name LIKE ?)
    `;

    const params = [searchParam, searchParam, searchParam, searchParam];

    if (category_id) {
      baseQuery += ` AND a.category_id = ?`;
      params.push(category_id);
    }

    // Count query (without pagination)
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM assets a JOIN categories c ON a.category_id = c.id
       WHERE (a.asset_name LIKE ? OR a.serial_number LIKE ? OR a.model LIKE ? OR c.name LIKE ?)
       ${category_id ? 'AND a.category_id = ?' : ''}`,
      category_id ? [searchParam, searchParam, searchParam, searchParam, category_id] : [searchParam, searchParam, searchParam, searchParam]
    );

    baseQuery += ` ORDER BY a.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), offset);

    const [rows] = await pool.query(baseQuery, params);

    // Normalize status
    let assets = rows.map(a => ({
      ...a,
      current_status: a.current_status || 'in_stock',
    }));

    // Apply status filter in memory if needed
    if (status && status !== 'all') {
      assets = assets.filter(a => a.current_status === status);
    }

    res.json({
      success: true,
      data: assets,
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

// GET /api/assets/:id
const getAssetById = async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT a.*, c.name AS category_name,
        (SELECT ae.event_type FROM asset_events ae WHERE ae.asset_id = a.id ORDER BY ae.timestamp DESC LIMIT 1) AS current_status,
        (SELECT e.name FROM asset_events ae JOIN employees e ON ae.employee_id = e.id WHERE ae.asset_id = a.id AND ae.event_type = 'allocated' ORDER BY ae.timestamp DESC LIMIT 1) AS allocated_to
      FROM assets a
      JOIN categories c ON a.category_id = c.id
      WHERE a.id = ?
    `, [req.params.id]);

    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Asset not found.' });

    const asset = { ...rows[0], current_status: rows[0].current_status || 'in_stock' };
    res.json({ success: true, data: asset });
  } catch (err) {
    next(err);
  }
};

// POST /api/assets
const createAsset = async (req, res, next) => {
  try {
    const { asset_name, serial_number, model, category_id, purchase_date, location } = req.body;

    const [result] = await pool.query(
      `INSERT INTO assets (asset_name, serial_number, model, category_id, purchase_date, location) VALUES (?,?,?,?,?,?)`,
      [asset_name, serial_number, model || null, category_id, purchase_date || null, location || null]
    );

    // Record initial "added" event
    await pool.query(
      `INSERT INTO asset_events (asset_id, event_type, notes) VALUES (?, 'added', ?)`,
      [result.insertId, 'Asset added to inventory']
    );

    res.status(201).json({ success: true, message: 'Asset created successfully.', assetId: result.insertId });
  } catch (err) {
    next(err);
  }
};

// PUT /api/assets/:id
const updateAsset = async (req, res, next) => {
  try {
    const { asset_name, serial_number, model, category_id, purchase_date, location } = req.body;

    const [existing] = await pool.query('SELECT id FROM assets WHERE id = ?', [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ success: false, message: 'Asset not found.' });

    await pool.query(
      `UPDATE assets SET asset_name=?, serial_number=?, model=?, category_id=?, purchase_date=?, location=?, updated_at=NOW() WHERE id=?`,
      [asset_name, serial_number, model || null, category_id, purchase_date || null, location || null, req.params.id]
    );

    res.json({ success: true, message: 'Asset updated successfully.' });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/assets/:id
const deleteAsset = async (req, res, next) => {
  try {
    const [existing] = await pool.query('SELECT id FROM assets WHERE id = ?', [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ success: false, message: 'Asset not found.' });

    // Check if currently allocated
    const [latestEvent] = await pool.query(
      `SELECT event_type FROM asset_events WHERE asset_id = ? ORDER BY timestamp DESC LIMIT 1`,
      [req.params.id]
    );
    if (latestEvent.length > 0 && latestEvent[0].event_type === 'allocated') {
      return res.status(400).json({ success: false, message: 'Cannot delete an allocated asset. Please return it first.' });
    }

    await pool.query('DELETE FROM assets WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Asset deleted successfully.' });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAssets, getAssetById, createAsset, updateAsset, deleteAsset };
