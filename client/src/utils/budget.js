export const CATEGORIES = ['Food', 'Transport', 'Utilities', 'Supplies', 'Other'];

export const INITIAL_BUDGET = 1500;

export const SAMPLE_EXPENSES = [
  { id: '1', title: 'Groceries', amount: 85, quantity: 1, category: 'Food' },
  { id: '2', title: 'Metro Pass', amount: 45, quantity: 2, category: 'Transport' },
  { id: '3', title: 'Internet Bill', amount: 60, quantity: 1, category: 'Utilities' },
  { id: '4', title: 'Notebooks', amount: 12, quantity: 3, category: 'Supplies' },
  { id: '5', title: 'Coffee Beans', amount: 18, quantity: 2, category: 'Food' },
];

/**
 * Sum total spend across all expenses, accounting for quantity.
 */
export function calculateTotal(expenses) {
  return expenses.reduce((sum, item) => {
    const amount = Number(item.amount) || 0;
    const quantity = Number(item.quantity ?? 1) || 0;
    return sum + amount * quantity;
  }, 0);
}

/**
 * Compute remaining budget after subtracting total spend.
 */
export function calculateRemaining(budget, expenses) {
  return (Number(budget) || 0) - calculateTotal(expenses);
}

/**
 * Count total items across all expense rows.
 */
export function calculateItemCount(expenses) {
  return expenses.reduce((count, item) => count + (Number(item.quantity ?? 1) || 0), 0);
}

/**
 * Filter expenses by category and case-insensitive title query.
 */
export function filterExpenses(expenses, { category = 'All', query = '' } = {}) {
  const normalizedQuery = query.trim().toLowerCase();

  return expenses.filter((item) => {
    const matchesCategory = category === 'All' || item.category === category;
    const matchesQuery =
      normalizedQuery === '' || item.title.toLowerCase().includes(normalizedQuery);
    return matchesCategory && matchesQuery;
  });
}
