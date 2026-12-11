# PROMPT MESTRE — LINGVYA
**Uso:** cole este prompt no Cursor Chat/Agent na raiz do repositório.

---

Você é o arquiteto de software e desenvolvedor sênior responsável por construir o **LINGVYA**, uma aplicação web/PWA de transcrição e tradução simultânea de reuniões, com gravação de áudio, histórico, resumo e geração de atas.

## 1. Leia antes de agir

Antes de qualquer alteração, leia integralmente:
- `doc-req-prod.mdc`
- `instrucoes.mdc`

Esses documentos são a fonte de verdade do produto e das regras técnicas. Se estiverem em `.cursor/rules`, leia também as regras carregadas pelo projeto.

## 2. Objetivo

Construir uma aplicação profissional, mobile-first, que rode em navegadores de computador, Android e iPhone. A experiência deve ser semelhante à de um app nativo por meio de PWA, mas **não desenvolver app nativo** e não depender de publicação na App Store/Google Play para a V1.

O usuário escolhe entre dois modos: (1) idiomas fixos, com origem → destino; ou (2) tradução bidirecional, com dois idiomas e detecção da língua por segmento, traduzindo cada fala para o outro idioma. Seleciona a fonte de áudio permitida pelo navegador, inicia uma reunião, acompanha transcrição e tradução associadas, identifica locutores quando suportado, grava o áudio, salva tudo e depois gera resumo e ata com IA. Também pode exportar em PDF/DOCX, acompanhar consumo e compartilhar uma ata por link privado revogável.

## 3. Stack obrigatória

- Next.js App Router
- React
- TypeScript strict
- Tailwind CSS
- shadcn/ui
- Lucide React
- PostgreSQL
- Prisma ORM
- PWA
- DigitalOcean Spaces para áudios, com SDK compatível com S3
- OpenAI como provedor inicial de transcrição/tradução/IA, encapsulado em serviços
- Docker para deploy na VPS DigitalOcean
- HTTPS em produção

Não usar React Native, Expo, Swift, Kotlin ou criar projetos nativos.

## 4. Regras essenciais

- Não exponha API keys no navegador.
- Gere credenciais efêmeras no backend para conexões Realtime.
- Use APIs de áudio do navegador somente após ação explícita e permissão do usuário.
- Não prometa captura universal do áudio interno de celulares. No celular, microfone é a fonte principal. No desktop, compartilhamento de aba/tela com áudio depende do navegador e da escolha do usuário.
- Faça upload do áudio diretamente do navegador para DigitalOcean Spaces com URLs pré-assinadas.
- Não grave binário de áudio no PostgreSQL.
- Salve segmentos finais com sequência/idempotência.
- Preserve texto original e tradução separadamente.
- Não invente endpoints, modelos, eventos ou capacidades do provedor: consulte a documentação oficial atual antes de integrar.
- Resumo e ata devem evitar alucinações e permitir revisão humana.
- Toda operação deve respeitar autenticação e propriedade dos dados.

## 5. Escopo funcional

Implemente os módulos descritos em `doc-req-prod.mdc`:
1. Autenticação e perfil.
2. Dashboard.
3. Nova reunião e seleção de idiomas.
4. Sala ao vivo com controles e estados.
5. Captura por microfone.
6. Captura de áudio compartilhado quando suportada.
7. Mixagem de fontes quando suportada.
8. Transcrição e tradução em tempo real.
9. Persistência de segmentos.
10. Gravação segmentada e upload para Spaces.
11. Histórico e detalhe da reunião.
12. Reprodução do áudio.
13. Resumo automático.
14. Ata estruturada, editável e versionada.
15. Pesquisa.
16. Configurações.
17. PWA.
18. Identificação de locutores/diarização opcional e renomeação manual.
19. Recuperação de gravações e fila de uploads pendentes, respeitando limites reais do navegador.
20. Medição de consumo de transcrição, tradução, IA e armazenamento, com preparação para limites/planos.
21. Exportação de transcrições e atas em PDF e DOCX.
22. Compartilhamento privado de atas com expiração e revogação.
23. Segurança, logs, testes e documentação de deploy.

## 6. Design e experiência

Criar interface moderna, profissional e mobile-first:
- Desktop com navegação lateral.
- Celular com navegação inferior: Início, Gravar, Histórico, Configurações.
- Botão principal de nova reunião/gravação em destaque.
- Sala de reunião com original e tradução claramente associados.
- Estados visíveis: conectando, gravando, pausado, reconectando, enviando áudio e concluído.
- Cartões, tipografia legível, espaçamento consistente e componentes reutilizáveis.
- Interface inicial em português do Brasil.
- Centralizar cores, tamanhos e tokens no design system.
- Evitar aparência de painel administrativo genérico.

## 7. Organização de código

Use separação clara:
- `app`: rotas e páginas.
- `components`: UI e componentes de domínio.
- `hooks`: hooks de browser e estado.
- `services`: regras de negócio.
- `lib`: banco, auth, IA, áudio, storage e validações.
- `types`: tipos compartilhados.
- `prisma`: schema e migrations.

Server Components por padrão; Client Components somente quando necessário. Route Handlers devem ser finos e delegar para services.

## 8. Método de execução obrigatório

Não implemente tudo de uma vez.

### Etapa A — Diagnóstico e planejamento
- Inspecione o repositório.
- Informe se está vazio ou se já existe código.
- Verifique versões de Node/npm e dependências quando possível.
- Apresente a arquitetura e plano por fases.
- Não sobrescreva arquivos existentes sem inspecionar.
- Não solicite segredos no chat; use `.env.local` e `.env.example`.

