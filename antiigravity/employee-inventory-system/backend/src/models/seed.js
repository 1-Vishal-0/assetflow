require('dotenv').config();

const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');

const seedData = async () => {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    /* ── Admin User ─────────────────────────────── */
    const hashedPassword = await bcrypt.hash('admin123', 10);
    await connection.query(`
      INSERT IGNORE INTO users (email, password, role)
      VALUES (?, ?, 'admin')
    `, ['admin@company.com', hashedPassword]);
    console.log('✅ Admin user seeded (admin@company.com / admin123)');

    /* ── Categories ─────────────────────────────── */
    const categories = ['Laptop', 'Monitor', 'Keyboard', 'Mouse', 'Phone', 'Tablet', 'Headset', 'Docking Station'];
    for (const name of categories) {
      await connection.query(`INSERT IGNORE INTO categories (name) VALUES (?)`, [name]);
    }
    console.log('✅ Categories seeded');

    /* ── Employees ───────────────────────────────── */
    const employees = [
      ['Alice Johnson',  'alice@company.com',   'Engineering'],
      ['Bob Smith',      'bob@company.com',      'Design'],
      ['Charlie Brown',  'charlie@company.com',  'HR'],
      ['Diana Prince',   'diana@company.com',    'Marketing'],
      ['Ethan Hunt',     'ethan@company.com',    'Engineering'],
    ];
    for (const [name, email, department] of employees) {
      await connection.query(
        `INSERT IGNORE INTO employees (name, email, department) VALUES (?,?,?)`,
        [name, email, department]
      );
    }
    console.log('✅ Employees seeded');

    /* ── Assets ──────────────────────────────────── */
    const assets = [
      { asset_name: 'Dell Latitude 5420',     serial_number: 'DL-5420-001', model: 'Latitude 5420',    category_id: 1, location: 'Bangalore Office', purchase_date: '2025-01-10' },
      { asset_name: 'LG UltraWide 34"',       serial_number: 'LG-34-001',   model: 'UltraWide 34WN80C',category_id: 2, location: 'Bangalore Office', purchase_date: '2025-02-15' },
      { asset_name: 'Logitech MX Keys',       serial_number: 'LG-MXKEYS-01',model: 'MX Keys',          category_id: 3, location: 'Bangalore Office', purchase_date: '2025-01-20' },
      { asset_name: 'Logitech MX Master 3',   serial_number: 'LG-MX3-001',  model: 'MX Master 3',      category_id: 4, location: 'Bangalore Office', purchase_date: '2025-01-20' },
      { asset_name: 'iPhone 15 Pro',          serial_number: 'IPHONE-15-001',model: 'iPhone 15 Pro',    category_id: 5, location: 'Bangalore Office', purchase_date: '2025-03-01' },
      { asset_name: 'MacBook Pro 14"',        serial_number: 'MBP-14-001',  model: 'MacBook Pro M3',   category_id: 1, location: 'Mumbai Office',     purchase_date: '2025-03-10' },
    ];

    for (const asset of assets) {
      const [result] = await connection.query(`
        INSERT IGNORE INTO assets (asset_name, serial_number, model, category_id, purchase_date, location)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [asset.asset_name, asset.serial_number, asset.model, asset.category_id, asset.purchase_date, asset.location]);

      // Only insert event if this was a new insert
      if (result.affectedRows > 0) {
        await connection.query(`
          INSERT INTO asset_events (asset_id, event_type, notes)
          VALUES (LAST_INSERT_ID(), 'added', 'Asset added to inventory during initial setup')
        `);
      }
    }
    console.log('✅ Assets seeded with initial events');

    await connection.commit();
    console.log('\n🎉 Database seeded successfully!');
    console.log('   Login: admin@company.com / admin123');

  } catch (err) {
    await connection.rollback();
    console.error('❌ Seeding failed:', err.message);
    throw err;
  } finally {
    connection.release();
    process.exit(0);
  }
};

seedData();