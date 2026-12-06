import { requireSession } from '@/infrastructure/auth/session';
import { signStorageUrl, signStorageUrls } from '@/infrastructure/storage/media';
import { Card } from '@/components/ui/Card';
import { buttonClasses } from '@/components/ui/Button';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ViewTransition } from 'react';
import { LocalDate } from '@/components/ui/LocalDate';
import Image from 'next/image';
import { z } from 'zod';
import { translateSpecies } from '@/core/utils/translations';
import { formatPatientAge, formatFertilityStatus } from '@/core/utils/age';
import { buildGoogleMapsUrl } from '@/core/utils/cep';
import { formatBrazilDate } from '@/core/utils/timezone';
import {
  VaccinationSection,
  type PatientVaccinationRecord,
} from '@/components/features/VaccinationSection';
import {
  HistoryPdfButtons,
  type PrescriptionItem,
} from '@/components/features/HistoryPdfButtons';

export const revalidate = 0;

interface ConsultationItem {
  id: string;
  quantity: number;
  applied_cost: number;
  inventory: {
    name: string;
    type?: string;
  } | null;
}

export default async function PatientHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, userId } = await requireSession();

  if (!z.uuid().safeParse(id).success) {
    notFound();
  }

  // 1. Buscar dados do paciente e tutor (escopo por profile_id do tutor)
  const { data: rawPatient, error: patientError } = await supabase
    .from('patients')
    .select('*, tutors!inner(name, phone, address)')
    .eq('id', id)
    .eq('tutors.profile_id', userId)
    .maybeSingle();

  const patient = rawPatient;

  if (patientError || !patient) {
    notFound();
  }

  // 2. Buscar foto assinada, perfil, carteira de vacinação e histórico de consultas em paralelo
  const [signedPatientPhotoUrl, profileRes, vaccinationsRes, consultationsRes] = await Promise.all([
    patient.photo_url
      ? signStorageUrl(supabase, patient.photo_url, 'patients')
      : Promise.resolve(null),
    supabase
      .from('profiles')
      .select('full_name, crmv')
      .eq('id', userId)
      .single(),
    supabase
      .from('patient_vaccinations')
      .select('*')
      .eq('patient_id', id)
      .eq('profile_id', userId)
      .order('applied_date', { ascending: false }),
    supabase
      .from('consultations')
      .select(
        `
        *,
        consultation_items (
          id,
          quantity,
          applied_cost,
          inventory (
            name,
            type
          )
        )
      `
      )
      .eq('patient_id', id)
      .eq('profile_id', userId)
      .neq('status', 'Canceled')
      .order('date', { ascending: false }),
  ]);

  const vetName = profileRes.data?.full_name || 'Dra. Gabriela Soares';
  const vetCrmv = profileRes.data?.crmv || '';

  const vaccinations = (vaccinationsRes.data || []) as unknown as PatientVaccinationRecord[];
  const rawConsultations = consultationsRes.data || [];

  const consultations = await Promise.all(
    rawConsultations.map(async (consult) => {
      if (!consult.images || consult.images.length === 0) {
        return { ...consult, images: [] as string[] };
      }
      const signedImages = await signStorageUrls(supabase, consult.images, 'consultations');
      return {
        ...consult,
        images: signedImages.filter((url): url is string => Boolean(url)),
      };
    })
  );

  const weightData = consultations
    .filter((c) => c.weight_kg)
    .map((c) => ({ date: c.date, weight: Number(c.weight_kg) }))
    .reverse();

  const sortedWeightData = [...weightData].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const patientAge = formatPatientAge(patient.birth_date);
  const fertilityLabel = formatFertilityStatus(patient.fertility_status);

  return (
    <ViewTransition enter="fade-in" default="none">
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 flex flex-col p-4 sm:p-8 gap-8 w-full max-w-4xl mx-auto outline-none"
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
            {signedPatientPhotoUrl ? (
              <ViewTransition name={`patient-photo-${patient.id}`} share="morph" default="none">
                <div className="relative w-24 h-24 rounded-full overflow-hidden border-2 border-primary/30 shadow-md shrink-0">
                  <Image
                    src={signedPatientPhotoUrl}
                    alt={patient.name}
                    fill
                    sizes="96px"
                    unoptimized
                    className="object-cover"
                  />
                </div>
              </ViewTransition>
            ) : (
              <div
                aria-hidden="true"
                className="w-20 h-20 rounded-full bg-foreground/5 border border-border flex items-center justify-center text-4xl shrink-0"
              >
                {patient.species === 'Canine'
                  ? '🐶'
                  : patient.species === 'Feline'
                  ? '🐱'
                  : '🐾'}
              </div>
            )}

            <div className="flex flex-col items-center sm:items-start">
              <h1 className="text-4xl font-black text-foreground tracking-tighter">
                {patient.name}
              </h1>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-2">
                <span className="text-[10px] font-black bg-primary/10 text-primary px-3 py-1 rounded-full uppercase tracking-widest">
                  {translateSpecies(patient.species)}
                </span>
                {patient.breed && (
                  <span className="text-[10px] font-black bg-foreground/5 text-muted-foreground px-3 py-1 rounded-full uppercase tracking-widest">
                    {patient.breed}
                  </span>
                )}
                {patient.color && (
                  <span className="text-[10px] font-black bg-foreground/5 text-muted-foreground px-3 py-1 rounded-full uppercase tracking-widest">
                    Pelagem: {patient.color}
                  </span>
                )}
                {patient.weight_kg && (
                  <span className="text-[10px] font-black bg-success/10 text-success px-3 py-1 rounded-full uppercase tracking-widest">
                    {patient.weight_kg} kg
                  </span>
                )}
                {patientAge && (
                  <span className="text-[10px] font-black bg-foreground/5 text-muted-foreground px-3 py-1 rounded-full uppercase tracking-widest">
                    <span aria-hidden="true">🎂 </span>
                    {patientAge}
                  </span>
                )}
                {fertilityLabel && (
                  <span className="text-[10px] font-black bg-primary/10 text-primary px-3 py-1 rounded-full uppercase tracking-widest">
                    {fertilityLabel}
                  </span>
                )}
              </div>

              {patient.fertility_notes && (
                <p className="text-xs font-medium text-muted-foreground mt-1.5 italic">
                  Reprodução/Fertilidade: {patient.fertility_notes}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 mt-3">
                <p className="text-muted-foreground font-bold uppercase text-[10px] tracking-[0.2em]">
                  Tutor: {patient.tutors?.name}
                  {patient.tutors?.phone ? ` • ${patient.tutors.phone}` : ''}
                </p>
                {patient.tutors?.address && (
                  <a
                    href={buildGoogleMapsUrl(patient.tutors.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-black text-primary hover:underline inline-flex items-center gap-1 py-1 min-h-[32px]"
                  >
                    <span aria-hidden="true">📍</span>
                    {patient.tutors.address} (Abrir Mapa)
                    <span className="sr-only"> (abre em nova aba)</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 sm:gap-4 justify-center sm:justify-end">
            <Link
              href={`/prontuario?id=${patient.id}&type=Paciente`}
              className={buttonClasses('primary', 'px-6! sm:px-8! py-3! shadow-sm')}
            >
              Novo Atendimento
            </Link>
            <Link
              href="/pacientes"
              className={buttonClasses('secondary', 'px-6! py-3!')}
            >
              Voltar
            </Link>
          </div>
        </div>

        {/* Banner de Alergias e Observações Importantes */}
        {patient.clinical_observations && (
          <div className="p-4 rounded-2xl bg-error/15 border-2 border-error/30 flex items-start gap-3">
            <span aria-hidden="true" className="text-2xl">
              ⚠️
            </span>
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-red-800 dark:text-red-200 uppercase tracking-[0.2em]">
                Alergias & Observações Clínicas do Paciente
              </span>
              <p className="text-sm font-bold text-foreground mt-0.5">
                {patient.clinical_observations}
              </p>
            </div>
          </div>
        )}

        {/* Carteira de Vacinação e Protocolos */}
        <VaccinationSection
          patientId={patient.id}
          patientName={patient.name}
          patientSpecies={patient.species}
          tutorName={patient.tutors?.name}
          tutorPhone={patient.tutors?.phone}
          vaccinations={vaccinations}
        />

        {/* Gráfico de Peso */}
        {sortedWeightData.length > 1 && (() => {
          const padding = 40;
          const width = 600;
          const height = 200;
          const maxW = Math.max(...sortedWeightData.map((w) => w.weight)) * 1.2;
          const minW = Math.min(...sortedWeightData.map((w) => w.weight)) * 0.8;
          const range = maxW - minW || 1;

          const points = sortedWeightData.map((d, i) => {
            const x =
              (i / (sortedWeightData.length - 1)) * (width - padding * 2) + padding;
            const y =
              height -
              ((d.weight - minW) / range) * (height - padding * 2) -
              padding;
            return { x, y, weight: d.weight, date: d.date };
          });

          const pathD = points
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
            .join(' ');
          const areaD = `${pathD} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`;

          const chartSummary = `Gráfico de evolução de peso de ${patient.name}: ${sortedWeightData
            .map(
              (item) =>
                `${formatBrazilDate(item.date, {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                })}: ${item.weight} kg`
            )
            .join('; ')}`;

          return (
            <Card className="p-5 sm:p-6 flex flex-col gap-4 bg-background shadow-sm border border-border overflow-hidden">
              <h2 className="text-sm font-black text-primary uppercase tracking-widest flex items-center gap-2">
                <svg
                  className="w-4 h-4"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                  />
                </svg>
                Evolução de Peso
              </h2>
              <div className="h-64 w-full relative mt-4 px-2">
                <svg
                  role="img"
                  aria-label={chartSummary}
                  viewBox={`0 0 ${width} ${height}`}
                  className="w-full h-full drop-shadow-lg overflow-visible"
                >
                  <defs>
                    <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgb(59, 130, 246)" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="rgb(59, 130, 246)" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  <line
                    x1={padding}
                    y1={height - 20}
                    x2={width - padding / 2}
                    y2={height - 20}
                    stroke="currentColor"
                    strokeOpacity="0.1"
                    strokeWidth="1"
                  />
                  <line
                    x1={padding}
                    y1={padding / 2}
                    x2={padding}
                    y2={height - 20}
                    stroke="currentColor"
                    strokeOpacity="0.1"
                    strokeWidth="1"
                  />

                  <path d={areaD} fill="url(#areaGradient)" />

                  <path
                    d={pathD}
                    fill="none"
                    stroke="rgb(59, 130, 246)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {points.map((p, i) => (
                    <g key={i} className="group cursor-pointer">
                      <line
                        x1={p.x}
                        y1={p.y}
                        x2={p.x}
                        y2={height - 20}
                        stroke="currentColor"
                        strokeOpacity="0.2"
                        strokeWidth="1"
                        strokeDasharray="4"
                      />
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r="6"
                        fill="white"
                        stroke="rgb(59, 130, 246)"
                        strokeWidth="3"
                      />
                      <text
                        x={p.x}
                        y={p.y - 12}
                        textAnchor="middle"
                        className="text-[14px] font-black fill-primary"
                      >
                        {p.weight}kg
                      </text>
                      <text
                        x={p.x}
                        y={height - 5}
                        textAnchor="middle"
                        className="text-[12px] font-bold fill-muted-foreground"
                      >
                        {formatBrazilDate(p.date, {
                          day: '2-digit',
                          month: '2-digit',
                        })}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
              <table className="sr-only">
                <caption>Evolução de peso do paciente</caption>
                <thead>
                  <tr>
                    <th scope="col">Data</th>
                    <th scope="col">Peso (kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedWeightData.map((item, idx) => (
                    <tr key={`${item.date}-${idx}`}>
                      <td>
                        {formatBrazilDate(item.date, {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </td>
                      <td>{item.weight} kg</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          );
        })()}

        <div className="flex flex-col gap-6">
          <h2 className="text-xl font-bold text-primary flex items-center gap-2">
            <svg
              className="w-5 h-5"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            Linha do Tempo de Atendimentos
          </h2>

          {!consultations || consultations.length === 0 ? (
            <Card className="text-center py-12">
              <p className="text-muted-foreground font-bold">
                Nenhum atendimento registrado para este paciente.
              </p>
              <Link
                href={`/prontuario?id=${patient.id}&type=Paciente`}
                className={buttonClasses('primary', 'mt-4')}
              >
                Iniciar Primeiro Atendimento
              </Link>
            </Card>
          ) : (
            <div className="flex flex-col gap-8 relative before:absolute before:left-[19px] before:top-2 before:bottom-2 before:w-0.5 before:bg-foreground/10">
              {consultations.map((consult) => {
                const isScheduled = consult.status === 'Scheduled';
                const rawPrescriptions: unknown = consult.prescriptions;
                const prescriptionRecord =
                  rawPrescriptions &&
                  typeof rawPrescriptions === 'object' &&
                  !Array.isArray(rawPrescriptions)
                    ? (rawPrescriptions as Record<string, unknown>)
                    : null;
                const prescriptions: PrescriptionItem[] = Array.isArray(rawPrescriptions)
                  ? (rawPrescriptions as PrescriptionItem[])
                  : Array.isArray(prescriptionRecord?.items)
                  ? (prescriptionRecord.items as PrescriptionItem[])
                  : [];
                const prescriptionText: string =
                  typeof rawPrescriptions === 'string'
                    ? rawPrescriptions
                    : typeof prescriptionRecord?.text === 'string'
                    ? prescriptionRecord.text
                    : '';

                return (
                  <div key={consult.id} className="relative pl-12">
                    <div
                      aria-hidden="true"
                      className={`absolute left-0 top-2 w-10 h-10 bg-background rounded-full shadow-sm border border-border flex items-center justify-center z-10 ${
                        isScheduled ? 'animate-pulse border-primary/30' : ''
                      }`}
                    >
                      <div
                        className={`w-3 h-3 rounded-full ${
                          isScheduled ? 'bg-orange-500' : 'bg-primary'
                        }`}
                      />
                    </div>

                    <Card
                      className={`flex flex-col gap-4 ${
                        isScheduled ? 'border-2 border-amber-500/30 bg-amber-500/10' : ''
                      }`}
                    >
                      <div className="flex justify-between items-start border-b border-foreground/5 pb-3">
                        <div className="min-w-0">
                          <span className="text-xs font-black text-primary uppercase tracking-widest">
                            <LocalDate date={consult.date} />
                          </span>
                          <h3 className="text-base sm:text-lg font-bold text-foreground leading-tight mt-1">
                            {isScheduled
                              ? 'Agendamento Pendente'
                              : `Atendimento ${
                                  consult.type === 'Home' ? 'Domiciliar' : 'em Clínica'
                                }`}
                          </h3>
                        </div>
                        {isScheduled ? (
                          <Link
                            href={`/prontuario?id=${patient.id}&type=Paciente&consultationId=${consult.id}&returnTo=history`}
                            className={buttonClasses('primary', 'px-4! py-2! text-xs')}
                          >
                            Atender
                          </Link>
                        ) : (
                          <div className="flex flex-col items-end shrink-0">
                            <span className="text-xs font-bold px-2 py-1 bg-success/10 text-success rounded-full">
                              R$ {Number(consult.base_fee).toFixed(2)}
                            </span>
                            {consult.weight_kg && (
                              <span className="text-[10px] font-bold text-muted-foreground mt-1">
                                {consult.weight_kg} kg
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {isScheduled ? (
                        <div className="flex items-center gap-2 p-3 bg-amber-500/15 rounded-xl border border-amber-500/30">
                          <span className="text-sm font-bold text-amber-800 dark:text-amber-200">
                            Atendimento ainda não realizado.
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="space-y-2">
                            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                              Notas Clínicas
                            </span>
                            <p className="text-sm text-foreground/85 leading-relaxed bg-background/50 p-4 rounded-xl shadow-inner border border-border italic">
                              {consult.clinical_notes || 'Sem observações.'}
                            </p>
                          </div>

                          {(prescriptionText || prescriptions.length > 0) && (
                            <div className="space-y-2">
                              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                Receituário Prescrito
                              </span>
                              {prescriptionText && (
                                <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/10 text-xs font-mono whitespace-pre-wrap leading-relaxed text-foreground/90">
                                  {prescriptionText}
                                </div>
                              )}
                              {prescriptions.length > 0 && (
                                <div className="flex flex-col gap-1.5 mt-1">
                                  {prescriptions.map((rx) => (
                                    <div
                                      key={rx.id}
                                      className="p-2.5 rounded-xl bg-primary/5 border border-primary/10 text-xs"
                                    >
                                      <span className="font-black text-foreground">
                                        {rx.medicationName}{' '}
                                        {rx.concentration ? `(${rx.concentration})` : ''}
                                      </span>{' '}
                                      <span className="text-muted-foreground">
                                        • {rx.route} • {rx.dosage} • {rx.frequency} • {rx.duration}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {consult.images && consult.images.length > 0 && (
                            <div className="space-y-3">
                              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                Imagens e Anexos
                              </span>
                              <div className="flex flex-wrap gap-2">
                                {consult.images.map((url: string, idx: number) => (
                                  <div
                                    key={idx}
                                    className="relative w-20 h-20 rounded-xl overflow-hidden shadow-sm border border-border bg-card group hover:scale-105 transition-transform"
                                  >
                                    <Image
                                      src={url}
                                      alt={`Anexo ${idx + 1} do atendimento de ${patient.name} em ${formatBrazilDate(consult.date)}`}
                                      fill
                                      sizes="80px"
                                      className="object-cover"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {consult.consultation_items &&
                            consult.consultation_items.length > 0 && (
                              <div className="space-y-3">
                                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                  Insumos e Medicamentos Aplicados
                                </span>
                                <div className="flex flex-wrap gap-2">
                                  {consult.consultation_items.map((item: ConsultationItem) => (
                                    <div
                                      key={item.id}
                                      className="px-3 py-1 bg-background shadow-sm border border-border rounded-lg text-xs font-medium text-foreground flex items-center gap-2"
                                    >
                                      <span className="font-bold text-primary">
                                        {item.quantity}x
                                      </span>
                                      <span>{item.inventory?.name}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                          <HistoryPdfButtons
                            docData={{
                              tutorName: patient.tutors?.name || 'Não Informado',
                              patientName: patient.name,
                              species: patient.species,
                              breed: patient.breed || '',
                              color: patient.color || '',
                              weight: consult.weight_kg?.toString() || patient.weight_kg?.toString() || '',
                              birthDate: patient.birth_date,
                              fertilityStatus: patient.fertility_status,
                              fertilityNotes: patient.fertility_notes,
                              clinicalObservations: patient.clinical_observations,
                              notes: consult.clinical_notes || '',
                              date: consult.date,
                              items: (consult.consultation_items || [])
                                .filter((ci: ConsultationItem) => ci.inventory?.type !== 'Consultation')
                                .map((ci: ConsultationItem) => ({
                                  name: ci.inventory?.name || 'Item',
                                  quantity: ci.quantity,
                                })),
                              prescriptions,
                              prescriptionText: prescriptionText || undefined,
                              vetName,
                              vetCrmv,
                            }}
                            tutorPhone={patient.tutors?.phone}
                            totalValue={Number(consult.base_fee) || undefined}
                          />
                        </>
                      )}
                    </Card>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </ViewTransition>
  );
}
