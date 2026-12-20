import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { manageOwnerAccountSchema } from "@/lib/manage-owner-account";
import { manageOwnerAccountForCaller } from "@/lib/manage-owner-account.server";

const callerId = "11111111-1111-4111-8111-111111111111";
const targetId = "22222222-2222-4222-8222-222222222222";
const reset = { action: "reset-password", userId: targetId, newPassword: "teste6" };

function clients(master: boolean, roleError = false, updateError = false) {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: master ? { id: "role" } : null, error: roleError ? {} : null }),
  };
  const from = vi.fn().mockReturnValue(query);
  const updateUserById = vi.fn().mockResolvedValue({ error: updateError ? { message: "private detail" } : null });
  const caller = { from } as unknown as SupabaseClient<Database>;
  const admin = { auth: { admin: { updateUserById } } } as unknown as SupabaseClient<Database>;
  const loadAdmin = vi.fn().mockResolvedValue(admin);
  return { caller, loadAdmin, from, query, updateUserById };
}

describe("Gerenciamento de conta pelo master", () => {
  it("recusa chamadas sem usuário autenticado antes de acessar dados", async () => {
    const c = clients(true);
    await expect(manageOwnerAccountForCaller(reset, "", c.caller, c.loadAdmin)).rejects.toThrow("autenticado");
    expect(c.from).not.toHaveBeenCalled();
    expect(c.loadAdmin).not.toHaveBeenCalled();
  });

  it("recusa usuários sem papel master sem carregar a credencial administrativa", async () => {
    const c = clients(false);
    await expect(manageOwnerAccountForCaller(reset, callerId, c.caller, c.loadAdmin)).rejects.toThrow("master");
    expect(c.from).toHaveBeenCalledWith("user_roles");
    expect(c.query.eq).toHaveBeenCalledWith("user_id", callerId);
    expect(c.query.eq).toHaveBeenCalledWith("role", "master");
    expect(c.loadAdmin).not.toHaveBeenCalled();
  });

  it("recusa quando a consulta do papel falha", async () => {
    const c = clients(true, true);
    await expect(manageOwnerAccountForCaller(reset, callerId, c.caller, c.loadAdmin)).rejects.toThrow("master");
    expect(c.loadAdmin).not.toHaveBeenCalled();
  });

  it("troca a senha de seis caracteres pelo usuário solicitado sem retornar a senha", async () => {
    const c = clients(true);
    const result = await manageOwnerAccountForCaller(reset, callerId, c.caller, c.loadAdmin);
    expect(c.updateUserById).toHaveBeenCalledExactlyOnceWith(targetId, { password: "teste6" });
    expect(result).toEqual({ success: true, action: "reset-password", userId: targetId });
  });

  it("bloqueia senha menor que seis caracteres antes de carregar o administrador", async () => {
    const c = clients(true);
    await expect(manageOwnerAccountForCaller({ ...reset, newPassword: "12345" }, callerId, c.caller, c.loadAdmin)).rejects.toThrow();
    expect(c.loadAdmin).not.toHaveBeenCalled();
  });

  it("troca o e-mail já confirmado sem solicitar confirmação por link", async () => {
    const c = clients(true);
    await manageOwnerAccountForCaller({ action: "change-email", userId: targetId, newEmail: " Dono@Example.com " }, callerId, c.caller, c.loadAdmin);
    expect(c.updateUserById).toHaveBeenCalledExactlyOnceWith(targetId, { email: "dono@example.com", email_confirm: true });
  });

  it("rejeita e-mail inválido", () => {
    expect(manageOwnerAccountSchema.safeParse({ action: "change-email", userId: targetId, newEmail: "invalido" }).success).toBe(false);
  });

  it("rejeita ações desconhecidas e identificadores inválidos", () => {
    expect(manageOwnerAccountSchema.safeParse({ ...reset, action: "delete-user" }).success).toBe(false);
    expect(manageOwnerAccountSchema.safeParse({ ...reset, userId: "invalido" }).success).toBe(false);
  });

  it("não retorna sucesso nem detalhes privados quando a atualização falha", async () => {
    const c = clients(true, false, true);
    await expect(manageOwnerAccountForCaller(reset, callerId, c.caller, c.loadAdmin)).rejects.toThrow("Não foi possível atualizar a conta.");
  });
});