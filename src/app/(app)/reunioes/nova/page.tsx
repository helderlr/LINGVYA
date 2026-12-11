import type { Metadata } from "next";

import { NewMeetingForm } from "@/components/meeting/new-meeting-form";

export const metadata: Metadata = {
  title: "Nova reunião",
};

export default function NewMeetingPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm font-medium text-primary">Gravar</p>
        <h1 className="font-serif text-4xl tracking-tight">Nova reunião</h1>
        <p className="text-base leading-7 text-muted-foreground">
          Defina o modo, os dois idiomas e a fonte. A reunião é salva na conta; na sala você já pode gravar áudio localmente.
        </p>
      </div>
      <NewMeetingForm />
    </div>
  );
}
