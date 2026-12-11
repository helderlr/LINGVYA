/**
 * Política de cache do service worker.
 * Nunca cacheia APIs nem rotas autenticadas com dados privados.
 */

const PRIVATE_PATH_PREFIXES = [
  "/api/",
  "/historico",
  "/reunioes",
  "/configuracoes",
  "/compartilhado",
] as const;

const STATIC_PATH_PREFIXES = ["/_next/static/", "/icons/", "/offline"] as const;

export function shouldNeverCache(pathname: string): boolean {
  if (PRIVATE_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix))) {
    return true;
  }
  if (pathname.startsWith("/api")) {
    return true;
  }
  return false;
}

export function isStaticAssetPath(pathname: string): boolean {
  if (STATIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return true;
  }
  if (pathname === "/manifest.webmanifest" || pathname === "/sw.js") {
    return true;
  }
  if (/\.(?:js|css|svg|png|ico|woff2?)$/i.test(pathname) && !pathname.startsWith("/api/")) {
    return true;
  }
  return false;
}

export function describePwaCachePolicy(): string {
  return "Cache apenas shell/estáticos. APIs, histórico, salas e compartilhados sempre network-only.";
}
