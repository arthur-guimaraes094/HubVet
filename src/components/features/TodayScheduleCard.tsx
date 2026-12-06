import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { buildGoogleMapsUrl } from '@/core/utils/cep';
import { getBrazilTimeString } from '@/core/utils/timezone';

export interface TodayAppointmentItem {
  id: string;
  date: string;
  type: string;
  patientId: string;
  patientName: string;
  species: string | null;
  tutorName: string;
  address: string | null;
}

interface TodayScheduleCardProps {
  appointments: TodayAppointmentItem[];
}

function formatAppointmentTime(dateStr: string): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return '--:--';
  return getBrazilTimeString(parsed) || '--:--';
}

export function TodayScheduleCard({ appointments }: TodayScheduleCardProps) {
  if (!appointments || appointments.length === 0) return null;

  return (
    <section aria-labelledby="today-schedule-heading" className="w-full">
      <Card className="w-full flex flex-col gap-3 p-4 sm:p-5 bg-card border border-border">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2
              id="today-schedule-heading"
              className="text-base font-extrabold text-foreground tracking-tight truncate"
            >
              Agenda de hoje
            </h2>
            <span
              aria-label={`${appointments.length} ${appointments.length === 1 ? 'atendimento agendado' : 'atendimentos agendados'}`}
              className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-extrabold tabular-nums shrink-0"
            >
              {appointments.length}
            </span>
          </div>

          <Link
            href="/agenda"
            className="min-h-[44px] px-2 -mr-2 inline-flex items-center text-xs font-bold text-primary hover:underline rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 shrink-0"
          >
            Ver agenda
          </Link>
        </div>

        <ul className="flex flex-col gap-2">
          {appointments.map((appointment) => {
            const timeLabel = formatAppointmentTime(appointment.date);

            return (
              <li
                key={appointment.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-foreground/[0.02] border border-border"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <time
                    dateTime={appointment.date}
                    className="px-2.5 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-extrabold tabular-nums shrink-0"
                  >
                    {timeLabel}
                  </time>

                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-extrabold text-foreground truncate">
                      {appointment.patientName}
                    </span>
                    <span className="text-xs font-semibold text-muted-foreground truncate">
                      {appointment.tutorName}
                      {appointment.type === 'Hospital' ? ' • Consultório / Hospital' : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {appointment.address && (
                    <a
                      href={buildGoogleMapsUrl(appointment.address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 sm:flex-none min-h-[44px] px-3 py-2 rounded-xl bg-foreground/5 hover:bg-foreground/10 text-foreground/85 border border-border text-xs font-bold transition-[transform,background-color,color] duration-150 active:scale-[0.97] inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      <MapPin aria-hidden="true" className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span>Mapa</span>
                      <span className="sr-only">
                        {' '}
                        para {appointment.patientName} (abre em nova aba)
                      </span>
                    </a>
                  )}

                  <Link
                    href={`/prontuario?id=${appointment.patientId}&type=Paciente&consultationId=${appointment.id}&returnTo=home`}
                    className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold transition-[transform,background-color] duration-150 active:scale-[0.97] inline-flex items-center justify-center gap-1.5 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <span>Atender</span>
                    <ArrowRight aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                    <span className="sr-only"> {appointment.patientName}</span>
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
