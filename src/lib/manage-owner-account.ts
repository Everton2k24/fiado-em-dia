import { z } from "zod";

export const manageOwnerAccountSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reset-password"),
    userId: z.uuid("Informe um usuário válido."),
    newPassword: z.string().min(6, "A senha precisa ter pelo menos 6 caracteres."),
  }),
  z.object({
    action: z.literal("change-email"),
    userId: z.uuid("Informe um usuário válido."),
    newEmail: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
  }),
  z.object({
    action: z.literal("account-status"),
    userId: z.uuid("Informe um usuário válido."),
  }),
]);

export type ManageOwnerAccountInput = z.infer<typeof manageOwnerAccountSchema>;