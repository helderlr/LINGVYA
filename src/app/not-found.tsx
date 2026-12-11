import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6">
      <p className="text-sm font-medium text-primary">LINGVYA</p>
      <h1 className="font-serif text-4xl">Esta página não existe.</h1>
      <p className="text-sm leading-6 text-muted-foreground">
        O endereço não corresponde a uma tela do LINGVYA.
      </p>
      <Link href="/" className="text-sm text-primary underline-offset-4 hover:underline">
        Ir para o início
      </Link>
    </main>
  );
}
