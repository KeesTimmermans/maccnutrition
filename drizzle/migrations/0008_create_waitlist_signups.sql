CREATE TABLE public.waitlist_signups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  struggle text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT waitlist_signups_email_lowercase CHECK (email = lower(btrim(email))),
  CONSTRAINT waitlist_signups_email_shape CHECK (char_length(email) BETWEEN 5 AND 255 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT waitlist_signups_struggle_length CHECK (struggle IS NULL OR char_length(struggle) <= 500)
);

CREATE INDEX waitlist_signups_created_at_idx ON public.waitlist_signups (created_at, id);

GRANT INSERT ON public.waitlist_signups TO anon, authenticated;
GRANT ALL ON public.waitlist_signups TO service_role;

ALTER TABLE public.waitlist_signups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can join the waitlist"
ON public.waitlist_signups
FOR INSERT
TO anon, authenticated
WITH CHECK (email = lower(btrim(email)) AND char_length(email) <= 255 AND (struggle IS NULL OR char_length(struggle) <= 500));

CREATE POLICY "Service role manages waitlist"
ON public.waitlist_signups
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.get_waitlist_position(p_email text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    SELECT count(*)::integer
    FROM public.waitlist_signups o
    WHERE o.created_at < me.created_at
       OR (o.created_at = me.created_at AND o.id <= me.id)
  )
  FROM public.waitlist_signups me
  WHERE me.email = lower(btrim(p_email))
$$;

REVOKE EXECUTE ON FUNCTION public.get_waitlist_position(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_waitlist_position(text) TO anon, authenticated, service_role;