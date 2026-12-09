"use client";

import {
  useRef,
  useState,
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type DragEvent,
  type ReactNode,
} from "react";
import { ChevronIcon } from "./ChevronIcon";
import { Icon } from "./Icon";
import { cn } from "@/lib/cn";

/*
 * Label je vždy nad polem, nikdy jen placeholder. Placeholder zmizí ve chvíli,
 * kdy člověk začne psát, a v delším formuláři pak nikdo neví, co kam vyplňoval.
 */
const fieldStyles = cn(
  "w-full rounded-md border border-line-strong bg-white px-4 text-body text-ink",
  "placeholder:text-ink-muted transition duration-150",
  "focus:border-accent focus:shadow-[var(--focus-ring)] focus:outline-none",
  "focus-visible:outline-none",
);

type FieldShellProps = {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
};

function FieldShell({ id, label, hint, children, className }: FieldShellProps) {
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="mb-2 block text-small font-medium text-ink [.on-deep_&]:text-on-deep"
      >
        {label}
      </label>
      {children}
      {hint ? (
        <p className="mt-2 text-small text-ink-muted [.on-deep_&]:text-on-deep-2">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = {
  id: string;
  label: string;
  hint?: string;
} & ComponentPropsWithoutRef<"input">;

/** Jednořádkové pole formuláře, výška 52 px. */
export function TextField({
  id,
  label,
  hint,
  className,
  ...props
}: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint}>
      <input
        id={id}
        className={cn(fieldStyles, "h-[var(--control-h)]", className)}
        {...props}
      />
    </FieldShell>
  );
}

type SelectFieldProps = {
  id: string;
  label: string;
  hint?: string;
  placeholder?: string;
  options: readonly string[];
} & Omit<ComponentPropsWithoutRef<"select">, "children">;

/**
 * Výběr typu dokumentu. Nativní `<select>`, ne vlastní dropdown — na mobilu
 * otevře systémový picker, funguje z klávesnice a nepotřebuje JavaScript.
 * Šipka je vlastní, proto `appearance-none` a odsazení zprava.
 */
export function SelectField({
  id,
  label,
  hint,
  placeholder,
  options,
  className,
  ...props
}: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint}>
      <div className="relative">
        <select
          id={id}
          defaultValue=""
          className={cn(
            fieldStyles,
            "h-[var(--control-h)] appearance-none pr-12",
            /* Prázdná hodnota se sází jako placeholder, ne jako vyplněný text. */
            "[&:invalid]:text-ink-muted",
            className,
          )}
          required
          {...props}
        >
          {placeholder ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}

          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        <ChevronIcon
          direction="down"
          className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-ink-muted"
        />
      </div>
    </FieldShell>
  );
}

type TextAreaFieldProps = {
  id: string;
  label: string;
  hint?: string;
} & ComponentPropsWithoutRef<"textarea">;

/** Víceřádkové pole formuláře, minimální výška 140 px. */
export function TextAreaField({
  id,
  label,
  hint,
  className,
  ...props
}: TextAreaFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint}>
      <textarea
        id={id}
        rows={5}
        className={cn(fieldStyles, "min-h-35 resize-y py-3.5", className)}
        {...props}
      />
    </FieldShell>
  );
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);
const ALLOWED_EXTENSIONS = /\.(pdf|jpe?g|png)$/i;

