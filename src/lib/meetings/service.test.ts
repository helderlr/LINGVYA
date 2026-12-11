import { beforeAll, describe, expect, it } from "vitest";

import { hashPassword } from "@/lib/crypto/password";
import { prisma } from "@/lib/db";
import {
  createMeeting,
  deleteMeetingForUser,
  getMeetingForUser,
  listMeetings,
  MeetingError,
  updateMeetingForUser,
} from "@/lib/meetings/service";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)("meetings service", () => {
  let userId = "";
  let otherUserId = "";

  beforeAll(async () => {
    const passwordHash = await hashPassword("senha-teste-123");
    const stamp = Date.now();

    const user = await prisma.user.create({
      data: {
        name: "Teste A",
        email: `teste-a-${stamp}@example.com`,
        passwordHash,
      },
    });
    const other = await prisma.user.create({
      data: {
        name: "Teste B",
        email: `teste-b-${stamp}@example.com`,
        passwordHash,
      },
    });

    userId = user.id;
    otherUserId = other.id;
  });

  it("cria, lista, atualiza e isola por dono", async () => {
    const meeting = await createMeeting(userId, {
      title: "Reunião de teste",
      mode: "FIXED",
      languageA: "pt-BR",
      languageB: "en-US",
      audioSource: "microphone",
      recordingEnabled: true,
      translationEnabled: true,
      consentAccepted: true,
    });

    expect(meeting.userId).toBe(userId);
    expect(meeting.sourceLanguage).toBe("pt-BR");

    const listed = await listMeetings(userId, { q: "teste" });
    expect(listed.some((item) => item.id === meeting.id)).toBe(true);

    const updated = await updateMeetingForUser(userId, meeting.id, {
      status: "COMPLETED",
      durationSeconds: 120,
    });
    expect(updated.status).toBe("COMPLETED");
    expect(updated.durationSeconds).toBe(120);

    await expect(getMeetingForUser(otherUserId, meeting.id)).rejects.toBeInstanceOf(MeetingError);

    await deleteMeetingForUser(userId, meeting.id);
    await expect(getMeetingForUser(userId, meeting.id)).rejects.toBeInstanceOf(MeetingError);
  });
});
