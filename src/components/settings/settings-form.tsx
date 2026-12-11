"use client";

import { useState, type ReactNode } from "react";

import { LogoutButton } from "@/components/auth/logout-button";
import { MockBanner } from "@/components/layout/mock-banner";
import { ThemeToggle } from "@/components/theme-toggle";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { LANGUAGE_LIST_NOTICE, MOCK_LANGUAGES } from "@/lib/mocks/catalog";

export function SettingsForm({
  userName,
  userEmail,
}: {
  userName: string;
  userEmail: string;
}) {
  const [language, setLanguage] = useState("pt-BR");
  const [target, setTarget] = useState("en-US");
  const [mode, setMode] = useState("FIXED");
  const [pairA, setPairA] = useState("pt-BR");
  const [pairB, setPairB] = useState("es-ES");
  const [layout, setLayout] = useState("stacked");
  const [fontSize, setFontSize] = useState("18");
  const [autoScroll, setAutoScroll] = useState(true);
  const [recordByDefault, setRecordByDefault] = useState(true);

  return (
    <div className="space-y-6">
      <MockBanner>
        Preferências desta tela ficam só na memória do navegador até você recarregar. O tema claro ou escuro é a única opção guardada neste aparelho.
      </MockBanner>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">Idiomas</h2>
        <p className="text-sm text-muted-foreground">{LANGUAGE_LIST_NOTICE}</p>
        <Field label="Idioma padrão da interface" id="pref-language">
          <NativeSelect id="pref-language" value={language} onChange={(event) => setLanguage(event.target.value)}>
            {MOCK_LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Idioma de destino padrão" id="pref-target">
          <NativeSelect id="pref-target" value={target} onChange={(event) => setTarget(event.target.value)}>
            {MOCK_LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Modo de tradução padrão" id="pref-mode">
          <NativeSelect id="pref-mode" value={mode} onChange={(event) => setMode(event.target.value)}>
            <option value="FIXED">Idiomas fixos</option>
            <option value="BIDIRECTIONAL">Bidirecional</option>
          </NativeSelect>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Idioma A do par" id="pref-a">
            <NativeSelect id="pref-a" value={pairA} onChange={(event) => setPairA(event.target.value)}>
              {MOCK_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Idioma B do par" id="pref-b">
            <NativeSelect id="pref-b" value={pairB} onChange={(event) => setPairB(event.target.value)}>
              {MOCK_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">Exibição</h2>
        <Field label="Leitura da transcrição" id="pref-layout">
          <NativeSelect id="pref-layout" value={layout} onChange={(event) => setLayout(event.target.value)}>
            <option value="stacked">Original acima da tradução</option>
            <option value="focus-original">Só o original</option>
            <option value="focus-translation">Só a tradução</option>
          </NativeSelect>
        </Field>
        <Field label="Tamanho do texto" id="pref-font">
          <NativeSelect id="pref-font" value={fontSize} onChange={(event) => setFontSize(event.target.value)}>
            <option value="16">16</option>
            <option value="18">18</option>
            <option value="20">20</option>
            <option value="22">22</option>
          </NativeSelect>
        </Field>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="pref-scroll">Rolagem automática</Label>
          <Switch id="pref-scroll" checked={autoScroll} onCheckedChange={setAutoScroll} />
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">Gravação e aparência</h2>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label htmlFor="pref-record">Gravar áudio por padrão</Label>
            <p className="mt-1 text-sm text-muted-foreground">
              A escolha não liga o microfone.
            </p>
          </div>
          <Switch id="pref-record" checked={recordByDefault} onCheckedChange={setRecordByDefault} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Tema</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Claro ou escuro, guardado neste navegador.
            </p>
          </div>
          <ThemeToggle />
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">Conta</h2>
        <p className="text-sm leading-6">
          {userName}
          <span className="mt-1 block text-muted-foreground">{userEmail}</span>
        </p>
        <p className="text-sm leading-6 text-muted-foreground">
          Preferências de idioma ainda não são persistidas no perfil. Exclusão completa de dados entra
          depois do armazenamento de áudio.
        </p>
        <LogoutButton />
      </section>
    </div>
  );
}

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
