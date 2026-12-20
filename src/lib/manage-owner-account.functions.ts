import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { manageOwnerAccountSchema } from "./manage-owner-account";

export const manageOwnerAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => manageOwnerAccountSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { manageOwnerAccountForCaller } = await import("./manage-owner-account.server");
    return manageOwnerAccountForCaller(data, context.userId, context.supabase, async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      return supabaseAdmin;
    });
  });