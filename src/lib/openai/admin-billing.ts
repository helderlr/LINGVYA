const OPENAI_BASE = "https://api.openai.com/v1";
const CACHE_MS = 60_000;

export type OpenAiSpendLimit = {
  thresholdUsd: number;
  currency: string;
  interval: string;
  enforcing: boolean;
};

export type OpenAiSpendAlert = {
  id: string;
  thresholdUsd: number;
  currency: string;
  interval: string;
};

export type OpenAiProjectBilling = {
  id: string;
  name: string;
  spentUsd: number;
  limit: OpenAiSpendLimit | null;
  limitError: string | null;
  alerts: OpenAiSpendAlert[];
  alertsError: string | null;
};

export type OpenAiBillingSnapshot = {
  configured: boolean;
  fetchedAt: string;
  periodStart: string;
  periodEnd: string;
  resetsInDays: number;
  organizationSpentUsd: number;
  organizationLimit: OpenAiSpendLimit | null;
  organizationLimitError: string | null;
  projects: OpenAiProjectBilling[];
  selectedProjectId: string | null;
  daily: Array<{ day: string; amountUsd: number }>;
  byLineItem: Array<{ name: string; amountUsd: number }>;
};

export class OpenAiBillingError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
    this.name = "OpenAiBillingError";
  }
}

type CostBucket = {
  start_time: number;
  results?: Array<{
    amount?: { value?: number; currency?: string };
    line_item?: string | null;
    project_id?: string | null;
  }>;
};

type LimitRaw = {
  threshold_amount?: number;
  currency?: string;
  interval?: string;
  enforcement?: { status?: string };
};

let cache: { at: number; data: OpenAiBillingSnapshot } | null = null;

function adminKey() {
  return process.env.OPENAI_ADMIN_KEY?.trim() || "";
}

function configuredProjectId() {
  return process.env.OPENAI_PROJECT_ID?.trim() || "";
}

export function isOpenAiAdminConfigured() {
  return Boolean(adminKey());
}

function monthWindow(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const resetsInDays = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86_400_000));
  return { start, end, resetsInDays };
}

function centsToUsd(cents: number) {
  return cents / 100;
}

