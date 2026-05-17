const { pool } = require('../config/database');

const getEmployees = async (req, res, next) => {
  try {
    const { search = '' } = req.query;
    const searchParam = `%${search}%`;
    const [rows] = await pool.query(
      `SELECT * FROM employees WHERE name LIKE ? OR email LIKE ? OR department LIKE ? ORDER BY name ASC`,
      [searchParam, searchParam, searchParam]
    );
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

const getEmployeeById = async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM employees WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Employee not found.' });
    res.json({ success: true, data: rows[0] });
  } catch (err) { next(err); }
};

const createEmployee = async (req, res, next) => {
  try {
    const { name, email, department } = req.body;
    const [result] = await pool.query(
      'INSERT INTO employees (name, email, department) VALUES (?,?,?)',
      [name, email, department]
    );
    res.status(201).json({ success: true, message: 'Employee created.', employeeId: result.insertId });
  } catch (err) { next(err); }
};

const updateEmployee = async (req, res, next) => {
  try {
    const { name, email, department } = req.body;
    const [existing] = await pool.query('SELECT id FROM employees WHERE id = ?', [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ success: false, message: 'Employee not found.' });
    await pool.query('UPDATE employees SET name=?, email=?, department=? WHERE id=?', [name, email, department, req.params.id]);
    res.json({ success: true, message: 'Employee updated.' });
  } catch (err) { next(err); }
};

const deleteEmployee = async (req, res, next) => {
  try {
    const [existing] = await pool.query('SELECT id FROM employees WHERE id = ?', [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ success: false, message: 'Employee not found.' });
    await pool.query('DELETE FROM employees WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Employee deleted.' });
  } catch (err) { next(err); }
};

module.exports = { getEmployees, getEmployeeById, createEmployee, updateEmployee, deleteEmployee };
