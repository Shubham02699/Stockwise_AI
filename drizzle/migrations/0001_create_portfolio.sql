CREATE TABLE public.portfolio_holdings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid(),
  symbol TEXT NOT NULL,
  name TEXT,
  asset_type TEXT NOT NULL DEFAULT 'stock' CHECK (asset_type IN ('stock', 'mutual_fund', 'etf', 'other')),
  sector TEXT,
  quantity NUMERIC NOT NULL CHECK (quantity >= 0),
  avg_price NUMERIC NOT NULL CHECK (avg_price >= 0),
  current_price NUMERIC CHECK (current_price >= 0),
  source_file TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, symbol)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.portfolio_holdings TO authenticated;
GRANT ALL ON public.portfolio_holdings TO service_role;

ALTER TABLE public.portfolio_holdings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own holdings" ON public.portfolio_holdings
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users add own holdings" ON public.portfolio_holdings
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own holdings" ON public.portfolio_holdings
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own holdings" ON public.portfolio_holdings
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER portfolio_holdings_touch_updated_at
  BEFORE UPDATE ON public.portfolio_holdings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.portfolio_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid(),
  symbol TEXT NOT NULL,
  name TEXT,
  asset_type TEXT NOT NULL DEFAULT 'stock' CHECK (asset_type IN ('stock', 'mutual_fund', 'etf', 'other')),
  trade_date DATE NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('buy', 'sell')),
  quantity NUMERIC,
  price NUMERIC,
  amount NUMERIC NOT NULL CHECK (amount >= 0),
  is_sip BOOLEAN NOT NULL DEFAULT false,
  dedupe_key TEXT NOT NULL,
  source_file TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);

CREATE INDEX portfolio_transactions_user_date_idx ON public.portfolio_transactions (user_id, trade_date);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.portfolio_transactions TO authenticated;
GRANT ALL ON public.portfolio_transactions TO service_role;

ALTER TABLE public.portfolio_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own transactions" ON public.portfolio_transactions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users add own transactions" ON public.portfolio_transactions
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own transactions" ON public.portfolio_transactions
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own transactions" ON public.portfolio_transactions
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.portfolio_insights (
  user_id UUID PRIMARY KEY DEFAULT auth.uid(),
  result JSONB NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.portfolio_insights TO authenticated;
GRANT ALL ON public.portfolio_insights TO service_role;

ALTER TABLE public.portfolio_insights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own insights" ON public.portfolio_insights
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users add own insights" ON public.portfolio_insights
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own insights" ON public.portfolio_insights
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own insights" ON public.portfolio_insights
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.replace_portfolio_holdings(_rows JSONB, _source_file TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  inserted INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  DELETE FROM public.portfolio_holdings WHERE user_id = auth.uid();

  INSERT INTO public.portfolio_holdings (user_id, symbol, name, asset_type, sector, quantity, avg_price, current_price, source_file)
  SELECT auth.uid(), r.symbol, r.name, COALESCE(r.asset_type, 'stock'), r.sector, r.quantity, r.avg_price, r.current_price, _source_file
  FROM jsonb_to_recordset(_rows) AS r(symbol TEXT, name TEXT, asset_type TEXT, sector TEXT, quantity NUMERIC, avg_price NUMERIC, current_price NUMERIC);

  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_portfolio_holdings(JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_portfolio_holdings(JSONB, TEXT) TO authenticated;