import { useEffect, useState } from 'react';
import {
  CATEGORIES,
  INITIAL_BUDGET,
  SAMPLE_EXPENSES,
  calculateTotal,
  calculateRemaining,
  calculateItemCount,
  filterExpenses,
} from './utils/budget.js';
import { capturePageScreenshot } from './utils/screenshot.js';
import BugReportModal from './components/BugReportModal.jsx';
import ReportStatusBar from './components/ReportStatusBar.jsx';
import './App.css';

const STORAGE_KEY = 'self-healing-budget-state';

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.budget === 'number' &&
      Number.isFinite(parsed.budget) &&
      Array.isArray(parsed?.expenses)
    ) {
      return parsed;
    }
  } catch {
    // Fallback to defaults if localStorage is unavailable or corrupted
  }
  return null;
}

export default function App() {
  const saved = loadSavedState();
  const [budget, setBudget] = useState(saved?.budget ?? INITIAL_BUDGET);
  const [expenses, setExpenses] = useState(saved?.expenses ?? SAMPLE_EXPENSES);

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [category, setCategory] = useState(CATEGORIES[0]);

  const [filterCategory, setFilterCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [capturing, setCapturing] = useState(false);
  const [screenshotUrl, setScreenshotUrl] = useState(null);
  const [reportRefreshToken, setReportRefreshToken] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ budget, expenses }));
    } catch {
      // Ignore storage quota errors
    }
  }, [budget, expenses]);

  function handleResetSampleData() {
    setBudget(INITIAL_BUDGET);
    setExpenses(SAMPLE_EXPENSES);
    setFilterCategory('All');
    setSearchQuery('');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  const filteredExpenses = filterExpenses(expenses, {
    category: filterCategory,
    query: searchQuery,
  });

  const totalSpend = calculateTotal(filteredExpenses);
  const remainingBudget = calculateRemaining(budget, expenses);
  const itemCount = calculateItemCount(filteredExpenses);

  function handleAddExpense(e) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const parsedAmount = Number(amount);
    const parsedQty = Number(quantity);

    if (!trimmedTitle || parsedAmount <= 0 || parsedQty <= 0) {
      return;
    }

    setExpenses((prev) => [
      {
        id: String(Date.now()),
        title: trimmedTitle,
        amount: parsedAmount,
        quantity: parsedQty,
        category,
      },
      ...prev,
    ]);

    setTitle('');
    setAmount('');
    setQuantity('1');
  }

  function handleDelete(id) {
    setExpenses((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleOpenBugReport() {
    setCapturing(true);
    try {
      const pngDataUrl = await capturePageScreenshot();
      setScreenshotUrl(pngDataUrl);
    } finally {
      setCapturing(false);
    }
  }

  function handleReportSubmitted() {
    setScreenshotUrl(null);
    setReportRefreshToken((n) => n + 1);
  }

  return (
    <div className="app">
      <header className="header">
        <h1>Expense &amp; Budget Calculator</h1>
        <div className="header-actions">
          <label className="budget-input">
            <span>Monthly Budget ($)</span>
            <input
              type="number"
              min="0"
              step="1"
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value) || 0)}
            />
          </label>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleResetSampleData}
          >
            Reset Sample Data
          </button>
          <button
            type="button"
            className="btn btn-report"
            onClick={handleOpenBugReport}
            disabled={capturing}
          >
            {capturing ? 'Capturing...' : 'Report a bug'}
          </button>
        </div>
      </header>

      <div className="main-layout">
        <div className="main-left">
          <section className="summary-grid" aria-label="Budget summary">
            <div className="card">
              <div className="card-label">Total Spend</div>
              <div className="card-value">${totalSpend.toFixed(2)}</div>
            </div>
            <div className="card">
              <div className="card-label">Remaining Budget</div>
              <div className={`card-value ${remainingBudget < 0 ? 'over-budget' : ''}`}>
                ${remainingBudget.toFixed(2)}
              </div>
            </div>
            <div className="card">
              <div className="card-label">Item Count</div>
              <div className="card-value">{itemCount}</div>
            </div>
          </section>

          <section className="panel">
            <h2>Add Expense</h2>
            <form className="expense-form" onSubmit={handleAddExpense}>
              <input
                type="text"
                placeholder="Title (e.g. Lunch)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <input
                type="number"
                min="0.01"
                step="0.01"
                placeholder="Amount ($)"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
              <input
                type="number"
                min="1"
                step="1"
                placeholder="Qty"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn">
                Add
              </button>
            </form>
          </section>

          <section className="panel expenses-panel">
            <h2>Expenses</h2>
            <div className="filters">
              <input
                type="search"
                placeholder="Search expenses..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
              >
                <option value="All">All Categories</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {filteredExpenses.length === 0 ? (
              <div className="empty-state">No expenses match your filter.</div>
            ) : (
              <div className="expense-table-wrap">
                <table className="expense-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Unit ($)</th>
                      <th>Qty</th>
                      <th>Subtotal ($)</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredExpenses.map((item) => (
                      <tr key={item.id}>
                        <td>{item.title}</td>
                        <td>{item.category}</td>
                        <td>${Number(item.amount).toFixed(2)}</td>
                        <td>{item.quantity}</td>
                        <td>${((Number(item.amount) || 0) * (Number(item.quantity ?? 1) || 0)).toFixed(2)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn-danger"
                            onClick={() => handleDelete(item.id)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside className="main-right">
          <ReportStatusBar
            refreshToken={reportRefreshToken}
            isModalOpen={Boolean(screenshotUrl)}
          />
        </aside>
      </div>

      {screenshotUrl && (
        <BugReportModal
          screenshotUrl={screenshotUrl}
          onClose={() => setScreenshotUrl(null)}
          onSubmitted={handleReportSubmitted}
        />
      )}
    </div>
  );
}
