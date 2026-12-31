import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  IndianRupee,
  LogOut,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Wallet
} from "lucide-react";
import {
  clearSession,
  createTransaction,
  deleteTransaction,
  fetchSummary,
  fetchTransactions,
  getSession,
  login,
  register,
  saveSession
} from "./api.js";

const expenseCategories = ["Food", "Transport", "Shopping", "Bills", "Health", "Education", "Travel", "Other"];
const incomeCategories = ["Salary", "Business", "Freelance", "Gift", "Investment", "Other"];

const initialRecord = {
  description: "",
  amount: "",
  type: "expense",
  category: "Food",
  date: new Date().toISOString().slice(0, 10)
};

export default function App() {
  const [session, setSession] = useState(() => getSession());
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [record, setRecord] = useState(initialRecord);
  const [filters, setFilters] = useState({ search: "", type: "all", category: "all" });
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [summary, setSummary] = useState({ balance: 0, income: 0, expenses: 0 });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const availableCategories = record.type === "income" ? incomeCategories : expenseCategories;
  const filterCategories = useMemo(() => Array.from(new Set([...expenseCategories, ...incomeCategories, ...categories])), [categories]);

  useEffect(() => {
    if (!session) return;
    refreshData();
  }, [session, filters]);

  function showMessage(text) {
    setMessage(text);
    window.clearTimeout(showMessage.timer);
    showMessage.timer = window.setTimeout(() => setMessage(""), 2800);
  }

  async function refreshData() {
    setLoading(true);
    try {
      const [transactionData, summaryData] = await Promise.all([
        fetchTransactions(filters),
        fetchSummary()
      ]);
      setTransactions(transactionData.transactions);
      setCategories(transactionData.categories);
      setSummary(summaryData);
    } catch (error) {
      showMessage(error.message || "Could not load records.");
    } finally {
      setLoading(false);
    }
  }

  async function handleAuth(event) {
    event.preventDefault();
    try {
      const payload = authMode === "signup" ? await register(authForm) : await login(authForm);
      saveSession(payload);
      setSession(payload);
      setAuthForm({ name: "", email: "", password: "" });
      showMessage(authMode === "signup" ? "Account created." : "Welcome back.");
    } catch (error) {
      showMessage(error.message);
    }
  }

  async function handleAddRecord(event) {
    event.preventDefault();
    try {
      await createTransaction(record);
      setRecord({ ...initialRecord, type: record.type, category: record.type === "income" ? "Salary" : "Food" });
      await refreshData();
      showMessage("Record saved to MySQL.");
    } catch (error) {
      showMessage(error.message);
    }
  }

  async function handleDelete(id) {
    try {
      await deleteTransaction(id);
      await refreshData();
      showMessage("Record deleted.");
    } catch (error) {
      showMessage(error.message);
    }
  }

  function handleTypeChange(type) {
    setRecord({
      ...record,
      type,
      category: type === "income" ? "Salary" : "Food"
    });
  }

  function signOut() {
    clearSession();
    setSession(null);
    setTransactions([]);
    setSummary({ balance: 0, income: 0, expenses: 0 });
  }

  if (!session) {
    return (
      <main className="authPage">
        <section className="authPanel">
          <div className="brandRow">
            <span className="brandIcon"><Wallet size={32} /></span>
            <div>
              <p className="eyebrow">MySQL connected tracker</p>
              <h1>Expense Tracker</h1>
            </div>
          </div>

          <form className="authForm" onSubmit={handleAuth}>
            {authMode === "signup" && (
              <label>
                Full name
                <input value={authForm.name} onChange={(event) => setAuthForm({ ...authForm, name: event.target.value })} placeholder="Your name" required />
              </label>
            )}
            <label>
              Email
              <input type="email" value={authForm.email} onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })} placeholder="you@example.com" required />
            </label>
            <label>
              Password
              <input type="password" minLength={6} value={authForm.password} onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })} placeholder="Minimum 6 characters" required />
            </label>
            <button className="primaryButton" type="submit">
              {authMode === "login" ? <Wallet size={18} /> : <UserPlus size={18} />}
              {authMode === "login" ? "Login" : "Sign Up"}
            </button>
          </form>

          <button className="textButton" type="button" onClick={() => setAuthMode(authMode === "login" ? "signup" : "login")}>
            {authMode === "login" ? "Create a new account" : "Already have an account? Login"}
          </button>
        </section>
        {message && <Toast text={message} />}
      </main>
    );
  }

  return (
    <main className="page">
      <div className="shell">
        <header className="topbar">
          <div>
            <p className="eyebrow">Connected to MySQL Database</p>
            <h1>Expense Tracker</h1>
            <span>Signed in as {session.user.name}</span>
          </div>
          <button className="iconTextButton" type="button" onClick={signOut}>
            <LogOut size={18} />
            Logout
          </button>
        </header>

        <section className="metricGrid">
          <Metric className="balance" icon={<IndianRupee />} label="Balance" value={currency(summary.balance)} />
          <Metric className="income" icon={<ArrowUpCircle />} label="Income" value={currency(summary.income)} />
          <Metric className="expense" icon={<ArrowDownCircle />} label="Expenses" value={currency(summary.expenses)} />
        </section>

        <section className="panel formPanel">
          <h2><Plus size={20} /> Add New Record</h2>
          <form className="recordForm" onSubmit={handleAddRecord}>
            <label className="wide">
              Description
              <input value={record.description} onChange={(event) => setRecord({ ...record, description: event.target.value })} placeholder="e.g. Grocery shopping" required />
            </label>
            <label>
              Amount
              <input type="number" min="1" step="0.01" value={record.amount} onChange={(event) => setRecord({ ...record, amount: event.target.value })} placeholder="0.00" required />
            </label>
            <label>
              Type
              <select value={record.type} onChange={(event) => handleTypeChange(event.target.value)}>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </label>
            <label>
              Category
              <select value={record.category} onChange={(event) => setRecord({ ...record, category: event.target.value })}>
                {availableCategories.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input type="date" value={record.date} onChange={(event) => setRecord({ ...record, date: event.target.value })} required />
            </label>
            <button className="primaryButton wide" type="submit">Add Record</button>
          </form>
        </section>

        <section className="filterBar">
          <label className="searchLabel">
            <Search size={18} />
            <input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Search records..." />
          </label>
          <select value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })}>
            <option value="all">All Types</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
          </select>
          <select value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}>
            <option value="all">All Categories</option>
            {filterCategories.map((category) => (
              <option key={category} value={category}>{category}</option>
            ))}
          </select>
        </section>

        <section className="panel recordsPanel">
          <div className="panelHeader">
            <h2>Records</h2>
            <span>{loading ? "Loading..." : `${transactions.length} saved`}</span>
          </div>
          {transactions.length ? (
            <div className="recordList">
              {transactions.map((item) => (
                <article className={`recordItem ${item.type}`} key={item.id}>
                  <div>
                    <strong>{item.description}</strong>
                    <span>{item.category} • {formatDate(item.date)}</span>
                  </div>
                  <div className="recordAmount">
                    <strong>{item.type === "income" ? "+" : "-"}{currency(item.amount)}</strong>
                    <button className="iconButton" type="button" onClick={() => handleDelete(item.id)} aria-label={`Delete ${item.description}`}>
                      <Trash2 size={17} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="emptyState">
              <Wallet size={42} />
              <p>No records found. Add your first income or expense entry.</p>
            </div>
          )}
        </section>
      </div>
      {message && <Toast text={message} />}
    </main>
  );
}

function Metric({ className, icon, label, value }) {
  return (
    <article className={`metric ${className}`}>
      <span className="metricIcon">{icon}</span>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function Toast({ text }) {
  return <div className="toast">{text}</div>;
}

function currency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}
