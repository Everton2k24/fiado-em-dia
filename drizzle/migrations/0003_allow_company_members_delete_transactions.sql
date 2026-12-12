GRANT DELETE ON public.transactions TO authenticated;

CREATE POLICY "Company members and masters can delete transactions"
ON public.transactions FOR DELETE TO authenticated
USING (
  company_id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);