import Link from "next/link";

import { BrandMark } from "@/components/layout/brand-mark";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(22rem,0.95fr)]">
      <section className="hidden flex-col justify-between bg-primary px-12 py-10 text-primary-foreground lg:flex">
        <BrandMark inverted href="/login" />
        <div className="max-w-md space-y-4">
          <p className="font-serif text-4xl leading-tight">
            A conversa de um lado. A tradução do outro.
          </p>
          <p className="text-base leading-7 text-primary-foreground/80">
            LINGVYA prepara a sala, os dois idiomas e a ata. Entre com a sua conta para ver só as suas
            reuniões.
          </p>
        </div>
        <p className="text-sm text-primary-foreground/75">Conta local · sessão por cookie HTTP-only</p>
      </section>
      <section className="flex min-h-dvh flex-col px-5 py-6">
        <div className="mb-8 flex items-center justify-between lg:hidden">
          <BrandMark href="/login" />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
          {children}
        </div>
        <p className="mx-auto mt-8 max-w-md text-center text-xs text-muted-foreground">
          <Link href="/login" className="underline-offset-4 hover:underline">
            Voltar para entrar
          </Link>
        </p>
      </section>
    </div>
  );
}
