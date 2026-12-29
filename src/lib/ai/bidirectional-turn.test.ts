import { describe, expect, it } from "vitest";

import {
  chooseBidirectionalTurn,
  emptyBidirectionalBuffers,
  looksLikePassthrough,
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

  it("não trata a repetição do original como tradução", () => {
    expect(looksLikePassthrough("is difficult difficult.", "it's difficult")).toBe(false);
    expect(looksLikePassthrough("It is not easy, right?", "It is not easy, right?")).toBe(true);
  });
});
