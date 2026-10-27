"use client";

import { Client, CreateClientInput } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { Modal } from "@/components/ui/modal";
import { ClientForm } from "./client-form";
import { toast } from "sonner";

interface EditClientModalProps {
  client: Client | null;
  open: boolean;
  onClose: () => void;
}

export function EditClientModal({
  client,
  open,
  onClose,
}: EditClientModalProps) {
  const { updateClient } = useAccounting();

  if (!client) return null;

  const handleSubmit = async (input: CreateClientInput) => {
    const updated = await updateClient(client.id, input);
    onClose();
    toast.success("Client updated", {
      description: `${updated.name}'s profile was saved.`,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit client"
      description={`Update ${client.name}'s profile and operating status.`}
      size="lg"
    >
      <ClientForm
        key={client.id}
        mode="edit"
        initialClient={client}
        onSubmit={handleSubmit}
        onCancel={onClose}
      />
    </Modal>
  );
}
