import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { manageOwnerAccountSchema } from "./manage-owner-account";

// The caller-scoped client verifies the role before the admin client is loaded.
export async function manageOwnerAccountForCaller(
  input: unknown,
  userId: string,
  caller: SupabaseClient<Database>,
  loadAdmin: () => Promise<SupabaseClient<Database>>,
) {
  if (!userId) throw new Error("É necessário estar autenticado.");
  const { data: role, error: roleError } = await caller
    .from("user_roles")
    .select("id")
    .eq("user_id", userId)
    .eq("role", "master")
    .maybeSingle();
  if (roleError || !role) throw new Error("Acesso restrito ao administrador master.");

  const data = manageOwnerAccountSchema.parse(input);
  const admin = await loadAdmin();

  if (data.action === "account-status") {
    // Checagem da conta do dono: e-mail confirmado? Já entrou alguma vez?
    const { data: found, error } = await admin.auth.admin.getUserById(data.userId);
    if (error || !found?.user) {
      throw new Error("Não foi possível conferir a conta. Verifique o usuário e tente novamente.");
    }
    const user = found.user;
    return {
      success: true as const,
      action: data.action,
      userId: data.userId,
      email: user.email ?? null,
      emailConfirmedAt: user.email_confirmed_at ?? null,
      lastSignInAt: user.last_sign_in_at ?? null,
      createdAt: user.created_at ?? null,
    };
  }

  const attributes = data.action === "reset-password"
    ? { password: data.newPassword }
    : { email: data.newEmail, email_confirm: true };
  const { error } = await admin.auth.admin.updateUserById(data.userId, attributes);
  if (error) throw new Error("Não foi possível atualizar a conta. Verifique o usuário e tente novamente.");
  if (data.action === "change-email") {
    // Mantém o e-mail exibido nas telas igual ao e-mail de acesso.
    // Se isso falhar, a troca já valeu — não transforma sucesso em erro.
    try {
      await admin.from("profiles").update({ email: data.newEmail }).eq("id", data.userId);
    } catch {
      /* exibição desatualizada é menor que reportar erro numa troca que valeu */
    }
  }
  return { success: true as const, action: data.action, userId: data.userId };
}