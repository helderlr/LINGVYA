import { toRealtimeOutputLanguage } from "@/lib/ai/languages";

export type TurnDirection = "a_to_b" | "b_to_a" | "uncertain";

export type SessionTurn = {
  input: string;
  output: string;
};

export type BidirectionalBuffers = {
  a_to_b: SessionTurn;
  b_to_a: SessionTurn;
  startedAt: number;
};

export type ChosenTurn = {
  direction: TurnDirection;
  sourceText: string;
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  uncertain: boolean;
};

const HINTS: Record<string, RegExp> = {
  pt: /\b(não|nao|porque|difícil|dificil|fácil|facil|você|voce|está|pra|para|uma|com|isso|muito|cama|fora|frio|minutos|sei|então|entao)\b|[ãõáéíóúâêôç]/i,
  en: /\b(the|is|it|it's|not|easy|difficult|takes|time|you|and|right|this|that|what|very|simple|quick|know|but|did|yes|okay|ok|morning|slow|maybe|minutes|church|same|left|bed|warm|cold|understand|after|up|alice|good|was|were)\b/i,
  es: /\b(el|la|los|las|que|por|qué|como|está|una|para)\b|[ñ¿¡]/i,
  fr: /\b(le|la|les|une|des|est|pas|pour|avec|vous)\b|[àâçéèêëîïôùû]/i,
  de: /\b(der|die|das|und|ist|nicht|ein|eine|mit|für)\b|[äöüß]/i,
  it: /\b(il|la|che|per|non|una|sono|come)\b|[àèéìòù]/i,
};

export function emptyBidirectionalBuffers(): BidirectionalBuffers {
  return {
    a_to_b: { input: "", output: "" },
    b_to_a: { input: "", output: "" },
    startedAt: 0,
  };
}

export function sessionTurn(buffers: BidirectionalBuffers, sessionKey: string): SessionTurn {
  return sessionKey === "b_to_a" ? buffers.b_to_a : buffers.a_to_b;
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function looksLikePassthrough(input: string, output: string) {
  const source = normalize(input);
  const translated = normalize(output);
  if (!source || !translated) return false;
  if (source === translated) return true;
  if (source.includes(translated) || translated.includes(source)) {
    const shorter = Math.min(source.length, translated.length);
    const longer = Math.max(source.length, translated.length);
    // Fragmento do próprio original, inclusive quando a tradução ainda está incompleta.
    return shorter >= 8 && shorter / longer >= 0.55;
  }
  return false;
}

export function guessLanguage(text: string, languageA: string, languageB: string) {
  const a = toRealtimeOutputLanguage(languageA);
  const b = toRealtimeOutputLanguage(languageB);
  const score = (code: string | null) => {
    if (!code) return 0;
    const hint = HINTS[code];
    if (!hint) return 0;
    return hint.test(text) ? 1 : 0;
  };
  const scoreA = score(a);
  const scoreB = score(b);
  if (scoreA > scoreB) return languageA;
  if (scoreB > scoreA) return languageB;
  return null;
}

function usableTranslation(turn: SessionTurn) {
  const output = turn.output.trim();
  if (!output) return false;
  // Sem o original desta sessão, ainda não dá para dizer que a saída só repetiu a fala.
  if (!turn.input.trim()) return true;
  return !looksLikePassthrough(turn.input, turn.output);
}

function isRealTranslation(sourceText: string, output: string, languageA: string, languageB: string) {
  const translated = output.trim();
  if (!translated) return false;
  if (sourceText && looksLikePassthrough(sourceText, translated)) return false;
  const sourceGuess = guessLanguage(sourceText, languageA, languageB);
  const outputGuess = guessLanguage(translated, languageA, languageB);
  if (sourceGuess && outputGuess && sourceGuess === outputGuess) return false;
  return true;
}

export function chooseBidirectionalTurn(
  buffers: BidirectionalBuffers,
  languageA: string,
  languageB: string,
): ChosenTurn {
  const abReady = usableTranslation(buffers.a_to_b);
  const baReady = usableTranslation(buffers.b_to_a);
  const spoken =
    guessLanguage(buffers.a_to_b.input || buffers.b_to_a.input, languageA, languageB) ??
    guessLanguage(buffers.a_to_b.output, languageA, languageB);

  let direction: TurnDirection = "uncertain";
  if (abReady && !baReady) direction = "a_to_b";
  else if (baReady && !abReady) direction = "b_to_a";
  else if (abReady && baReady) {
    if (spoken === languageA) direction = "a_to_b";
    else if (spoken === languageB) direction = "b_to_a";
    else direction = buffers.a_to_b.output.trim().length >= buffers.b_to_a.output.trim().length ? "a_to_b" : "b_to_a";
  } else if (spoken === languageA) direction = "a_to_b";
  else if (spoken === languageB) direction = "b_to_a";

  const sourceText = (
    buffers.a_to_b.input.length >= buffers.b_to_a.input.length ? buffers.a_to_b.input : buffers.b_to_a.input
  ).trim();
  const sourceGuess = guessLanguage(sourceText, languageA, languageB);

  const candidates: Array<{ direction: TurnDirection; output: string }> = [
    { direction: "a_to_b", output: buffers.a_to_b.output.trim() },
    { direction: "b_to_a", output: buffers.b_to_a.output.trim() },
  ];
  const real = candidates.filter((item) => isRealTranslation(sourceText, item.output, languageA, languageB));

  let chosenOutput = "";
  if (real.length === 1) {
    direction = real[0]!.direction;
    chosenOutput = real[0]!.output;
  } else if (real.length > 1) {
    const preferred =
      sourceGuess === languageA
        ? real.find((item) => item.direction === "a_to_b")
        : sourceGuess === languageB
          ? real.find((item) => item.direction === "b_to_a")
          : real.find((item) => item.direction === direction);
    const picked = preferred ?? real[0]!;
    direction = picked.direction;
    chosenOutput = picked.output;
  } else if (direction !== "uncertain") {
    const fallback = direction === "b_to_a" ? buffers.b_to_a.output : buffers.a_to_b.output;
    chosenOutput = isRealTranslation(sourceText, fallback, languageA, languageB) ? fallback.trim() : "";
  }

  const sourceLanguage =
    direction === "b_to_a" ? languageB : direction === "a_to_b" ? languageA : (sourceGuess ?? languageA);
  const targetLanguage = sourceLanguage === languageA ? languageB : languageA;

  return {
    direction,
    sourceText,
    translatedText: chosenOutput,
    sourceLanguage,
    targetLanguage,
    uncertain: direction === "uncertain" || !chosenOutput,
  };
}

export function bidirectionalPartial(buffers: BidirectionalBuffers, languageA: string, languageB: string) {
  const chosen = chooseBidirectionalTurn(buffers, languageA, languageB);
  return {
    source: chosen.sourceText,
    translation: chosen.translatedText,
  };
}
