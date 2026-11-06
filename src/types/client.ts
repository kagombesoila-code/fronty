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

export interface CreateClientInput {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  taxId?: string;
  fiscalYearEnd?: string;
  status?: ClientStatus;
  notes?: string;
}

export type UpdateClientInput = Partial<CreateClientInput>;
