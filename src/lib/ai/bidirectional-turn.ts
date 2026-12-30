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

const LEADING_SENTENCE = /^(.+?[.!?…。！？]["'”’)\]»]*)(?:\s+|$)([\s\S]*)$/u;

export function takeLeadingSentence(text: string): { sentence: string; rest: string } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const match = LEADING_SENTENCE.exec(trimmed);
  if (!match?.[1] || match[1].trim().length < 2) return null;
  return { sentence: match[1].trim(), rest: (match[2] ?? "").trim() };
}

export function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let rest = text.trim();
  while (rest) {
    const part = takeLeadingSentence(rest);
    if (!part) {
      sentences.push(rest);
      break;
    }
    sentences.push(part.sentence);
    rest = part.rest;
  }
  return sentences;
}

export type QueuedBidirectionalPair = {
  sourceText: string;
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  uncertain: boolean;
};

function translationSessionKey(direction: TurnDirection): "a_to_b" | "b_to_a" | null {
  if (direction === "a_to_b" || direction === "b_to_a") return direction;
  return null;
}

/** Tira do buffer a frase original já fechada e mantém a tradução ainda não emparelhada. */
export function consumeSourceSentence(
  buffers: BidirectionalBuffers,
  direction: TurnDirection,
  sentence: string,
  rest: string,
): BidirectionalBuffers {
  const translating = translationSessionKey(direction);
  const strip = (turn: SessionTurn, key: "a_to_b" | "b_to_a"): SessionTurn => ({
    input: advanceText(turn.input, sentence, rest),
    output: translating === key ? turn.output : advanceText(turn.output, sentence, rest),
  });
  return {
    startedAt: Date.now(),
    a_to_b: strip(buffers.a_to_b, "a_to_b"),
    b_to_a: strip(buffers.b_to_a, "b_to_a"),
  };
}

/** Tira só a frase traduzida já usada no balão que estava esperando. */
export function consumeTranslationSentence(
  buffers: BidirectionalBuffers,
  direction: TurnDirection,
  sentence: string,
  rest: string,
): BidirectionalBuffers {
  const translating = translationSessionKey(direction);
  if (!translating) return buffers;
  const turn = sessionTurn(buffers, translating);
  const nextTurn = { ...turn, output: advanceText(turn.output, sentence, rest) };
  return translating === "b_to_a"
    ? { ...buffers, startedAt: Date.now(), b_to_a: nextTurn }
    : { ...buffers, startedAt: Date.now(), a_to_b: nextTurn };
}

/**
 * Fecha frases originais assim que terminam e entrega cada tradução à frase
 * mais antiga ainda sem tradução. A tradução atrasada não cai no cartão seguinte.
 */
export function syncBidirectionalQueue(
  buffers: BidirectionalBuffers,
  languageA: string,
  languageB: string,
  queue: QueuedBidirectionalPair[],
): {
  buffers: BidirectionalBuffers;
  queue: QueuedBidirectionalPair[];
  created: number[];
  updated: number[];
} {
  let current = buffers;
  const nextQueue = queue.map((item) => ({ ...item }));
  const created: number[] = [];
  const updated: number[] = [];

  let guard = 0;
  while (guard < 24) {
    guard += 1;
    const chosen = chooseBidirectionalTurn(current, languageA, languageB);
    const sourcePart = takeLeadingSentence(chosen.sourceText);
    if (!sourcePart) break;
    const before = current;
    current = consumeSourceSentence(current, chosen.direction, sourcePart.sentence, sourcePart.rest);
    if (
      current.a_to_b.input === before.a_to_b.input &&
      current.b_to_a.input === before.b_to_a.input
    ) {
      break;
    }
    nextQueue.push({
      sourceText: sourcePart.sentence,
      translatedText: "",
      sourceLanguage: chosen.sourceLanguage,
      targetLanguage: chosen.targetLanguage,
      uncertain: true,
    });
    created.push(nextQueue.length - 1);
  }

  guard = 0;
  while (guard < 24) {
    guard += 1;
    const chosen = chooseBidirectionalTurn(current, languageA, languageB);
    const translationPart = takeLeadingSentence(chosen.translatedText);
    if (!translationPart) break;
    const index = nextQueue.findIndex((item) => !item.translatedText.trim());
    if (index < 0) break;
    const before = current;
    current = consumeTranslationSentence(
      current,
      chosen.direction,
      translationPart.sentence,
      translationPart.rest,
    );
    if (
      current.a_to_b.output === before.a_to_b.output &&
      current.b_to_a.output === before.b_to_a.output
    ) {
      break;
    }
    nextQueue[index] = {
      ...nextQueue[index]!,
      translatedText: translationPart.sentence,
      uncertain: false,
    };
    updated.push(index);
  }

  return { buffers: current, queue: nextQueue, created, updated };
}

function stripLeading(text: string, prefix: string): string {
  const source = text.trim();
  const head = prefix.trim();
  if (!source || !head) return source;
  if (source.startsWith(head)) return source.slice(head.length).trim();
  if (source.toLowerCase().startsWith(head.toLowerCase())) return source.slice(head.length).trim();
  return source;
}

function advanceText(text: string, consumed: string, rest: string): string {
  const current = text.trim();
  const head = consumed.trim();
  if (!current) return rest;
  const stripped = stripLeading(current, head);
  if (stripped !== current || current.toLowerCase() === head.toLowerCase()) {
    return stripped;
  }
  // A outra sessão pode ter pontuado diferente. Sem avançar, a frase antiga volta e a tradução desloca.
  if (!rest) return "";
  const marker = rest.slice(0, Math.min(16, rest.length)).toLowerCase();
  const index = current.toLowerCase().indexOf(marker);
  if (index >= 0) return current.slice(index).trim();
  return rest;
}

function stripTurn(
  turn: SessionTurn,
  sourceSentence: string,
  translationSentence: string,
  sourceRest: string,
  translationRest: string,
  translated: boolean,
): SessionTurn {
  return {
    input: advanceText(turn.input, sourceSentence, sourceRest),
    output: translated
      ? advanceText(turn.output, translationSentence, translationRest)
      : advanceText(turn.output, sourceSentence, sourceRest),
  };
}

/** Separa a primeira frase já traduzida e deixa o restante no buffer. */
export function takeCompletedBidirectionalTurn(
  buffers: BidirectionalBuffers,
  languageA: string,
  languageB: string,
): { turn: ChosenTurn; rest: BidirectionalBuffers } | null {
  const chosen = chooseBidirectionalTurn(buffers, languageA, languageB);
  const sourcePart = takeLeadingSentence(chosen.sourceText);
  const translationPart = takeLeadingSentence(chosen.translatedText);
  if (!sourcePart || !translationPart) return null;

  const translatedSession = chosen.direction === "b_to_a" ? "b_to_a" : "a_to_b";
  return {
    turn: {
      ...chosen,
      sourceText: sourcePart.sentence,
      translatedText: translationPart.sentence,
      uncertain: false,
    },
    rest: {
      startedAt: Date.now(),
      a_to_b: stripTurn(
        buffers.a_to_b,
        sourcePart.sentence,
        translationPart.sentence,
        sourcePart.rest,
        translationPart.rest,
        translatedSession === "a_to_b",
      ),
      b_to_a: stripTurn(
        buffers.b_to_a,
        sourcePart.sentence,
        translationPart.sentence,
        sourcePart.rest,
        translationPart.rest,
        translatedSession === "b_to_a",
      ),
    },
  };
}
