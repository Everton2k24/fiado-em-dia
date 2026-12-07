import { useQuery } from "@tanstack/react-query";
import { userAccessQueryOptions } from "@/lib/fiado-queries";

export function useActiveCompany() {
  const { data } = useQuery(userAccessQueryOptions());
  return { access: data ?? null, companyId: data?.activeCompanyId ?? null, company: data?.activeCompany ?? null };
}
