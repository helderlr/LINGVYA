import { describe, expect, it } from "vitest";

import {
  chooseBidirectionalTurn,
  emptyBidirectionalBuffers,
  looksLikePassthrough,
  splitSentences,
  syncBidirectionalQueue,
  takeCompletedBidirectionalTurn,
} from "@/lib/ai/bidirectional-turn";

describe("chooseBidirectionalTurn", () => {
  it("usa a sessão que traduziu e ignora o inglês repetido da outra", () => {
    const buffers = emptyBidirectionalBuffers();
    buffers.a_to_b = { input: "It is not easy, right?", output: "Não é fácil." };
    buffers.b_to_a = { input: "It is not easy, right?", output: "It is not easy, right?" };

    const turn = chooseBidirectionalTurn(buffers, "en-US", "pt-BR");
    expect(turn.direction).toBe("a_to_b");
    expect(turn.sourceText).toBe("It is not easy, right?");
    expect(turn.translatedText).toBe("Não é fácil.");
    expect(turn.targetLanguage).toBe("pt-BR");
  });

  it("quando a fala é em português, fica com a tradução em inglês", () => {
    const buffers = emptyBidirectionalBuffers();
    buffers.a_to_b = { input: "Não é fácil.", output: "Não é fácil." };
    buffers.b_to_a = { input: "Não é fácil.", output: "It is not easy." };

    const turn = chooseBidirectionalTurn(buffers, "en-US", "pt-BR");
    expect(turn.direction).toBe("b_to_a");
    expect(turn.translatedText).toBe("It is not easy.");
    expect(turn.targetLanguage).toBe("en-US");
  });

  it("mantém a tradução de cada frase, sem repetir a anterior", () => {
    const first = emptyBidirectionalBuffers();
    first.a_to_b = { input: "Very simple", output: "Muito simples." };
    first.b_to_a = { input: "Very simple", output: "Very simple" };
    expect(chooseBidirectionalTurn(first, "en-US", "pt-BR").translatedText).toBe("Muito simples.");

    const second = emptyBidirectionalBuffers();
    second.a_to_b = { input: "Very quick", output: "Muito rápido." };
    second.b_to_a = { input: "Very quick", output: "Very quick" };
    expect(chooseBidirectionalTurn(second, "en-US", "pt-BR").translatedText).toBe("Muito rápido.");
  });

  it("não trata a repetição do original como tradução", () => {
    expect(looksLikePassthrough("is difficult difficult.", "it's difficult")).toBe(false);
    expect(looksLikePassthrough("It is not easy, right?", "It is not easy, right?")).toBe(true);
  });

  it("não coloca inglês curto na tradução quando a fala foi em inglês", () => {
    const buffers = emptyBidirectionalBuffers();
    buffers.a_to_b = { input: "When the church,", output: "Quando a igreja," };
    buffers.b_to_a = { input: "When the church,", output: "When the church," };

    const turn = chooseBidirectionalTurn(buffers, "en-US", "pt-BR");
    expect(turn.translatedText).toBe("Quando a igreja,");
    expect(turn.targetLanguage).toBe("pt-BR");
  });

  it("aproveita a tradução mesmo quando o original ainda não chegou nesta sessão", () => {
    const buffers = emptyBidirectionalBuffers();
    buffers.a_to_b = { input: "", output: "Eu sei, eu sei." };
    buffers.b_to_a = { input: "I know, I know", output: "I know, I know" };

    const turn = chooseBidirectionalTurn(buffers, "en-US", "pt-BR");
    expect(turn.sourceText).toBe("I know, I know");
    expect(turn.translatedText).toBe("Eu sei, eu sei.");
  });

  it("separa a primeira frase e guarda o restante para o próximo balão", () => {
    const buffers = emptyBidirectionalBuffers();
    buffers.a_to_b = {
      input: "We are just going to talk. Like a real conversation.",
      output: "Vamos só conversar. Como uma conversa real.",
    };
    buffers.b_to_a = {
      input: "We are just going to talk. Like a real conversation.",
      output: "We are just going to talk. Like a real conversation.",
    };

    const taken = takeCompletedBidirectionalTurn(buffers, "en-US", "pt-BR");
    expect(taken?.turn.sourceText).toBe("We are just going to talk.");
    expect(taken?.turn.translatedText).toBe("Vamos só conversar.");
    expect(taken?.rest.a_to_b.input).toBe("Like a real conversation.");
    expect(taken?.rest.a_to_b.output).toBe("Como uma conversa real.");
    expect(splitSentences("Just something quiet")).toEqual(["Just something quiet"]);
  });

  it("não desloca a tradução quando a outra sessão pontuou diferente", () => {
    const buffers = emptyBidirectionalBuffers();
    buffers.a_to_b = {
      input: "I am ready. What is your favorite time of day?",
      output: "Eu estou pronto. Qual é a sua época favorita do dia?",
    };
    buffers.b_to_a = {
      input: "I am ready What is your favorite time of day?",
      output: "I am ready What is your favorite time of day?",
    };

    const first = takeCompletedBidirectionalTurn(buffers, "en-US", "pt-BR");
    expect(first?.turn.sourceText).toBe("I am ready.");
    expect(first?.turn.translatedText).toBe("Eu estou pronto.");

    const second = takeCompletedBidirectionalTurn(first!.rest, "en-US", "pt-BR");
    expect(second?.turn.sourceText).toBe("What is your favorite time of day?");
    expect(second?.turn.translatedText).toBe("Qual é a sua época favorita do dia?");
  });

  it("não cola a tradução atrasada na frase seguinte", () => {
    const buffers = emptyBidirectionalBuffers();
    buffers.a_to_b = {
      input:
        "So whether you are cooking right now, driving your car, lying in bed, or maybe sitting at your desk pretending to work. We know you.",
      output: "Você está no carro, na cama, ou talvez sentado à sua mesa, fingindo trabalhar?",
    };
    buffers.b_to_a = {
      input:
        "So whether you are cooking right now, driving your car, lying in bed, or maybe sitting at your desk pretending to work. We know you.",
      output:
        "So whether you are cooking right now, driving your car, lying in bed, or maybe sitting at your desk pretending to work. We know you.",
    };

    const first = syncBidirectionalQueue(buffers, "en-US", "pt-BR", []);
    expect(first.queue).toHaveLength(2);
    expect(first.queue[0]?.sourceText).toContain("pretending to work.");
    expect(first.queue[0]?.translatedText).toBe(
      "Você está no carro, na cama, ou talvez sentado à sua mesa, fingindo trabalhar?",
    );
    expect(first.queue[1]?.sourceText).toBe("We know you.");
    expect(first.queue[1]?.translatedText).toBe("");

    first.buffers.a_to_b.output = `${first.buffers.a_to_b.output} Sabemos quem você é.`.trim();
    const second = syncBidirectionalQueue(first.buffers, "en-US", "pt-BR", first.queue);
    expect(second.queue[1]?.sourceText).toBe("We know you.");
    expect(second.queue[1]?.translatedText).toBe("Sabemos quem você é.");
  });
});
