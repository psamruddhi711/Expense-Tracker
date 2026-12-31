# Expense Tracker

A full-stack expense tracker web application built with React, HTML, CSS, Node.js, Express.js, and MySQL.

## Features

- User sign up and login with JWT authentication
- Passwords stored securely with bcrypt hashing
- MySQL tables for users and income/expense records
- Add, search, filter, and delete transactions
- Dashboard totals for balance, income, and expenses
- Data is stored per logged-in user

## Project Structure

```text
expense-tracker/
  client/   React + CSS frontend
  server/   Node + Express + MySQL backend
```

## MySQL Setup

Run this SQL file in MySQL:

```bash
mysql -u root -p < server/database.sql
```

Create `server/.env`:

```env
PORT=5000
CLIENT_ORIGIN=http://localhost:5173,http://localhost:5174
JWT_SECRET=change-this-secret

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=expense_tracker
```

The server also creates the database tables automatically when it starts.

## Run Locally

Install dependencies:

```bash
npm run install:all
```

Start frontend and backend:

```bash
npm run dev
```

Open the frontend:

```text
http://localhost:5173
```

Backend health check:

```text
http://localhost:5000/api/health
```

If PowerShell blocks npm scripts, use `npm.cmd` instead of `npm`.
