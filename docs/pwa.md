# PWA (Etapa H)

## Manifest

- `/manifest.webmanifest` — nome LINGVYA, `standalone`, tema `#0f766e`
- Ícones em `/icons/icon-192.png`, `/icons/icon-512.png` (gerados por `node scripts/generate-pwa-icons.mjs`)

## Service worker

- `/sw.js` registrado por `RegisterServiceWorker`
- Precache: offline + manifest + ícones
- **Network-only** para `/api/*`, `/historico`, `/reunioes`, `/configuracoes`, `/compartilhado`
- Cache-first só para `/_next/static` e `/icons`
- Navegação: network-first com fallback `/offline.html` (sem dados privados)
- iOS: não prometemos captura contínua em background/aba suspensa

## Instalação

- Chrome/Edge: prompt `beforeinstallprompt` (banner opcional)
- Safari iOS: adicionar à Tela de Início manualmente
- Requer HTTPS (ou localhost)

## Testes manuais sugeridos

1. Desktop Chrome: instalar e reabrir como janela standalone
2. Android Chrome: instalar e abrir atalho
3. iPhone Safari: Tela de Início; confirmar aviso de suspensão na sala
4. DevTools → Application → Cache: confirmar ausência de respostas `/api/meetings`
