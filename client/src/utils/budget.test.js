import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_EXPENSES,
  calculateTotal,
  calculateRemaining,
  calculateItemCount,
  filterExpenses,
} from './budget.js';

describe('budget helpers', () => {
  it('calculates total spend including quantity', () => {
    const items = [
      { title: 'Pen', amount: 5, quantity: 3 },
      { title: 'Book', amount: 20, quantity: 1 },
    ];
    assert.equal(calculateTotal(items), 35);
    assert.equal(calculateTotal(SAMPLE_EXPENSES), 307);
  });

  it('calculates remaining budget', () => {
    assert.equal(calculateRemaining(1000, [{ amount: 250, quantity: 2 }]), 500);
    assert.equal(calculateRemaining(200, [{ amount: 150, quantity: 2 }]), -100);
  });

  it('counts total items using quantity', () => {
    assert.equal(calculateItemCount(SAMPLE_EXPENSES), 9);
    assert.equal(calculateItemCount([]), 0);
  });

  it('filters expenses by category and search query', () => {
    const food = filterExpenses(SAMPLE_EXPENSES, { category: 'Food' });
    assert.equal(food.length, 2);

    const coffee = filterExpenses(SAMPLE_EXPENSES, { category: 'Food', query: 'coffee' });
    assert.equal(coffee.length, 1);
    assert.equal(coffee[0].title, 'Coffee Beans');

    const all = filterExpenses(SAMPLE_EXPENSES, { category: 'All', query: '' });
    assert.equal(all.length, 5);
  });
});
