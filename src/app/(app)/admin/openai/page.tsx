import { OpenAiBillingPanel } from "@/components/admin/openai-billing-panel";

export default function AdminOpenAiPage() {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-medium text-primary">OpenAI</p>
        <h1 className="font-serif text-4xl tracking-tight">Gasto e limite</h1>
      </div>
      <OpenAiBillingPanel />
    </div>
  );
}
