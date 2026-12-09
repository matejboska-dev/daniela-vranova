"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import {
  DropZone,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/ui/TextField";
import { cn } from "@/lib/cn";
import type { Content, Locale } from "@/content";

const CONTACT_ENDPOINT = "/api/contact";

type Status = "idle" | "sending" | "success" | "error";

/**
 * Odesílání jde přes vlastní API route `/api/contact`, která na serveru
 * předá poptávku i přiložené soubory do Resendu (`RESEND_API_KEY`).
 */
export function ContactForm({
  contact,
  locale,
}: {
  contact: Content["contact"];
  locale: Locale;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const [files, setFiles] = useState<File[]>([]);
  const formRef = useRef<HTMLFormElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");

    const formData = new FormData(event.currentTarget);
    // Soubory z drag & dropu i file pickeru držíme v React stavu, protože
    // nativní <input type="file"> neumožňuje spolehlivě skládat a mazat položky.
    formData.delete("dokument");
    for (const file of files) {
      formData.append("dokument", file);
    }

    try {
      const response = await fetch(CONTACT_ENDPOINT, {
        method: "POST",
        body: formData,
      });
      const result = (await response.json()) as { success?: boolean };

      if (response.ok && result.success) {
        setStatus("success");
        setFiles([]);
        formRef.current?.reset();
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className={cn(
        "space-y-6 rounded-[32px] border border-white/15 bg-white/[0.07] p-6",
        "shadow-[0_25px_70px_-20px_rgba(0,0,0,0.55),inset_0_1px_0_0_rgba(255,255,255,0.25)]",
        "backdrop-blur-2xl sm:p-8 md:p-10 lg:col-span-7",
      )}
    >
      <input
        type="hidden"
        name="subject"
        value={
          locale === "en"
            ? "New enquiry from soudni-anglictina.cz/en"
            : "Nová poptávka z webu soudni-anglictina.cz"
        }
      />

      {/* Honeypot — bot pole vyplní, člověk ho nevidí ani neslyší. */}
      <input
        type="checkbox"
        name="botcheck"
        tabIndex={-1}
        autoComplete="off"
        className="sr-only"
      />

      <div className="grid gap-6 sm:grid-cols-2">
        <TextField
          id="contact-name"
          name="name"
          label={contact.fields.name.label}
          placeholder={contact.fields.name.placeholder}
          autoComplete="name"
          required
        />
        <TextField
          id="contact-email"
          name="email"
          type="email"
          label={contact.fields.email.label}
          placeholder={contact.fields.email.placeholder}
          autoComplete="email"
          required
        />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <SelectField
          id="contact-document"
          name="typ-dokumentu"
          label={contact.fields.documentType.label}
          placeholder={contact.fields.documentType.placeholder}
          options={contact.fields.documentType.options}
        />
        {/*
         * type="date" otevře nativní kalendář na mobilu i na desktopu.
         * Vlastní datepicker by přidal knihovnu kvůli jednomu poli.
         */}
        <TextField
          id="contact-deadline"
          name="termin"
          type="date"
          label={contact.fields.deadline.label}
          hint={contact.fields.deadline.hint}
        />
      </div>

      <TextAreaField
        id="contact-message"
        name="message"
        label={contact.fields.message.label}
        placeholder={contact.fields.message.placeholder}
        required
      />

      <DropZone
        id="contact-upload"
        label={contact.upload.label}
        dropText={contact.upload.dropText}
        hint={contact.upload.hint}
        files={files}
        onFilesChange={setFiles}
        locale={locale}
      />

      <div className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center">
        <Button
          type="submit"
          disabled={status === "sending"}
          className="w-full disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
        >
          {status === "sending" ? contact.status.sending : contact.submitLabel}
        </Button>

        {/* Stejný důvod jako v sekci O mně: muted na `--bg-alt` je 4,21 : 1. */}
        <p className="max-w-[38ch] text-small text-ink-2 [.on-deep_&]:text-on-deep-2">
          {contact.privacyNote}{" "}
          <a
            href={locale === "en" ? "/privacy-policy" : "/ochrana-osobnich-udaju"}
            className="underline underline-offset-2 transition-colors hover:text-on-deep"
          >
            {locale === "en" ? "Read the privacy policy." : "Přečíst zásady ochrany osobních údajů."}
          </a>
        </p>
      </div>

      {status === "success" ? (
        <p
          role="status"
          className="rounded-md bg-white px-4 py-3 text-small font-medium text-success"
        >
          {contact.status.success}
        </p>
      ) : null}

      {status === "error" ? (
        <p
          role="alert"
          className="rounded-md bg-white px-4 py-3 text-small font-medium text-error"
        >
          {contact.status.error}
        </p>
      ) : null}
    </form>
  );
}
