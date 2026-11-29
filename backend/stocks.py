import yfinance as yf
import pandas as pd
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/api/stocks", tags=["Stocks"])
@router.get("/search")
def search_stock(query: str = Query(..., min_length=1)):
    try:
        search = yf.Search(query, max_results=10)

        results = []

        for item in search.quotes:
            if item.get("quoteType") == "EQUITY":
                results.append({
                    "symbol": item.get("symbol"),
                    "name": item.get("longname") or item.get("shortname"),
                    "exchange": item.get("exchange"),
                    "type": item.get("quoteType")
                })

        return {
            "query": query,
            "results": results
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Stock search failed: {str(e)}"
        )
@router.get("/{symbol}/history")
def get_stock_history(
    symbol: str,
    period: str = "1y"
):
    try:
        allowed_periods = [
            "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max"
        ]

        if period not in allowed_periods:
            raise HTTPException(
                status_code=400,
                detail="Invalid period"
            )

        stock = yf.Ticker(symbol.upper())
        history = stock.history(period=period)

        if history.empty:
            raise HTTPException(
                status_code=404,
                detail="No historical data found for this stock"
            )

        history = history.reset_index()

        results = []

        for _, row in history.iterrows():
            results.append({
                "date": row["Date"].isoformat(),
                "open": round(float(row["Open"]), 2),
                "high": round(float(row["High"]), 2),
                "low": round(float(row["Low"]), 2),
                "close": round(float(row["Close"]), 2),
                "volume": int(row["Volume"])
            })

        return {
            "symbol": symbol.upper(),
            "period": period,
            "total_records": len(results),
            "history": results
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch historical data: {str(e)}"
        )
@router.get("/{symbol}/performance")
def get_stock_performance(
    symbol: str,
    period: str = "1y"
):
    try:
        allowed_periods = [
            "1mo", "3mo", "6mo", "1y",
            "2y", "5y", "10y", "ytd", "max"
        ]

        if period not in allowed_periods:
            raise HTTPException(
                status_code=400,
                detail="Invalid period"
            )

        stock = yf.Ticker(symbol.upper())

        # Selected period history
        history = stock.history(period=period)

        if history.empty:
            raise HTTPException(
                status_code=404,
                detail="No stock data found"
            )

        close = history["Close"].dropna()

        if len(close) < 2:
            raise HTTPException(
                status_code=404,
                detail="Insufficient historical data"
            )

        first_price = float(close.iloc[0])
        last_price = float(close.iloc[-1])

        growth = ((last_price - first_price) / first_price) * 100

        # Selected period statistics
        period_high = float(history["High"].max())
        period_low = float(history["Low"].min())
        average_price = float(close.mean())

        # Maximum drawdown
        running_peak = close.cummax()
        drawdown = ((close - running_peak) / running_peak) * 100
        max_drawdown = float(drawdown.min())

        # 52-week statistics
        yearly_history = stock.history(period="1y")

        if yearly_history.empty:
            yearly_high = None
            yearly_low = None
        else:
            yearly_high = float(yearly_history["High"].max())
            yearly_low = float(yearly_history["Low"].min())

        # All-time statistics
        all_history = stock.history(period="max")

        if all_history.empty:
            all_time_high = None
            all_time_low = None
        else:
            all_time_high = float(all_history["High"].max())
            all_time_low = float(all_history["Low"].min())

        return {
            "symbol": symbol.upper(),
            "period": period,

            "performance": {
                "first_price": round(first_price, 2),
                "current_price": round(last_price, 2),
                "growth_percentage": round(growth, 2)
            },

            "selected_period": {
                "highest_price": round(period_high, 2),
                "lowest_price": round(period_low, 2),
                "average_price": round(average_price, 2)
            },

            "52_week": {
                "high": round(yearly_high, 2) if yearly_high is not None else None,
                "low": round(yearly_low, 2) if yearly_low is not None else None
            },

            "all_time": {
                "high": round(all_time_high, 2) if all_time_high is not None else None,
                "low": round(all_time_low, 2) if all_time_low is not None else None
            },

            "risk": {
                "maximum_drawdown": round(max_drawdown, 2)
            }
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Performance calculation failed: {str(e)}"
        )
