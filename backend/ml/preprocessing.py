import pandas as pd
import numpy as np
from pathlib import Path


DATA_DIR = Path(__file__).parent / "datasets"


def preprocess_stock_data(symbol: str):
    """
    Prepare historical stock data for machine learning.

    Target:
        Predict the next trading day's closing price.
    """

    try:
        # Locate dataset
        file_name = f"{symbol.replace('.', '_')}.csv"
        file_path = DATA_DIR / file_name

        if not file_path.exists():
            raise FileNotFoundError(
                f"Dataset not found for {symbol}. "
                "Collect stock data first."
            )

        # Load dataset
        data = pd.read_csv(file_path, index_col=0, parse_dates=True)

        data.sort_index(inplace=True)

        print(f"Processing {symbol}...")
        print(f"Original records: {len(data)}")

        # -----------------------------
        # FEATURE ENGINEERING
        # -----------------------------

        # Daily returns
        data["return"] = data["close"].pct_change()

        # Moving averages
        data["SMA_5"] = data["close"].rolling(5).mean()
        data["SMA_10"] = data["close"].rolling(10).mean()
        data["SMA_20"] = data["close"].rolling(20).mean()
        data["SMA_50"] = data["close"].rolling(50).mean()

        # Volatility
        data["volatility"] = (
            data["return"].rolling(10).std()
        )

        # Trading volume change
        data["volume_change"] = data["volume"].pct_change()

        # RSI (14-day)
        delta = data["close"].diff()

        gain = delta.clip(lower=0)
        loss = -delta.clip(upper=0)

        avg_gain = gain.rolling(14).mean()
        avg_loss = loss.rolling(14).mean()

        rs = avg_gain / avg_loss.replace(0, np.nan)

        data["RSI"] = 100 - (100 / (1 + rs))

        # -----------------------------
        # TARGET VARIABLE
        # -----------------------------

        # Next trading day's closing price
        data["next_close"] = data["close"].shift(-1)

        # Remove rows with missing values
        data.replace([np.inf, -np.inf], np.nan, inplace=True)
        data.dropna(inplace=True)

        if data.empty:
            raise ValueError("Not enough data after preprocessing.")

        # Save processed dataset
        output_path = DATA_DIR / (
            f"{symbol.replace('.', '_')}_processed.csv"
        )

        data.to_csv(output_path)

        print("\nPreprocessing completed!")
        print(f"Processed records: {len(data)}")
        print(f"Saved to: {output_path}")

        return data

    except Exception as e:
        print(f"Preprocessing failed: {e}")
        return None


if __name__ == "__main__":

    # Test with Reliance
    df = preprocess_stock_data("RELIANCE.NS")

    if df is not None:
        print("\nProcessed dataset:")
        print(df.head())

        print("\nAvailable features:")
        print(df.columns.tolist())