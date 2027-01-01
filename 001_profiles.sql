-- Apply on an empty GameHub branch before enabling the Worker binding.
CREATE TABLE IF NOT EXISTS public.gh_players (
  guest_hash text PRIMARY KEY CHECK (length(guest_hash) = 64),
  nickname text NOT NULL CHECK (length(nickname) BETWEEN 1 AND 20),
  avatar smallint NOT NULL CHECK (avatar >= 0),
  coins integer NOT NULL DEFAULT 0 CHECK (coins >= 0),
  owned integer[] NOT NULL DEFAULT '{0}',
  frame integer NOT NULL DEFAULT 0 CHECK (frame = ANY(owned)),
  games integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0 CHECK (wins BETWEEN 0 AND games),
  points integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gh_results (
  match_id uuid NOT NULL,
  guest_hash text NOT NULL REFERENCES public.gh_players(guest_hash),
  game text NOT NULL,
  place smallint NOT NULL CHECK (place BETWEEN 1 AND 4),
  delta integer NOT NULL,
  earned integer NOT NULL CHECK (earned >= 0),
  played_at timestamptz NOT NULL,
  PRIMARY KEY(match_id, guest_hash)
);
CREATE INDEX IF NOT EXISTS gh_results_history ON public.gh_results(guest_hash, played_at DESC);