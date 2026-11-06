"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Client, CreateClientInput } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { Modal } from "@/components/ui/modal";
import { toast } from "sonner";

interface AddClientModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (client: Client) => void;
}

export function AddClientModal({
  open,
  onClose,
  onCreated,
}: AddClientModalProps) {
  const { createClient } = useAccounting();

  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Client Name is required.");
      return;
    }

    setSubmitting(true);
    try {
      const input: CreateClientInput = {
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
      };
      const created = await createClient(input);
      toast.success("Client created", {
        description: `${created.name} is now in your clients list.`,
      });
      setName("");
      setContactPerson("");
      setEmail("");
      setPhone("");
      onClose();
      onCreated?.(created);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create client.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New Client">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="client-name" className="block text-sm font-medium text-zinc-900">
            Client Name <span className="text-rose-500">*</span>
          </label>
          <input
            id="client-name"
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Horizon Partners LLP"
            className="mt-1.5 block w-full rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="contact-person" className="block text-xs font-medium text-zinc-600">
              Contact Person (Optional)
            </label>
            <input
              id="contact-person"
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="e.g. John Doe"
              className="mt-1 block w-full rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="client-email" className="block text-xs font-medium text-zinc-600">
              Email (Optional)
            </label>
            <input
              id="client-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. contact@client.com"
              className="mt-1 block w-full rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="client-phone" className="block text-xs font-medium text-zinc-600">
            Phone (Optional)
          </label>
          <input
            id="client-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="e.g. (555) 123-4567"
            className="mt-1 block w-full rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Client
          </button>
        </div>
      </form>
    </Modal>
  );
}
