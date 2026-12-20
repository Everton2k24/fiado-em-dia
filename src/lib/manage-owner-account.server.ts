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
  const attributes = data.action === "reset-password"
    ? { password: data.newPassword }
    : { email: data.newEmail, email_confirm: true };
  const { error } = await admin.auth.admin.updateUserById(data.userId, attributes);
  if (error) throw new Error("Não foi possível atualizar a conta. Verifique o usuário e tente novamente.");
  return { success: true as const, action: data.action, userId: data.userId };
}