function isAllowedFile(file: File): boolean {
  return ALLOWED_MIME_TYPES.has(file.type) || ALLOWED_EXTENSIONS.test(file.name);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type DropZoneProps = {
  id: string;
  label: string;
  dropText: string;
  hint?: string;
  files: File[];
  onFilesChange: (files: File[]) => void;
  locale?: "cs" | "en";
};

/**
 * Drop zóna pro sken dokumentu.
 *
 * Přerušovaná linka v `--border-strong`, radius 12 px jako u karty. Podporuje
 * přetažení souborů (drag & drop) i výběr kliknutím. Soubory drží rodič
 * ve stavu (`ContactForm.tsx`) a při odeslání je přiloží do `FormData`
 * pro `/api/contact` (Resend).
 */
export function DropZone({
  id,
  label,
  dropText,
  hint,
  files,
  onFilesChange,
  locale = "cs",
}: DropZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const dragDepthRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  function addFiles(incoming: FileList | File[]) {
    const next = [...files];
    const rejected: string[] = [];

    for (const file of Array.from(incoming)) {
      if (!isAllowedFile(file)) {
        rejected.push(
          locale === "en"
            ? `${file.name}: unsupported format (PDF, JPG or PNG only).`
            : `${file.name}: nepodporovaný formát (jen PDF, JPG nebo PNG).`,
        );
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        rejected.push(
          locale === "en"
            ? `${file.name}: exceeds 10 MB limit.`
            : `${file.name}: překračuje limit 10 MB.`,
        );
        continue;
      }
      const duplicate = next.some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified,
      );
      if (!duplicate) {
        next.push(file);
      }
    }

    setFileError(rejected.length > 0 ? rejected[0] : null);
    onFilesChange(next);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files && event.target.files.length > 0) {
      addFiles(event.target.files);
    }
    // Reset inputu, aby šlo znovu vybrat stejný soubor po jeho odebrání.
    event.target.value = "";
  }

  function handleDragEnter(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current += 1;
    if (event.dataTransfer.types.includes("Files")) {
      setIsDragging(true);
    }
  }

  function handleDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
    if (!isDragging) {
      setIsDragging(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);

    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      addFiles(event.dataTransfer.files);
    }
  }

  function handleRemove(indexToRemove: number) {
    setFileError(null);
    onFilesChange(files.filter((_, index) => index !== indexToRemove));
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  return (
    <div>
      <span className="mb-2 block text-small font-medium text-ink [.on-deep_&]:text-on-deep">
        {label}
      </span>

      {/* Bílá plocha zóny je nezávislá na tónu sekce, obsah uvnitř proto
          nedostává [.on-deep_&] variantu — jen popisek nad ní, mimo bílý box. */}
      <label
        htmlFor={id}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3",
          "rounded-lg border border-dashed border-line-strong bg-white",
          "px-6 py-10 text-center transition duration-150",
          "hover:border-accent hover:bg-accent-soft/40",
          "focus-within:border-accent focus-within:shadow-[var(--focus-ring)]",
          isDragging && "border-accent bg-accent-soft/60 shadow-[var(--focus-ring)]",
        )}
      >
        <Icon name="upload" className="size-7 text-accent" />

        <span className="text-body text-ink">{dropText}</span>

        {hint ? <span className="text-small text-ink-muted">{hint}</span> : null}

        <input
          ref={inputRef}
          id={id}
          name="dokument"
          type="file"
          multiple
          accept="application/pdf,image/jpeg,image/png"
          onChange={handleChange}
          className="sr-only"
        />
      </label>

      {fileError ? (
        <p role="alert" className="mt-2 rounded-md bg-white px-3 py-2 text-small font-medium text-error">
          {fileError}
        </p>
      ) : null}

      {files.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${file.size}-${file.lastModified}`}
              className="flex items-center justify-between gap-3 rounded-md border border-line-strong bg-white px-3.5 py-2.5 text-small text-ink"
            >
              <span className="min-w-0 truncate font-medium">
                {file.name}{" "}
                <span className="font-normal text-ink-muted">
                  ({formatFileSize(file.size)})
                </span>
              </span>
              <button
                type="button"
                onClick={() => handleRemove(index)}
                aria-label={
                  locale === "en" ? `Remove ${file.name}` : `Odebrat ${file.name}`
                }
                className="shrink-0 rounded px-2 py-0.5 text-small font-medium text-ink-muted transition-colors hover:bg-accent-soft/50 hover:text-ink"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