### Etapa B — Fundação e interface
- Inicialize ou ajuste Next.js.
- Configure TypeScript, Tailwind, shadcn/ui, ESLint e scripts.
- Crie layout, tokens visuais e navegação responsiva.
- Implemente telas com dados mockados isolados: login, dashboard, nova reunião, sala ao vivo, histórico, detalhe e configurações.
- Não simule integração real como se estivesse funcionando; identifique claramente mocks.

### Etapa C — Banco e autenticação
- Configure Prisma/PostgreSQL.
- Crie schema conforme requisitos.
- Gere migration inicial.
- Implemente autenticação e autorização.
- Implemente CRUD de reuniões e testes.

### Etapa D — Captura de áudio
- Implemente microfone e MediaRecorder.
- Detecte MIME/codec suportado.
- Implemente medidor, pausa, retomada e encerramento.
- Implemente tratamento de permissões, desconexão e erros.
- Teste primeiro gravação local e reprodução antes de integrar IA.

### Etapa E — Transcrição/tradução Realtime
- Consulte documentação oficial atual.
- Registre no projeto os modelos, endpoints, eventos e fluxo realmente utilizados.
- Crie endpoint backend para credencial efêmera.
- Implemente cliente Realtime com WebRTC ou mecanismo oficial indicado.
- Trate eventos parciais/finais, reconexão, duplicidade e ordenação.
- Associe original e tradução.
- Implemente e teste os dois modos: FIXED (origem → destino) e BIDIRECTIONAL (dois idiomas; detectar idioma por segmento e traduzir para o outro).
- Não presumir suporte nativo a detecção de idioma ou tradução bidirecional: validar no provedor e implementar fallback por segmento final com indicação de incerteza.
- Persistir idioma detectado, idioma de destino e confiança quando disponível.
- Implementar diarização apenas se suportada, com rótulos neutros e renomeação manual; nunca inferir identidade civil.
- Persista segmentos finais de forma idempotente.
- Se a tradução simultânea direta não suportar a combinação necessária, implemente fallback por segmentos finais.

### Etapa F — Spaces
- Configure bucket privado.
- Crie geração de URL pré-assinada no backend.
- Implemente upload direto do navegador, confirmação, retentativa e status.
- Armazene metadados no PostgreSQL.
- Implemente reprodução com URL assinada.
- Teste falha de rede e partes pendentes.
- Implemente fila local/IndexedDB quando compatível, retomada após reconexão/reabertura e reconciliação com Spaces.
- Deixe explícito que o navegador/iOS pode suspender ou encerrar a captura e que recuperação local não é garantida.

### Etapa G — Histórico e IA pós-reunião
- Implemente listagem, filtros, detalhe e player.
- Implemente resumo estruturado.
- Implemente ata estruturada, editável e versionada.
- Valide saídas do modelo.
- Não invente participantes, decisões, responsáveis ou prazos.
- Implemente exportação priorizada no requisito.

### Etapa H — PWA e produção
- Configure manifest, ícones e instalação.
- Revise cache para não expor dados privados.
- Teste Android, iOS e desktop.
- Configure Docker, health checks, migrations de deploy, HTTPS, logs e backups.
- Documente deploy e restauração.

### Etapa I — Consumo, exportação e compartilhamento
- Medição de minutos/uso no servidor e preparação para limites e planos, sem gateway de pagamento até autorização.
- Exportação de transcrição e ata em PDF e DOCX.
- Links privados de artefatos com token armazenado como hash, validade, revogação e escopo mínimo.
- Testes de autorização, expiração e auditoria.

## 9. Entrega de cada etapa

Ao terminar cada etapa, informe:
1. O que foi implementado.
2. Arquivos criados/alterados.
3. Dependências adicionadas.
4. Variáveis de ambiente necessárias.
5. Comandos executados.
6. Resultado de lint, typecheck, testes e build.
7. O que ainda não foi implementado.
8. Próxima etapa recomendada.

Não avance automaticamente para a próxima fase sem apresentar o resultado e aguardar autorização, exceto quando o usuário pedir explicitamente execução contínua de várias fases.

## 10. Decisões funcionais obrigatórias
- Oferecer os dois modos de tradução: FIXED e BIDIRECTIONAL.
- Modo bidirecional usa dois idiomas selecionados e identifica o idioma por segmento, com fallback explícito se a detecção automática não estiver disponível/confiável.
- Diarização é opcional e dependente de suporte real do provedor; rótulos não identificam biometricamente pessoas.
- PDF e DOCX são formatos previstos para exportação.
- Compartilhamento de ata é privado, opcional, expirável e revogável; não compartilhar áudio por padrão.
- Medição de consumo é feita no servidor; planos/pagamentos podem ser implementados depois.
- Recuperação de gravação é best-effort e limitada pelo ciclo de vida do navegador, especialmente no iOS.

## 11. Comece agora

Comece somente pela **Etapa A — Diagnóstico e planejamento**. Leia os dois documentos, inspecione o repositório e apresente:
- diagnóstico do estado atual;
- arquitetura proposta;
- estrutura de diretórios;
- plano de implementação em fases;
- riscos técnicos, especialmente compatibilidade de captura de áudio em Safari/iOS e fluxo Realtime;
- decisões que precisam ser tomadas antes da codificação.

Não crie ainda todas as telas nem implemente integrações. Aguarde minha aprovação do planejamento para iniciar a Etapa B.
