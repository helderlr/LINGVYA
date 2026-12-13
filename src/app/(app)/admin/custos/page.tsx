import { CostsDashboard } from "@/components/admin/costs-dashboard";

export default function AdminCostsPage() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        ESTIMATED, PROVIDER_REPORTED, INTERNAL e CONFIRMED. Duplicados evitados por chave de idempotência.
      </p>
      <CostsDashboard />
    </div>
  );
}
