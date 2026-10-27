export type ClientStatus = "active" | "archived";

export interface Client {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  taxId: string;
  fiscalYearEnd: string;
  status: ClientStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type CreateClientInput = Omit<Client, "id" | "createdAt" | "updatedAt">;

export type UpdateClientInput = Partial<CreateClientInput>;
