require('dotenv').config();

const { pool } = require('../config/database');

const createTables = async () => {
  const conn = await pool.getConnection();
  try {
    // Foreign key checks off during migration
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');

    /* ── USERS ─────────────────────────────────── */
    await conn.query(`
      CREATE TABLE IF NOT EXISTS users (
        id          INT PRIMARY KEY AUTO_INCREMENT,
        email       VARCHAR(255) UNIQUE NOT NULL,
        password    VARCHAR(255) NOT NULL,
        role        VARCHAR(50)  DEFAULT 'admin',
        created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ users table ready');

    /* ── CATEGORIES ────────────────────────────── */
    await conn.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id          INT PRIMARY KEY AUTO_INCREMENT,
        name        VARCHAR(255) UNIQUE NOT NULL,
        created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ categories table ready');

    /* ── EMPLOYEES ─────────────────────────────── */
    await conn.query(`
      CREATE TABLE IF NOT EXISTS employees (
        id          INT PRIMARY KEY AUTO_INCREMENT,
        name        VARCHAR(255) NOT NULL,
        email       VARCHAR(255) UNIQUE NOT NULL,
        department  VARCHAR(255),
        phone       VARCHAR(50),
        created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ employees table ready');

    /* ── ASSETS ────────────────────────────────── */
    await conn.query(`
      CREATE TABLE IF NOT EXISTS assets (
        id            INT PRIMARY KEY AUTO_INCREMENT,
        asset_name    VARCHAR(255) NOT NULL,
        serial_number VARCHAR(255) UNIQUE NOT NULL,
        model         VARCHAR(255),
        category_id   INT,
        purchase_date DATE,
        location      VARCHAR(255),
        created_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        updated_at    DATETIME     NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
      )
    `);
    console.log('✅ assets table ready');

    /* ── ASSET EVENTS ──────────────────────────── */
    /*
      event_type values: 'added' | 'allocated' | 'returned' | 'damaged' | 'repaired'
      employee_id is nullable (for non-allocation events like 'added')
      assigned_by references the admin who performed the action
    */
    await conn.query(`
      CREATE TABLE IF NOT EXISTS asset_events (
        id          INT PRIMARY KEY AUTO_INCREMENT,
        asset_id    INT  NOT NULL,
        event_type  VARCHAR(50)  NOT NULL DEFAULT 'added',
        employee_id INT          NULL,
        assigned_by INT          NULL,
        notes       TEXT,
        timestamp   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (asset_id)    REFERENCES assets(id)    ON DELETE CASCADE,
        FOREIGN KEY (employee_id) REFERENCES employees(id)  ON DELETE SET NULL,
        FOREIGN KEY (assigned_by) REFERENCES users(id)      ON DELETE SET NULL
      )
    `);
    console.log('✅ asset_events table ready');

    /* ── DAMAGE REPORTS ────────────────────────── */
    await conn.query(`
      CREATE TABLE IF NOT EXISTS damage_reports (
        id            INT PRIMARY KEY AUTO_INCREMENT,
        asset_id      INT NOT NULL,
        event_id      INT NULL,
        employee_id   INT NULL,
        reported_by   INT NULL,
        severity      VARCHAR(50)  DEFAULT 'medium',
        description   TEXT,
        photo_url     VARCHAR(500),
        status        VARCHAR(50)  DEFAULT 'open',
        created_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (asset_id)    REFERENCES assets(id)       ON DELETE CASCADE,
        FOREIGN KEY (event_id)    REFERENCES asset_events(id) ON DELETE SET NULL,
        FOREIGN KEY (employee_id) REFERENCES employees(id)    ON DELETE SET NULL,
        FOREIGN KEY (reported_by) REFERENCES users(id)        ON DELETE SET NULL
      )
    `);
    console.log('✅ damage_reports table ready');

    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('\n🎉 All tables created/verified successfully!');

  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    throw error;
  } finally {
    conn.release();
    process.exit(0);
  }
};

createTables();