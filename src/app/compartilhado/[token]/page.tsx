import type { Metadata } from "next";
import { Suspense } from "react";

import { SharedArtifactView } from "@/components/share/shared-artifact-view";
import { resolveSharedArtifact, ShareError } from "@/lib/share/service";

export const metadata: Metadata = {
  title: "Conteúdo compartilhado",
  robots: { index: false, follow: false },
};

export default function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Abrindo link…</p>}>
      <SharedContent params={params} />
    </Suspense>
  );
}

async function SharedContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await loadShared(token);

  if (!result.ok) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-10">
        <h1 className="font-serif text-3xl tracking-tight">Link indisponível</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">{result.message}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-4 py-10">
      <SharedArtifactView artifact={result.artifact} />
    </main>
  );
}

async function loadShared(token: string) {
  try {
    const artifact = await resolveSharedArtifact(token);
    return { ok: true as const, artifact };
  } catch (error) {
    return {
      ok: false as const,
      message:
        error instanceof ShareError ? error.message : "Não foi possível abrir este link.",
    };
  }
}
