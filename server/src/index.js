import "./config/env.js";
import bcrypt from "bcryptjs";
import cors from "cors";
import express from "express";
import jwt from "jsonwebtoken";
import { initializeDatabase, pool } from "./config/db.js";

const app = express();
const port = process.env.PORT || 5000;
const jwtSecret = process.env.JWT_SECRET || "dev-secret";
const clientOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173,http://localhost:5174")
  .split(",")
  .map((origin) => origin.trim());

app.use(cors({ origin: clientOrigins }));
app.use(express.json());

app.get("/api/health", asyncHandler(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", app: "expense-tracker", database: "mysql" });
}));

app.post("/api/auth/register", asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
    return res.status(400).json({ message: "Name, email, and a 6 character password are required." });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const [existing] = await pool.query("SELECT id FROM users WHERE email = ?", [normalizedEmail]);

  if (existing.length) {
    return res.status(409).json({ message: "An account already exists for this email." });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const [result] = await pool.query(
    "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
    [name.trim(), normalizedEmail, passwordHash]
  );

  const user = { id: result.insertId, name: name.trim(), email: normalizedEmail };
  res.status(201).json({ user, token: signToken(user) });
}));

app.post("/api/auth/login", asyncHandler(async (req, res) => {
  const normalizedEmail = String(req.body.email || "").trim().toLowerCase();
  const [rows] = await pool.query(
    "SELECT id, name, email, password_hash FROM users WHERE email = ?",
    [normalizedEmail]
  );
  const user = rows[0];

  if (!user || !(await bcrypt.compare(req.body.password || "", user.password_hash))) {
    return res.status(401).json({ message: "Invalid email or password." });
  }

  delete user.password_hash;
  res.json({ user, token: signToken(user) });
}));

app.get("/api/transactions", requireAuth, asyncHandler(async (req, res) => {
  const { search = "", type = "all", category = "all" } = req.query;
  const params = [req.user.id];
  const conditions = ["user_id = ?"];

  if (type !== "all") {
    conditions.push("type = ?");
    params.push(type);
  }

  if (category !== "all") {
    conditions.push("category = ?");
    params.push(category);
  }

  if (search.trim()) {
    conditions.push("(description LIKE ? OR category LIKE ?)");
    params.push(`%${search.trim()}%`, `%${search.trim()}%`);
  }

  const [transactions] = await pool.query(
    `SELECT
      id,
      description,
      CAST(amount AS DECIMAL(12, 2)) AS amount,
      type,
      category,
      DATE_FORMAT(transaction_date, '%Y-%m-%d') AS date,
      created_at
    FROM transactions
    WHERE ${conditions.join(" AND ")}
    ORDER BY transaction_date DESC, created_at DESC`,
    params
  );

  const [categories] = await pool.query(
    "SELECT DISTINCT category FROM transactions WHERE user_id = ? ORDER BY category",
    [req.user.id]
  );

  res.json({
    transactions: transactions.map(normalizeTransaction),
    categories: categories.map((row) => row.category)
  });
}));

app.get("/api/transactions/summary", requireAuth, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expenses
    FROM transactions
    WHERE user_id = ?`,
    [req.user.id]
  );

  const income = Number(rows[0].income || 0);
  const expenses = Number(rows[0].expenses || 0);

  res.json({
    income,
    expenses,
    balance: income - expenses
  });
}));

app.post("/api/transactions", requireAuth, asyncHandler(async (req, res) => {
  const { description, amount, type, category, date } = req.body;
  const numericAmount = Number(amount);

  if (!description?.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0 || !["income", "expense"].includes(type) || !category?.trim() || !date) {
    return res.status(400).json({ message: "Description, positive amount, type, category, and date are required." });
  }

  const [result] = await pool.query(
    `INSERT INTO transactions (user_id, description, amount, type, category, transaction_date)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [req.user.id, description.trim(), numericAmount, type, category.trim(), date]
  );

  const [rows] = await pool.query(
    `SELECT id, description, amount, type, category, DATE_FORMAT(transaction_date, '%Y-%m-%d') AS date, created_at
     FROM transactions
     WHERE id = ? AND user_id = ?`,
    [result.insertId, req.user.id]
  );

  res.status(201).json({ transaction: normalizeTransaction(rows[0]) });
}));

app.delete("/api/transactions/:id", requireAuth, asyncHandler(async (req, res) => {
  const [result] = await pool.query(
    "DELETE FROM transactions WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id]
  );

  if (!result.affectedRows) {
    return res.status(404).json({ message: "Record not found." });
  }

  res.json({ message: "Record deleted." });
}));

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ message: "Server error. Check MySQL connection and server logs." });
});

initializeDatabase()
  .then(() => {
    app.listen(port, () => {
      console.log(`Expense Tracker API running on http://localhost:${port}`);
      console.log(`Connected to MySQL database: ${process.env.DB_NAME || "expense_tracker"}`);
    });
  })
  .catch((error) => {
    console.error("Could not start server because MySQL setup failed.");
    if (error.code === "ER_ACCESS_DENIED_ERROR") {
      console.error("Create server/.env and set DB_USER and DB_PASSWORD to your local MySQL credentials.");
    }
    console.error(error.message);
    process.exit(1);
  });

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      name: user.name,
      email: user.email
    },
    jwtSecret,
    { expiresIn: "7d" }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return res.status(401).json({ message: "Authentication required." });

  try {
    req.user = jwt.verify(token, jwtSecret);
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired session." });
  }
}

function normalizeTransaction(transaction) {
  return {
    ...transaction,
    amount: Number(transaction.amount)
  };
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
