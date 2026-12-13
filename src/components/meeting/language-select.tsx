"use client";

import { useId, useState } from "react";

import { LanguagePickerSheet } from "@/components/meeting/language-picker-sheet";
import { conversationLanguage } from "@/lib/ai/conversation-languages";
import { cn } from "@/lib/utils";

export function LanguageSelect({
  id,
  value,
  onChange,
  exclude,
  disabled,
  allowAll,
  title = "Idioma",
}: {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  exclude?: string;
  disabled?: boolean;
  allowAll?: boolean;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const fallbackId = useId();
  const fieldId = id ?? fallbackId;
  const language = value === "all" ? null : conversationLanguage(value);

  return (
    <>
      <button
        id={fieldId}
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          "flex h-12 w-full items-center gap-3 rounded-xl border border-input bg-card px-3 text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        )}
      >
        {language ? (
          <>
            <span className="text-xl leading-none" aria-hidden="true">
              {language.flag}
            </span>
            <span className="min-w-0 flex-1 truncate">{language.label}</span>
          </>
        ) : (
          <span className="flex-1">Todos</span>
        )}
        <span className="text-muted-foreground" aria-hidden="true">
          ▾
        </span>
      </button>
      <LanguagePickerSheet
        open={open}
        title={title}
        selected={value}
        exclude={exclude}
        allowAll={allowAll}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
