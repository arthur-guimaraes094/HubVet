-- Migration: Wave E RLS Authenticated Role Enforcement, Explicit WITH CHECK & Dead RPC Cleanup
-- Note: public.transactions is intentionally preserved intact.

-- 1. public.tutors
ALTER TABLE public.tutors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own tutors" ON public.tutors;
CREATE POLICY "Users can view own tutors"
  ON public.tutors FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = profile_id);

DROP POLICY IF EXISTS "Users can insert own tutors" ON public.tutors;
CREATE POLICY "Users can insert own tutors"
  ON public.tutors FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = profile_id);

DROP POLICY IF EXISTS "Users can update own tutors" ON public.tutors;
CREATE POLICY "Users can update own tutors"
  ON public.tutors FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = profile_id)
  WITH CHECK ((SELECT auth.uid()) = profile_id);

DROP POLICY IF EXISTS "Users can delete own tutors" ON public.tutors;
CREATE POLICY "Users can delete own tutors"
  ON public.tutors FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = profile_id);

-- 2. public.patients
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own patients" ON public.patients;
CREATE POLICY "Users can view own patients"
  ON public.patients FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.tutors
      WHERE tutors.id = patients.tutor_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can insert own patients" ON public.patients;
CREATE POLICY "Users can insert own patients"
  ON public.patients FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.tutors
      WHERE tutors.id = patients.tutor_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can update own patients" ON public.patients;
CREATE POLICY "Users can update own patients"
  ON public.patients FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.tutors
      WHERE tutors.id = patients.tutor_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.tutors
      WHERE tutors.id = patients.tutor_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can delete own patients" ON public.patients;
CREATE POLICY "Users can delete own patients"
  ON public.patients FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.tutors
      WHERE tutors.id = patients.tutor_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  );

-- 3. public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- 4. public.consultations
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own consultations" ON public.consultations;
CREATE POLICY "Users can manage own consultations"
  ON public.consultations FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = profile_id)
  WITH CHECK ((SELECT auth.uid()) = profile_id);

-- 5. public.consultation_items
ALTER TABLE public.consultation_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own consultation items" ON public.consultation_items;
CREATE POLICY "Users can manage own consultation items"
  ON public.consultation_items FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.consultations
      WHERE consultations.id = consultation_items.consultation_id
        AND consultations.profile_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.consultations
      WHERE consultations.id = consultation_items.consultation_id
        AND consultations.profile_id = (SELECT auth.uid())
    )
  );

-- 6. public.inventory
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own inventory" ON public.inventory;
CREATE POLICY "Users can manage own inventory"
  ON public.inventory FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = profile_id)
  WITH CHECK ((SELECT auth.uid()) = profile_id);

-- 7. public.transactions (table preserved intact; RLS tightened to authenticated)
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own transactions" ON public.transactions;
CREATE POLICY "Users can manage own transactions"
  ON public.transactions FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = profile_id)
  WITH CHECK ((SELECT auth.uid()) = profile_id);

-- 8. public.push_subscriptions
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can manage their own subscriptions"
  ON public.push_subscriptions FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = profile_id)
  WITH CHECK ((SELECT auth.uid()) = profile_id);

-- 9. public.invoices
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own invoices" ON public.invoices;
CREATE POLICY "Users can view own invoices"
  ON public.invoices FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.patients
      JOIN public.tutors ON tutors.id = patients.tutor_id
      WHERE patients.id = invoices.patient_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can insert own invoices" ON public.invoices;
CREATE POLICY "Users can insert own invoices"
  ON public.invoices FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.patients
      JOIN public.tutors ON tutors.id = patients.tutor_id
      WHERE patients.id = invoices.patient_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can update own invoices" ON public.invoices;
CREATE POLICY "Users can update own invoices"
  ON public.invoices FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.patients
      JOIN public.tutors ON tutors.id = patients.tutor_id
      WHERE patients.id = invoices.patient_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.patients
      JOIN public.tutors ON tutors.id = patients.tutor_id
      WHERE patients.id = invoices.patient_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can delete own invoices" ON public.invoices;
CREATE POLICY "Users can delete own invoices"
  ON public.invoices FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.patients
      JOIN public.tutors ON tutors.id = patients.tutor_id
      WHERE patients.id = invoices.patient_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  );

-- 10. public.invoice_items
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own invoice items" ON public.invoice_items;
CREATE POLICY "Users can manage own invoice items"
  ON public.invoice_items FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.invoices
      JOIN public.patients ON patients.id = invoices.patient_id
      JOIN public.tutors ON tutors.id = patients.tutor_id
      WHERE invoices.id = invoice_items.invoice_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.invoices
      JOIN public.patients ON patients.id = invoices.patient_id
      JOIN public.tutors ON tutors.id = patients.tutor_id
      WHERE invoices.id = invoice_items.invoice_id
        AND tutors.profile_id = (SELECT auth.uid())
    )
  );

-- 11. Remove dead inventory RPC (replaced by finalize_consultation_atomic)
DROP FUNCTION IF EXISTS public.decrement_inventory(uuid, integer);
DROP FUNCTION IF EXISTS public.decrement_inventory(uuid, numeric);
