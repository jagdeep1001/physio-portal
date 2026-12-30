import { todayStr } from '../../lib/displayDate';
import type { ClinicExpense, ExpenseCategory, ExpenseRecurrence } from '../../types';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['Rent', 'Electricity', 'Cleaning', 'Salaries', 'Maintenance', 'Other'];

export const EXPENSE_RECURRENCES: ExpenseRecurrence[] = ['one-time', 'monthly', 'annual'];

export const emptyExpense = (clinicId: string): Omit<ClinicExpense, 'id'> => ({
  clinicId, category: 'Maintenance', amount: 0, date: todayStr, recurrence: 'one-time', notes: '',
});
