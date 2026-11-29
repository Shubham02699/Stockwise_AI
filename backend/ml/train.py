"""Train production models for Stockwise AI.

This script trains the seven ML estimators on ALL available processed rows.
Historical model evaluation is intentionally kept separate: this file does not
create or overwrite evaluation metrics.
Run from backend: python -m ml.train
"""
import argparse
from pathlib import Path

import joblib
import pandas as pd

from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression, Ridge, Lasso
from sklearn.ensemble import RandomForestRegressor
from sklearn.svm import SVR
from xgboost import XGBRegressor
from lightgbm import LGBMRegressor


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "datasets"
MODEL_DIR = BASE_DIR / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)

FEATURES = [
    "open", "high", "low", "close", "volume", "return",
    "SMA_5", "SMA_10", "SMA_20", "SMA_50",
    "volatility", "volume_change", "RSI",
]
TARGET = "next_close"


def build_models():
    return {
        "Linear Regression": LinearRegression(),
        "Ridge": Pipeline([
            ("scaler", StandardScaler()),
            ("model", Ridge(alpha=1.0)),
        ]),
        "Lasso": Pipeline([
            ("scaler", StandardScaler()),
            ("model", Lasso(alpha=0.001, max_iter=10000)),
        ]),
        "Random Forest": RandomForestRegressor(
            n_estimators=200, max_depth=12, min_samples_split=5,
            random_state=42, n_jobs=-1,
        ),
        "XGBoost": XGBRegressor(
            n_estimators=300, learning_rate=0.03, max_depth=5,
            subsample=0.8, colsample_bytree=0.8,
            objective="reg:squarederror", random_state=42, n_jobs=-1,
        ),
        "LightGBM": LGBMRegressor(
            n_estimators=300, learning_rate=0.03, max_depth=7,
            num_leaves=31, random_state=42, verbosity=-1, n_jobs=-1,
        ),
        "SVR": Pipeline([
            ("scaler", StandardScaler()),
            ("model", SVR(kernel="rbf", C=10, epsilon=0.1, gamma="scale")),
        ]),
    }


def train_models(symbol: str):
    """Fit and save production models using all valid processed observations."""
    symbol = symbol.strip().upper()
    if not symbol:
        raise ValueError("Stock symbol cannot be empty.")

    safe_symbol = symbol.replace(".", "_")
    dataset_path = DATA_DIR / f"{safe_symbol}_processed.csv"
    if not dataset_path.exists():
        raise FileNotFoundError(
            f"Processed dataset not found: {dataset_path}. "
            "Collect and preprocess historical data before training."
        )

    data = pd.read_csv(dataset_path)
    missing = [column for column in FEATURES + [TARGET] if column not in data.columns]
    if missing:
        raise ValueError(f"Dataset is missing required columns: {missing}")

    clean = data[FEATURES + [TARGET]].apply(pd.to_numeric, errors="coerce")
    clean = clean.replace([float("inf"), float("-inf")], pd.NA).dropna()

    if len(clean) < 100:
        raise ValueError(
            f"Only {len(clean)} valid rows found for {symbol}; "
            "at least 100 are required for production training."
        )

    X = clean[FEATURES]
    y = clean[TARGET]
    artifacts = []

    print(f"Training production models for {symbol}")
    print(f"Using {len(clean)} valid rows (full dataset).")

    for name, model in build_models().items():
        print(f"Training {name}...")
        model.fit(X, y)

        filename = f"{safe_symbol}_{name.lower().replace(' ', '_')}.joblib"
        model_path = MODEL_DIR / filename
        joblib.dump(
            {
                "model": model,
                "features": FEATURES,
                "symbol": symbol,
                "training_rows": len(clean),
                "target": TARGET,
            },
            model_path,
        )
        artifacts.append({
            "model": name,
            "file": str(model_path),
            "training_rows": len(clean),
        })
        print(f"Saved: {model_path.name}")

    print(f"\nSuccessfully trained {len(artifacts)} models for {symbol}.")
    return artifacts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train Stockwise AI production models.")
    parser.add_argument("symbol", help="Ticker symbol, e.g. TCS.NS or AAPL")
    args = parser.parse_args()
    train_models(args.symbol)
