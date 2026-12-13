/**
 * Tradução ao vivo: a lógica de cliente/WebRTC fica em hooks/lib/ai.
 * Aqui expomos o contrato de segmentos usado após os eventos finais.
 */
export { listFinalSegments, upsertFinalSegment } from "@/lib/segments/service";
