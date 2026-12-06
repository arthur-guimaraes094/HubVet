'use client';

import Link from 'next/link';
import { WifiOff } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button, buttonClasses } from '@/components/ui/Button';

export default function OfflinePage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex-1 flex flex-col items-center justify-center p-6 outline-none"
    >
      <Card className="max-w-md w-full p-6 sm:p-8 text-center flex flex-col items-center gap-5">
        <div
          aria-hidden="true"
          className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center"
        >
          <WifiOff className="w-7 h-7" />
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-black text-foreground tracking-tight">
            Sem conexão no momento
          </h1>
          <p className="text-sm text-muted-foreground font-medium leading-relaxed">
            Você está sem conexão no momento. Seus rascunhos locais estão preservados e a
            Calculadora de Doses continua disponível offline.
          </p>
        </div>

        <div className="flex flex-col gap-3 w-full pt-1">
          <Link href="/calculadora" className={buttonClasses('primary', 'w-full')}>
            Abrir Calculadora de Doses
          </Link>
          <Button
            type="button"
            variant="secondary"
            onClick={() => window.location.reload()}
            className="w-full"
          >
            Tentar novamente
          </Button>
        </div>
      </Card>
    </main>
  );
}
