DROP FUNCTION IF EXISTS public.replace_portfolio_holdings(JSONB, TEXT);

CREATE OR REPLACE FUNCTION public.import_portfolio_holdings(_rows JSONB, _source_file TEXT, _replace BOOLEAN)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  affected INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  IF _replace THEN
    DELETE FROM public.portfolio_holdings WHERE user_id = auth.uid();
  END IF;

  INSERT INTO public.portfolio_holdings (user_id, symbol, name, asset_type, sector, quantity, avg_price, current_price, source_file)
  SELECT auth.uid(), r.symbol, r.name, COALESCE(r.asset_type, 'stock'), r.sector, r.quantity, r.avg_price, r.current_price, _source_file
  FROM jsonb_to_recordset(_rows) AS r(symbol TEXT, name TEXT, asset_type TEXT, sector TEXT, quantity NUMERIC, avg_price NUMERIC, current_price NUMERIC)
  ON CONFLICT (user_id, symbol) DO UPDATE SET
    name = COALESCE(EXCLUDED.name, portfolio_holdings.name),
    asset_type = EXCLUDED.asset_type,
    sector = COALESCE(EXCLUDED.sector, portfolio_holdings.sector),
    quantity = EXCLUDED.quantity,
    avg_price = EXCLUDED.avg_price,
    current_price = EXCLUDED.current_price,
    source_file = EXCLUDED.source_file;

  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;

REVOKE ALL ON FUNCTION public.import_portfolio_holdings(JSONB, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_portfolio_holdings(JSONB, TEXT, BOOLEAN) TO authenticated;