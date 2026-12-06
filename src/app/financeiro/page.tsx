import { requireSession } from '@/infrastructure/auth/session';
import { FinanceDashboard } from '@/components/features/FinanceDashboard';
import { buttonClasses } from '@/components/ui/Button';
import Link from 'next/link';
import { ViewTransition } from 'react';
import { Metadata } from 'next';
import { getBrazilDateString } from '@/core/utils/timezone';

export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Financeiro',
  description: 'Acompanhe suas receitas, faturas de atendimentos e controle financeiro de sua clínica.',
};

export default async function FinanceiroPage() {
  const { supabase, userId } = await requireSession();

  // Buscar faturas com pacientes relacionados pertencentes ao usuário autenticado
  const { data: rawInvoices, error: invoicesError } = await supabase
    .from('invoices')
    .select(`
      id,
      total_amount,
      status,
      created_at,
      due_date,
      patients!inner (
        id,
        name,
        species,
        tutors!inner (
          id,
          name
        )
      )
    `)
    .eq('patients.tutors.profile_id', userId)
    .order('created_at', { ascending: false })
    .limit(500);

  if (invoicesError) {
    console.error('Erro ao buscar faturas:', invoicesError.code);
  }

  // Transformando dados para um formato mais limpo para o front-end
  const invoices = rawInvoices?.map(inv => ({
    id: inv.id,
    totalAmount: inv.total_amount,
    status: inv.status,
    createdAt: inv.created_at,
    dueDate: inv.due_date,
    patientName: inv.patients?.name || 'Desconhecido',
    tutorName: inv.patients?.tutors?.name || 'Desconhecido'
  })) || [];

  return (
    <ViewTransition enter="fade-in" default="none">
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 flex flex-col p-4 sm:p-8 gap-8 w-full max-w-5xl mx-auto outline-none"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-foreground">Financeiro</h1>
            <p className="text-muted-foreground mt-1">Gestão de Faturas e Receitas</p>
          </div>
          <Link href="/" className={buttonClasses('secondary', 'px-4! py-2! text-sm')}>
            Voltar
          </Link>
        </div>

        <FinanceDashboard initialInvoices={invoices} initialTodayBrt={getBrazilDateString()} />
      </main>
    </ViewTransition>
  );
}
