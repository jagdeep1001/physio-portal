import { EmptyState } from '../../../components/ui/EmptyState';
import { PanelTitle } from '../../../components/ui/PanelTitle';
import { formatCurrency } from '../../../lib/formatting';
import type { Clinic, ExpenseCategory } from '../../../types';

export function DashboardExpenseCharts({ thisMonth, expensesByCategory, maxExpenseCategory, clinicFilter, clinicExpenses, maxClinicExpense }: {
  thisMonth: string;
  expensesByCategory: { cat: ExpenseCategory; total: number; }[];
  maxExpenseCategory: number;
  clinicFilter: string;
  clinicExpenses: { clinic: Clinic; amount: number; }[];
  maxClinicExpense: number;
}) {
  return (
    <section className="dash-expenses-charts-row">
      <div className="panel">
        <PanelTitle title="Expenses by category" subtitle={`This month · ${thisMonth}`} />
        {expensesByCategory.length === 0 ? (
          <EmptyState message="No expenses recorded this month" />
        ) : (
          <div className="horiz-bars">
            {expensesByCategory.map(({ cat, total }) => (
              <div key={cat} className="horiz-bar-row">
                <span className="horiz-bar-label">{cat}</span>
                <div className="horiz-bar-track">
                  <div
                    className="horiz-bar-fill expense"
                    style={{ width: `${maxExpenseCategory > 0 ? (total / maxExpenseCategory) * 100 : 0}%` }}
                  />
                </div>
                <div className="horiz-bar-meta">
                  <span className="revenue-badge expense">{formatCurrency(total)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {clinicFilter === 'all' && (
        <div className="panel">
          <PanelTitle title="Expenses by clinic" subtitle={`This month · ${thisMonth}`} />
          {clinicExpenses.every((c) => c.amount === 0) ? (
            <EmptyState message="No expenses recorded this month" />
          ) : (
            <div className="horiz-bars">
              {clinicExpenses.filter((c) => c.amount > 0).map(({ clinic, amount }) => (
                <div key={clinic.id} className="horiz-bar-row">
                  <span className="horiz-bar-label">{clinic.name}</span>
                  <div className="horiz-bar-track">
                    <div
                      className="horiz-bar-fill expense"
                      style={{ width: `${maxClinicExpense > 0 ? (amount / maxClinicExpense) * 100 : 0}%` }}
                    />
                  </div>
                  <div className="horiz-bar-meta">
                    <span className="revenue-badge expense">{formatCurrency(amount)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
