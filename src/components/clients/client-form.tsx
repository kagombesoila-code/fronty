"use client";

import React, { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { Client, ClientStatus, CreateClientInput } from "@/types";
import { normalizeFiscalYearEnd } from "@/lib/format";
import { cn } from "@/lib/utils";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TAX_ID_PATTERN = /^\d{2}-\d{7}$/;

interface ClientFormValues {
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  taxId: string;
  fiscalYearEnd: string;
  status: ClientStatus;
  notes: string;
}

type FieldErrors = Partial<Record<keyof ClientFormValues, string>>;

function createInitialValues(client?: Client): ClientFormValues {
  return {
    name: client?.name ?? "",
    contactPerson: client?.contactPerson ?? "",
    email: client?.email ?? "",
    phone: client?.phone ?? "",
    taxId: client?.taxId ?? "",
    fiscalYearEnd: normalizeFiscalYearEnd(client?.fiscalYearEnd ?? ""),
    status: client?.status ?? "active",
    notes: client?.notes ?? "",
  };
}

function formatTaxIdInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 9);
  return digits.length > 2 ? `${digits.slice(0, 2)}-${digits.slice(2)}` : digits;
}

function formatFiscalYearEndInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}-${digits.slice(2)}` : digits;
}

function isValidFiscalYearEnd(value: string): boolean {
  const match = value.match(/^(\d{2})-(\d{2})$/);
  if (!match) return false;
  const month = Number(match[1]);
  const day = Number(match[2]);
  return month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

function validate(values: ClientFormValues): FieldErrors {
  const errors: FieldErrors = {};

  if (!values.name.trim()) {
    errors.name = "Enter the client's business name.";
  } else if (values.name.trim().length < 2) {
    errors.name = "Use at least 2 characters.";
  }

  if (!values.email.trim()) {
    errors.email = "Enter a contact email.";
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = "Enter a valid email address, such as name@firm.com.";
  }

  if (values.phone.trim()) {
    const digits = values.phone.replace(/\D/g, "");
    if (digits.length < 7) {
      errors.phone = "Enter a phone number with at least 7 digits.";
    }
  }

  if (values.taxId.trim() && !TAX_ID_PATTERN.test(values.taxId.trim())) {
    errors.taxId = "Use the 9-digit EIN format XX-XXXXXXX.";
  }

  if (
    values.fiscalYearEnd.trim() &&
    !isValidFiscalYearEnd(values.fiscalYearEnd.trim())
  ) {
    errors.fiscalYearEnd = "Use MM-DD, for example 12-31.";
  }

  if (values.notes.length > 500) {
    errors.notes = "Keep internal notes to 500 characters or fewer.";
  }

  return errors;
}

const inputBaseClass =
  "h-10 w-full rounded-md border bg-surface px-3 text-sm text-foreground transition-colors placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-accent/25";

function inputClass(hasError: boolean): string {
  return cn(
    inputBaseClass,
    hasError
      ? "border-danger focus:border-danger"
      : "border-border-strong hover:border-slate-400 focus:border-accent"
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email" | "tel";
  placeholder?: string;
  required?: boolean;
  error?: string;
  helper?: string;
  autoComplete?: string;
  inputMode?: "text" | "email" | "tel" | "numeric";
  autoFocusField?: boolean;
}

function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  error,
  helper,
  autoComplete,
  inputMode,
  autoFocusField,
}: TextFieldProps) {
  const describedBy = error ? `${id}-error` : helper ? `${id}-helper` : undefined;

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-slate-700"
      >
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-0.5 text-danger">
            *
          </span>
        ) : null}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        inputMode={inputMode}
        data-autofocus={autoFocusField ? "" : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn("mt-1.5", inputClass(Boolean(error)))}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : helper ? (
        <p id={`${id}-helper`} className="mt-1.5 text-xs text-muted">
          {helper}
        </p>
      ) : null}
    </div>
  );
}

interface ClientFormProps {
  mode: "create" | "edit";
  initialClient?: Client;
  onSubmit: (input: CreateClientInput) => Promise<void>;
  onCancel: () => void;
}

export function ClientForm({
  mode,
  initialClient,
  onSubmit,
  onCancel,
}: ClientFormProps) {
  const reactId = useId();
  const fieldId = (field: keyof ClientFormValues) => `${reactId}-${field}`;

  const [values, setValues] = useState<ClientFormValues>(() =>
    createInitialValues(initialClient)
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setField =
    <K extends keyof ClientFormValues>(field: K) =>
    (value: ClientFormValues[K]) => {
      setValues((current) => ({ ...current, [field]: value }));
      setErrors((current) =>
        current[field] ? { ...current, [field]: undefined } : current
      );
    };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors = validate(values);
    setErrors(nextErrors);

    const firstError = Object.keys(nextErrors)[0] as
      | keyof ClientFormValues
      | undefined;
    if (firstError) {
      document.getElementById(fieldId(firstError))?.focus();
      return;
    }

    setFormError(null);
    setSubmitting(true);

    try {
      await onSubmit({
        name: values.name.trim(),
        contactPerson: values.contactPerson.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        taxId: values.taxId.trim(),
        fiscalYearEnd: normalizeFiscalYearEnd(values.fiscalYearEnd),
        status: values.status,
        notes: values.notes.trim() || undefined,
      });
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "We could not save this client. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit}>
      <div className="space-y-4">
        <TextField
          id={fieldId("name")}
          label="Business name"
          value={values.name}
          onChange={setField("name")}
          placeholder="e.g. Apex Financial Corp"
          required
          error={errors.name}
          autoComplete="organization"
          autoFocusField
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={fieldId("contactPerson")}
            label="Primary contact"
            value={values.contactPerson}
            onChange={setField("contactPerson")}
            placeholder="e.g. Jane Doe"
            autoComplete="name"
          />
          <TextField
            id={fieldId("email")}
            label="Email"
            type="email"
            inputMode="email"
            value={values.email}
            onChange={setField("email")}
            placeholder="contact@apexfinancial.com"
            required
            error={errors.email}
            autoComplete="email"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={fieldId("phone")}
            label="Phone"
            type="tel"
            inputMode="tel"
            value={values.phone}
            onChange={setField("phone")}
            placeholder="(555) 000-0000"
            error={errors.phone}
            autoComplete="tel"
          />
          <TextField
            id={fieldId("taxId")}
            label="Tax ID (EIN)"
            value={values.taxId}
            onChange={(value) => setField("taxId")(formatTaxIdInput(value))}
            placeholder="12-3456789"
            error={errors.taxId}
            helper="Nine digits, formatted XX-XXXXXXX."
            inputMode="numeric"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={fieldId("fiscalYearEnd")}
            label="Fiscal year end"
            value={values.fiscalYearEnd}
            onChange={(value) =>
              setField("fiscalYearEnd")(formatFiscalYearEndInput(value))
            }
            placeholder="12-31"
            error={errors.fiscalYearEnd}
            helper="Month and day, MM-DD."
            inputMode="numeric"
          />

          <fieldset className="min-w-0">
            <legend className="text-sm font-medium text-slate-700">
              Status
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {(["active", "archived"] as ClientStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={values.status === status}
                  onClick={() => setField("status")(status)}
                  className={cn(
                    "h-10 rounded-md border px-3 text-sm font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1",
                    values.status === status
                      ? "border-foreground bg-foreground text-white"
                      : "border-border-strong bg-surface text-muted hover:border-slate-400 hover:text-foreground"
                  )}
                >
                  {status}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label
              htmlFor={fieldId("notes")}
              className="block text-sm font-medium text-slate-700"
            >
              Internal notes
            </label>
            <span className="text-xs tabular-nums text-muted">
              {values.notes.length}/500
            </span>
          </div>
          <textarea
            id={fieldId("notes")}
            name={fieldId("notes")}
            value={values.notes}
            onChange={(event) => setField("notes")(event.target.value)}
            placeholder="Reconciliation context, filing quirks, or contact preferences."
            maxLength={500}
            rows={3}
            aria-invalid={errors.notes ? true : undefined}
            aria-describedby={errors.notes ? `${fieldId("notes")}-error` : undefined}
            className={cn(
              "mt-1.5 w-full resize-y rounded-md border bg-surface px-3 py-2.5 text-sm leading-relaxed text-foreground transition-colors placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-accent/25",
              errors.notes
                ? "border-danger focus:border-danger"
                : "border-border-strong hover:border-slate-400 focus:border-accent"
            )}
          />
          {errors.notes ? (
            <p
              id={`${fieldId("notes")}-error`}
              className="mt-1.5 text-xs text-danger"
            >
              {errors.notes}
            </p>
          ) : null}
        </div>

        {formError ? (
          <div
            role="alert"
            className="rounded-md bg-danger-soft px-4 py-3 text-sm leading-relaxed text-danger"
          >
            {formError}
          </div>
        ) : null}
      </div>

      <div className="-mx-6 -mb-6 mt-6 flex flex-col-reverse gap-2 bg-surface-subtle px-6 py-4 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-10 items-center justify-center rounded-md border border-border-strong bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : null}
          {mode === "create" ? "Create client" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