async function openaiRequest(path: string, query?: URLSearchParams) {
  const key = adminKey();
  if (!key) {
    throw new OpenAiBillingError("OPENAI_ADMIN_KEY não está definida no servidor.", 503);
  }
  const url = `${OPENAI_BASE}${path}${query && [...query.keys()].length > 0 ? `?${query}` : ""}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
  });
  const body = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
  return { response, body };
}

function billingError(status: number, message?: string) {
  const detail = message?.slice(0, 180);
  if (status === 401) {
    return new OpenAiBillingError("A chave de administrador da OpenAI foi recusada.", 502);
  }
  if (status === 403) {
    return new OpenAiBillingError(
      "A chave de administrador não tem permissão para ler custos ou limites. Use uma chave Read only com acesso a Usage e Organization.",
      502,
    );
  }
  return new OpenAiBillingError(detail || `A OpenAI respondeu HTTP ${status}.`, 502);
}

async function openaiGet<T>(path: string, query?: URLSearchParams): Promise<T> {
  const { response, body } = await openaiRequest(path, query);
  if (!response.ok) {
    throw billingError(response.status, body.error?.message);
  }
  return body as T;
}

async function getOptional<T>(path: string): Promise<{ data: T | null; error: string | null }> {
  const { response, body } = await openaiRequest(path);
  if (response.status === 404) {
    return { data: null, error: null };
  }
  if (!response.ok) {
    return { data: null, error: billingError(response.status, body.error?.message).message };
  }
  return { data: body as T, error: null };
}

function parseLimit(raw: LimitRaw | null): OpenAiSpendLimit | null {
  if (!raw || raw.threshold_amount == null) return null;
  return {
    thresholdUsd: centsToUsd(raw.threshold_amount),
    currency: raw.currency ?? "USD",
    interval: raw.interval ?? "month",
    enforcing: raw.enforcement?.status === "enforcing",
  };
}

async function listProjects() {
  const projects: Array<{ id: string; name: string }> = [];
  let after: string | null = null;
  for (let page = 0; page < 5; page += 1) {
    const query = new URLSearchParams({ limit: "100", include_archived: "false" });
    if (after) query.set("after", after);
    const data = await openaiGet<{
      data?: Array<{ id: string; name?: string | null }>;
      has_more?: boolean;
      last_id?: string | null;
    }>("/organization/projects", query);
    for (const project of data.data ?? []) {
      projects.push({ id: project.id, name: project.name?.trim() || project.id });
    }
    if (!data.has_more || !data.last_id) break;
    after = data.last_id;
  }
  return projects;
}

async function listCosts(start: Date, end: Date, groupBy?: string, projectId?: string) {
  const buckets: CostBucket[] = [];
  let page: string | null = null;
  for (let i = 0; i < 8; i += 1) {
    const query = new URLSearchParams({
      start_time: String(Math.floor(start.getTime() / 1000)),
      end_time: String(Math.floor(end.getTime() / 1000)),
      bucket_width: "1d",
      limit: "31",
    });
    if (groupBy) query.append("group_by", groupBy);
    if (projectId) query.append("project_ids", projectId);
    if (page) query.set("page", page);
    const data = await openaiGet<{ data?: CostBucket[]; has_more?: boolean; next_page?: string | null }>(
      "/organization/costs",
      query,
    );
    buckets.push(...(data.data ?? []));
    if (!data.has_more || !data.next_page) break;
    page = data.next_page;
  }
  return buckets;
}

function sumResults(buckets: CostBucket[], projectId?: string) {
  let total = 0;
  for (const bucket of buckets) {
    for (const result of bucket.results ?? []) {
      if (projectId && result.project_id && result.project_id !== projectId) continue;
      const value = Number(result.amount?.value ?? 0);
      if (Number.isFinite(value)) total += value;
    }
  }
  return total;
}

export async function getOpenAiBillingSnapshot(force = false): Promise<OpenAiBillingSnapshot> {
  if (!isOpenAiAdminConfigured()) {
    throw new OpenAiBillingError(
      "Defina OPENAI_ADMIN_KEY no servidor (chave sk-admin- somente leitura) para ver o gasto oficial da OpenAI.",
      503,
    );
  }
  if (!force && cache && Date.now() - cache.at < CACHE_MS) {
    return cache.data;
  }

  const { start, end, resetsInDays } = monthWindow();
  const projects = await listProjects();
  const wanted = configuredProjectId();
  const visible = wanted ? projects.filter((project) => project.id === wanted) : projects;
  if (wanted && visible.length === 0) {
    throw new OpenAiBillingError(`Projeto ${wanted} não foi encontrado na organização da OpenAI.`, 404);
  }
  const selectedId = wanted || (visible.length === 1 ? visible[0]!.id : null);

  const [orgCosts, projectCosts, detailCosts, lineCosts, orgLimitRaw] = await Promise.all([
    listCosts(start, end),
    listCosts(start, end, "project_id"),
    listCosts(start, end, undefined, selectedId ?? undefined),
    listCosts(start, end, "line_item", selectedId ?? undefined),
    getOptional<LimitRaw>("/organization/spend_limit"),
  ]);

  const projectRows: OpenAiProjectBilling[] = [];
  for (const project of visible) {
    const [limitRaw, alertsRaw] = await Promise.all([
      getOptional<LimitRaw>(`/organization/projects/${project.id}/spend_limit`),
      getOptional<{
        data?: Array<{ id: string; threshold_amount?: number; currency?: string; interval?: string }>;
      }>(`/organization/projects/${project.id}/spend_alerts`),
    ]);
    projectRows.push({
      id: project.id,
      name: project.name,
      spentUsd: sumResults(projectCosts, project.id),
      limit: parseLimit(limitRaw.data),
      limitError: limitRaw.error,
      alerts: (alertsRaw.data?.data ?? []).map((alert) => ({
        id: alert.id,
        thresholdUsd: centsToUsd(alert.threshold_amount ?? 0),
        currency: alert.currency ?? "USD",
        interval: alert.interval ?? "month",
      })),
      alertsError: alertsRaw.error,
    });
  }

  const daily = detailCosts.map((bucket) => ({
    day: new Date(bucket.start_time * 1000).toISOString().slice(0, 10),
    amountUsd: sumResults([bucket]),
  }));

  const lineMap = new Map<string, number>();
  for (const bucket of lineCosts) {
    for (const result of bucket.results ?? []) {
      const name = result.line_item?.trim() || "Outros";
      const value = Number(result.amount?.value ?? 0);
      if (!Number.isFinite(value)) continue;
      lineMap.set(name, (lineMap.get(name) ?? 0) + value);
    }
  }

  const snapshot: OpenAiBillingSnapshot = {
    configured: true,
    fetchedAt: new Date().toISOString(),
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    resetsInDays,
    organizationSpentUsd: sumResults(orgCosts),
    organizationLimit: parseLimit(orgLimitRaw.data),
    organizationLimitError: orgLimitRaw.error,
    projects: projectRows,
    selectedProjectId: selectedId,
    daily,
    byLineItem: [...lineMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([name, amountUsd]) => ({ name, amountUsd })),
  };

  cache = { at: Date.now(), data: snapshot };
  return snapshot;
}
