-- Wallets may owe a few coins, and coins can be earned back every day.
ALTER TABLE public.gh_players DROP CONSTRAINT IF EXISTS gh_players_coins_check;
ALTER TABLE public.gh_players ADD CONSTRAINT gh_players_coins_check CHECK (coins >= -10);
ALTER TABLE public.gh_results DROP CONSTRAINT IF EXISTS gh_results_earned_check;

CREATE TABLE IF NOT EXISTS public.gh_bonus (
  guest_hash text NOT NULL REFERENCES public.gh_players(guest_hash),
  day date NOT NULL,
  source text NOT NULL CHECK (source IN ('checkin', 'memory')),
  coins integer NOT NULL CHECK (coins > 0),
  PRIMARY KEY (guest_hash, day, source)
);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gamehub_worker') THEN
    GRANT SELECT, INSERT, UPDATE ON public.gh_bonus TO gamehub_worker;
  END IF;
END $$;
