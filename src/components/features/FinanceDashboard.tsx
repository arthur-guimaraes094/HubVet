'use client';

import { useId, useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { updateInvoiceStatus } from '@/app/financeiro/actions';
import { formatBrazilDate, getBrazilDateString } from '@/core/utils/timezone';

type InvoiceStatus = 'pending' | 'paid' | 'cancelled';

type PeriodFilter = 'this_month' | 'last_3_months' | 'all';

type Invoice = {
  id: string;
  totalAmount: number;
  status: InvoiceStatus;
  createdAt: string;
  dueDate: string | null;
  patientName: string;
  tutorName: string;
};

const STATUS_LABELS: Record<InvoiceStatus, string> = {
  paid: 'Pago',
  pending: 'Pendente',
  cancelled: 'Cancelado',
};

const PERIOD_OPTIONS: { value: PeriodFilter; label: string; contextLabel: string }[] = [
  { value: 'this_month', label: 'Este mês', contextLabel: 'Este mês' },
  { value: 'last_3_months', label: 'Últimos 3 meses', contextLabel: 'Últimos 3 meses' },
  { value: 'all', label: 'Todas', contextLabel: 'Todo o período' },
];

const CURRENCY_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function getInvoiceBrazilDate(dateStr: string): string {
  const trimmed = dateStr.trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const normalized = /^\d{4}-\d{2}-\d{2} /.test(trimmed)
    ? trimmed.replace(' ', 'T')
    : trimmed;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return '';
  return getBrazilDateString(parsed);
}

function getMonthRangeStartBrt(todayBrt: string, monthsBack: number): string {
  const [year, month] = todayBrt.split('-').map(Number);
  if (!year || !month) return '';
  const totalMonths = year * 12 + (month - 1) - monthsBack;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (((totalMonths % 12) + 12) % 12) + 1;
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
}

export function FinanceDashboard({
  initialInvoices,
  initialTodayBrt,
}: {
  initialInvoices: Invoice[];
  initialTodayBrt?: string;
}) {
  const searchId = useId();
  const [invoices, setInvoices] = useState<Invoice[]>(initialInvoices);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [todayBrt] = useState<string>(() => initialTodayBrt || getBrazilDateString());
  const { toast } = useToast();

  const handleUpdateStatus = async (invoiceId: string, newStatus: InvoiceStatus) => {
    setIsUpdating(invoiceId);
    try {
      const response = await updateInvoiceStatus(invoiceId, newStatus);
      if (response.success) {
        setInvoices((prev) =>
          prev.map((inv) => (inv.id === invoiceId ? { ...inv, status: newStatus } : inv))
        );
        toast(`Fatura marcada como ${STATUS_LABELS[newStatus]}`, 'success');
      } else {
        toast(response.error || 'Erro ao atualizar fatura', 'error');
      }
    } catch {
      toast('Erro inesperado', 'error');
    } finally {
      setIsUpdating(null);
    }
  };

  const filteredInvoices = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const currentMonthPrefix = todayBrt.slice(0, 7);
    const threeMonthsStart = getMonthRangeStartBrt(todayBrt, 2);

    return invoices.filter((invoice) => {
      if (period !== 'all') {
        const invoiceDateBrt = getInvoiceBrazilDate(invoice.createdAt);
        if (!invoiceDateBrt) return false;
        if (period === 'this_month' && !invoiceDateBrt.startsWith(currentMonthPrefix)) {
          return false;
        }
        if (period === 'last_3_months' && invoiceDateBrt < threeMonthsStart) {
          return false;
        }
      }

      if (query) {
        const patientMatch = invoice.patientName.toLowerCase().includes(query);
        const tutorMatch = invoice.tutorName.toLowerCase().includes(query);
        if (!patientMatch && !tutorMatch) return false;
      }

      return true;
    });
  }, [invoices, period, searchTerm, todayBrt]);

  const totalRevenue = useMemo(
    () =>
      filteredInvoices
        .filter((i) => i.status === 'paid')
        .reduce((acc, i) => acc + i.totalAmount, 0),
    [filteredInvoices]
  );

  const pendingRevenue = useMemo(
    () =>
      filteredInvoices
        .filter((i) => i.status === 'pending')
        .reduce((acc, i) => acc + i.totalAmount, 0),
    [filteredInvoices]
  );

  const openInvoicesCount = useMemo(
    () => filteredInvoices.filter((i) => i.status === 'pending').length,
    [filteredInvoices]
  );

  const activePeriodContext =
    PERIOD_OPTIONS.find((opt) => opt.value === period)?.contextLabel ?? 'Todo o período';
  const hasActiveFilters = period !== 'all' || searchTerm.trim().length > 0;
  const kpiContextLabel = searchTerm.trim()
    ? `${activePeriodContext} • Busca ativa`
    : activePeriodContext;

  return (
    <div className="space-y-6">
      {/* Filtros de Período e Busca */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filtrar faturas por período"
          className="flex flex-wrap bg-foreground/5 border border-border p-1 rounded-2xl gap-1 shrink-0"
        >
          {PERIOD_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={period === option.value}
              onClick={() => setPeriod(option.value)}
              className={`flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-[transform,background-color,color] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                period === option.value
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-foreground/75 hover:text-foreground hover:bg-foreground/5'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 md:max-w-sm">
          <label htmlFor={searchId} className="sr-only">
            Buscar fatura por paciente ou tutor
          </label>
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-muted-foreground"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.5"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
          <input
            id={searchId}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por paciente ou tutor..."
            className="w-full min-h-[44px] bg-card rounded-2xl pl-10 pr-12 py-2.5 border border-border-strong text-sm font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Limpar busca"
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-6 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
              Receita Total (Paga)
            </h2>
          </div>
          <p className="text-3xl font-black text-primary tabular-nums">
            {CURRENCY_FORMATTER.format(totalRevenue)}
          </p>
          <span className="text-xs font-medium text-muted-foreground">{kpiContextLabel}</span>
        </Card>
        <Card className="p-6 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
              A Receber (Pendente)
            </h2>
          </div>
          <p className="text-3xl font-black text-amber-700 dark:text-amber-400 tabular-nums">
            {CURRENCY_FORMATTER.format(pendingRevenue)}
          </p>
          <span className="text-xs font-medium text-muted-foreground">{kpiContextLabel}</span>
        </Card>
        <Card className="p-6 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
              Faturas Abertas
            </h2>
          </div>
          <p className="text-3xl font-black text-foreground tabular-nums">{openInvoicesCount}</p>
          <span className="text-xs font-medium text-muted-foreground">{kpiContextLabel}</span>
        </Card>
      </div>

      {/* Tabela de Faturas */}
      <Card className="p-5 sm:p-6 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <span>Últimas Faturas</span>
            <span className="text-xs font-bold text-muted-foreground bg-foreground/5 border border-border px-2.5 py-0.5 rounded-full tabular-nums">
              {filteredInvoices.length}
            </span>
          </h2>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setPeriod('all');
                setSearchTerm('');
              }}
              className="text-xs font-bold text-primary hover:underline min-h-[36px] px-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Limpar filtros
            </button>
          )}
        </div>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Histórico financeiro e faturas</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th scope="col" className="pb-3 font-medium">Data</th>
              <th scope="col" className="pb-3 font-medium">Paciente / Tutor</th>
              <th scope="col" className="pb-3 font-medium">Valor</th>
              <th scope="col" className="pb-3 font-medium">Status</th>
              <th scope="col" className="pb-3 font-medium text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-muted-foreground">
                  {hasActiveFilters
                    ? 'Nenhuma fatura encontrada para os filtros selecionados.'
                    : 'Nenhuma fatura encontrada.'}
                </td>
              </tr>
            ) : (
              filteredInvoices.map((invoice) => (
                <tr key={invoice.id} className="group">
                  <td className="py-4 text-foreground/85 tabular-nums whitespace-nowrap">
                    {formatBrazilDate(invoice.createdAt)}
                  </td>
                  <td className="py-4">
                    <div className="font-semibold text-foreground">{invoice.patientName}</div>
                    <div className="text-xs text-muted-foreground">{invoice.tutorName}</div>
                  </td>
                  <td className="py-4 font-bold text-foreground tabular-nums whitespace-nowrap">
                    {CURRENCY_FORMATTER.format(invoice.totalAmount)}
                  </td>
                  <td className="py-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                        invoice.status === 'paid'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : invoice.status === 'pending'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                      }`}
                    >
                      {STATUS_LABELS[invoice.status]}
                    </span>
                  </td>
                  <td className="py-4 text-right">
                    {invoice.status === 'pending' && (
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          className="px-3! py-1! text-xs"
                          disabled={isUpdating === invoice.id}
                          aria-label={`Marcar fatura de ${invoice.patientName} como paga`}
                          onClick={() => handleUpdateStatus(invoice.id, 'paid')}
                        >
                          Marcar Pago
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          className="px-3! py-1! text-xs"
                          disabled={isUpdating === invoice.id}
                          aria-label={`Cancelar fatura de ${invoice.patientName}`}
                          onClick={() => handleUpdateStatus(invoice.id, 'cancelled')}
                        >
                          Cancelar
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
