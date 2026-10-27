"use client";

import { Client, CreateClientInput } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { Modal } from "@/components/ui/modal";
import { ClientForm } from "./client-form";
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

  const handleSubmit = async (input: CreateClientInput) => {
    const created = await createClient(input);
    onClose();
    toast.success("Client created", {
      description: `${created.name} is now in the client portfolio.`,
    });
    onCreated?.(created);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add client"
      description="Create a client organization with its primary contact and fiscal details."
      size="lg"
    >
      <ClientForm mode="create" onSubmit={handleSubmit} onCancel={onClose} />
    </Modal>
  );
}
