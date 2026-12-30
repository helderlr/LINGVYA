export function SharedArtifactView({
  artifact,
}: {
  artifact: {
    meetingTitle: string;
    artifactType: "SUMMARY" | "MINUTES" | "TRANSCRIPT";
    expiresAt: string;
    scopeNote: string;
    summary: { text: string; version: number } | null;
    minutes: { renderedText: string; version: number } | null;
    transcriptText?: string | null;
  };
}) {
  const body =
    artifact.artifactType === "SUMMARY"
      ? artifact.summary?.text ?? ""
      : artifact.artifactType === "TRANSCRIPT"
        ? artifact.transcriptText ?? ""
        : artifact.minutes?.renderedText ?? "";
  const version =
    artifact.artifactType === "SUMMARY"
      ? artifact.summary?.version
      : artifact.artifactType === "MINUTES"
        ? artifact.minutes?.version
        : null;
  const label =
    artifact.artifactType === "SUMMARY"
      ? "Resumo"
      : artifact.artifactType === "TRANSCRIPT"
        ? "Balões"
        : "Ata";

  return (
    <article className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-medium text-primary">LINGVYA · link privado</p>
        <h1 className="font-serif text-4xl tracking-tight">{artifact.meetingTitle}</h1>
        <p className="text-sm text-muted-foreground">
          {label}
          {version ? ` · versão ${version}` : ""} · expira em{" "}
          {new Date(artifact.expiresAt).toLocaleString("pt-BR")}
        </p>
      </header>

      <p className="rounded-2xl bg-muted px-4 py-3 text-sm leading-6">{artifact.scopeNote}</p>
      <p className="rounded-2xl border border-border px-4 py-3 text-xs leading-5 text-muted-foreground">
        Qualquer pessoa com este link pode ver o conteúdo enquanto ele estiver válido. Conteúdo
        assistido por IA pode exigir revisão humana.
      </p>

      <div className="whitespace-pre-wrap rounded-2xl border border-border bg-card p-4 text-sm leading-6">
        {body || "Conteúdo vazio."}
      </div>
    </article>
  );
}