@router.get("/{symbol}/indicators")
def get_stock_indicators(
    symbol: str,
    period: str = "1y"
):
    try:
        allowed_periods = [
            "1mo", "3mo", "6mo", "1y",
            "2y", "5y", "10y", "ytd", "max"
        ]

        if period not in allowed_periods:
            raise HTTPException(
                status_code=400,
                detail="Invalid period"
            )

        stock = yf.Ticker(symbol.upper())
        history = stock.history(period=period)

        if history.empty:
            raise HTTPException(
                status_code=404,
                detail="No historical data found"
            )

        close = history["Close"].dropna()
        high = history["High"].reindex(close.index)
        low = history["Low"].reindex(close.index)

        if len(close) < 2:
            raise HTTPException(
                status_code=404,
                detail="Insufficient historical data"
            )

        # -----------------------------
        # SIMPLE MOVING AVERAGES
        # -----------------------------

        sma_20 = close.rolling(20).mean()
        sma_50 = close.rolling(50).mean()
        sma_200 = close.rolling(200).mean()

        # -----------------------------
        # RSI (14 PERIODS)
        # -----------------------------

        delta = close.diff()

        gains = delta.clip(lower=0)
        losses = -delta.clip(upper=0)

        avg_gain = gains.ewm(
            alpha=1 / 14,
            min_periods=14,
            adjust=False
        ).mean()

        avg_loss = losses.ewm(
            alpha=1 / 14,
            min_periods=14,
            adjust=False
        ).mean()

        rs = avg_gain / avg_loss
        rsi = 100 - (100 / (1 + rs))

        # -----------------------------
        # MACD
        # -----------------------------

        ema_12 = close.ewm(span=12, adjust=False).mean()
        ema_26 = close.ewm(span=26, adjust=False).mean()

        macd_line = ema_12 - ema_26

        signal_line = macd_line.ewm(
            span=9,
            adjust=False
        ).mean()

        macd_histogram = macd_line - signal_line

        # -----------------------------
        # BOLLINGER BANDS
        # -----------------------------

        middle_band = close.rolling(20).mean()
        standard_deviation = close.rolling(20).std()

        upper_band = middle_band + (2 * standard_deviation)
        lower_band = middle_band - (2 * standard_deviation)

        # -----------------------------
        # ATR (14 PERIODS)
        # -----------------------------

        previous_close = close.shift(1)

        true_range = pd.concat(
            [
                high - low,
                (high - previous_close).abs(),
                (low - previous_close).abs()
            ],
            axis=1
        ).max(axis=1)

        atr = true_range.ewm(
            alpha=1 / 14,
            min_periods=14,
            adjust=False
        ).mean()

        # -----------------------------
        # HELPER FUNCTION
        # -----------------------------

        def latest_value(series):
            value = series.iloc[-1]

            if pd.isna(value):
                return None

            return round(float(value), 2)

        latest_rsi = latest_value(rsi)

        if latest_rsi is None:
            rsi_status = "Insufficient data"
        elif latest_rsi > 70:
            rsi_status = "Overbought"
        elif latest_rsi < 30:
            rsi_status = "Oversold"
        else:
            rsi_status = "Neutral"

        # -----------------------------
        # RESPONSE
        # -----------------------------

        return {
            "symbol": symbol.upper(),
            "period": period,

            "current_price": round(float(close.iloc[-1]), 2),

            "moving_averages": {
                "sma_20": latest_value(sma_20),
                "sma_50": latest_value(sma_50),
                "sma_200": latest_value(sma_200)
            },

            "rsi": {
                "value": latest_rsi,
                "interpretation": rsi_status
            },

            "macd": {
                "macd_line": latest_value(macd_line),
                "signal_line": latest_value(signal_line),
                "histogram": latest_value(macd_histogram)
            },

            "bollinger_bands": {
                "upper_band": latest_value(upper_band),
                "middle_band": latest_value(middle_band),
                "lower_band": latest_value(lower_band)
            },

            "atr": {
                "value": latest_value(atr),
                "interpretation": "Average True Range (14)"
            }
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Indicator calculation failed: {str(e)}"
        )
@router.get("/{symbol}/fundamentals")
def get_stock_fundamentals(symbol: str):
    try:
        stock = yf.Ticker(symbol.upper())

        # Fetch company information
        info = stock.info

        if not info or not info.get("symbol"):
            raise HTTPException(
                status_code=404,
                detail="Company information not found"
            )

        return {
            "symbol": symbol.upper(),

            "company": {
                "name": info.get("longName"),
                "description": info.get("longBusinessSummary"),
                "sector": info.get("sector"),
                "industry": info.get("industry"),
                "website": info.get("website"),
                "employees": info.get("fullTimeEmployees")
            },

            "market_data": {
                "market_cap": info.get("marketCap"),
                "current_price": info.get("currentPrice"),
                "52_week_high": info.get("fiftyTwoWeekHigh"),
                "52_week_low": info.get("fiftyTwoWeekLow"),
                "volume": info.get("volume"),
                "average_volume": info.get("averageVolume")
            },

            "financials": {
                "revenue": info.get("totalRevenue"),
                "net_income": info.get("netIncomeToCommon"),
                "earnings_per_share": info.get("trailingEps"),
                "profit_margin": info.get("profitMargins"),
                "operating_margin": info.get("operatingMargins")
            },

            "valuation": {
                "pe_ratio": info.get("trailingPE"),
                "forward_pe": info.get("forwardPE"),
                "price_to_book": info.get("priceToBook"),
                "debt_to_equity": info.get("debtToEquity"),
                "dividend_yield": info.get("dividendYield")
            }
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch company fundamentals: {str(e)}"
        )