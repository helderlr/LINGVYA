/** Limites ativos só quando USAGE_LIMITS_ENABLED=true. */
export function areUsageLimitsEnabled(): boolean {
  return process.env.USAGE_LIMITS_ENABLED === "true";
}

export function defaultPlanCode(): string {
  return process.env.DEFAULT_PLAN_CODE?.trim() || "internal_test";
}

/**
 * Regra de minutos faturáveis (V1):
 * - `captured_seconds`: Meeting.durationSeconds persistido no servidor ao finalizar.
 * - Não usa contadores do browser.
 * - Tokens de IA e bytes de áudio confirmado no Spaces entram em métricas separadas.
 */
export const BILLABLE_MEETING_RULE =
  "Minutos faturáveis = duração da reunião (durationSeconds) registrada no servidor ao concluir. Tokens de IA e armazenamento são métricas aparte.";
