import yfinance as yf
import pandas as pd
from pathlib import Path


# Directory to store historical datasets
DATA_DIR = Path(__file__).parent / "datasets"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def collect_stock_data(
    symbol: str,
    period: str = "5y",
    interval: str = "1d"
):
    """
    Fetch historical stock data using Yahoo Finance.
    """

    try:
        print(f"Fetching historical data for {symbol}...")

        stock = yf.Ticker(symbol)
        data = stock.history(
            period=period,
            interval=interval
        )

        if data.empty:
            raise ValueError(f"No historical data found for {symbol}")

        # Clean column names
        data.columns = [
            column.lower().replace(" ", "_")
            for column in data.columns
        ]

        # Remove unnecessary columns
        data = data[
            ["open", "high", "low", "close", "volume"]
        ]

        # Remove missing values
        data.dropna(inplace=True)

        # Save dataset
        file_path = DATA_DIR / f"{symbol.replace('.', '_')}.csv"

        data.to_csv(file_path)

        print(f"Dataset saved successfully: {file_path}")
        print(f"Total records: {len(data)}")

        return data

    except Exception as e:
        print(f"Data collection failed: {e}")
        return None


if __name__ == "__main__":

    # Test with Reliance Industries
    df = collect_stock_data("RELIANCE.NS")

    if df is not None:
        print("\nFirst 5 records:")
        print(df.head())

        print("\nDataset information:")
        print(df.info())