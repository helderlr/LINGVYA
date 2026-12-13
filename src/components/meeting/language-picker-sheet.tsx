"use client";

import { Check, X } from "lucide-react";

import { CONVERSATION_LANGUAGES } from "@/lib/ai/conversation-languages";
import { cn } from "@/lib/utils";

export function LanguagePickerSheet({
  open,
  title,
  selected,
  exclude,
  allowAll,
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  selected: string;
  exclude?: string;
  allowAll?: boolean;
  onSelect: (code: string) => void;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#1c1630] text-white">
      <header className="flex items-center justify-between px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <h2 className="flex-1 text-center text-lg font-semibold">{title}</h2>
        <button type="button" onClick={onClose} className="absolute right-3 rounded-full p-2" aria-label="Fechar">
          <X className="size-5" />
        </button>
      </header>
      <ul className="flex-1 overflow-y-auto px-3 pb-[env(safe-area-inset-bottom)]">
        {allowAll ? (
          <li>
            <button
              type="button"
              onClick={() => {
                onSelect("all");
                onClose();
              }}
              className={cn(
                "flex min-h-14 w-full items-center gap-3 border-b border-white/10 px-3 text-left",
                selected === "all" ? "text-cyan-200" : "text-white",
              )}
            >
              <span className="w-8 text-center text-lg" aria-hidden="true">
                •
              </span>
              <span className="flex-1 text-base">Todos</span>
              {selected === "all" ? <Check className="size-5 text-cyan-300" /> : null}
            </button>
          </li>
        ) : null}
        {CONVERSATION_LANGUAGES.map((language) => {
          const disabled = language.code === exclude;
          const active = language.code === selected;
          return (
            <li key={language.code}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  onSelect(language.code);
                  onClose();
                }}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 border-b border-white/10 px-3 text-left",
                  active ? "text-cyan-200" : "text-white",
                  disabled ? "opacity-30" : "",
                )}
              >
                <span className="text-2xl" aria-hidden="true">
                  {language.flag}
                </span>
                <span className="flex-1 text-base">{language.label}</span>
                {active ? <Check className="size-5 text-cyan-300" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
