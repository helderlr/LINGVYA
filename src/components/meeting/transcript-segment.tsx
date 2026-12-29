import { splitSentences } from "@/lib/ai/bidirectional-turn";
import { languageLabel } from "@/lib/mocks/catalog";
import type { TranscriptSegment, TranscriptView } from "@/types/meeting";

function SentenceLines({ text }: { text: string }) {
  const lines = splitSentences(text);
  if (lines.length <= 1) {
    return <>{text}</>;
  }
  return (
    <span className="block space-y-2">
      {lines.map((line, index) => (
        <span key={`${index}-${line.slice(0, 24)}`} className="block">
          {line}
        </span>
      ))}
    </span>
  );
}

export function TranscriptSegmentCard({
  segment,
  view,
  speakerName,
}: {
  segment: TranscriptSegment;
  view: TranscriptView;
  speakerName: string;
}) {
  const showOriginal = view !== "translation";
  const showTranslation = view !== "original";

  return (
    <article
      className={
        segment.partial
          ? "rounded-2xl border border-dashed border-border bg-card/70 p-4"
          : "rounded-2xl border border-border bg-card p-4"
      }
    >
      <header className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{speakerName}</span>
        <span>{segment.startLabel}</span>
        <span className="rounded-full bg-muted px-2 py-0.5">
          {languageLabel(segment.sourceLanguage)}
        </span>
        {segment.partial ? <span>Parcial</span> : <span>Final</span>}
        {segment.uncertain ? <span>Idioma incerto</span> : null}
        {segment.confidence !== null ? (
          <span>Confiança {Math.round(segment.confidence * 100)}%</span>
        ) : null}
      </header>
      {showOriginal ? (
        <p className="font-serif text-[1em] leading-7 text-foreground">
          <SentenceLines text={segment.sourceText} />
        </p>
      ) : null}
      {showOriginal && showTranslation ? <div className="my-3 h-px bg-border" /> : null}
      {showTranslation ? (
        <div>
          <p className="mb-1 text-xs font-medium text-primary">
            {languageLabel(segment.targetLanguage)}
          </p>
          {segment.uncertain || segment.translatedText.length === 0 ? (
            <p className="text-sm leading-6 text-muted-foreground">
              Tradução não aplicada neste exemplo: o idioma do trecho está incerto.
            </p>
          ) : (
            <p className="font-serif text-[1em] leading-7 text-foreground">
              <SentenceLines text={segment.translatedText} />
            </p>
          )}
        </div>
      ) : null}
    </article>
  );
}
