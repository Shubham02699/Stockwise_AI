import numpy as np
import pandas as pd

from pathlib import Path
from sklearn.metrics import (
    mean_absolute_error,
    mean_squared_error,
    r2_score
)


# ============================================================
# CONFIGURATION
# ============================================================

BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = BASE_DIR / "models"

MODEL_DIR.mkdir(parents=True, exist_ok=True)


# ============================================================
# HELPER FUNCTIONS
# ============================================================

def safe_symbol(symbol):
    return symbol.strip().upper().replace(".", "_")


def find_column(df, possible_names):

    normalized = {
        "".join(
            character.lower()
            for character in str(column)
            if character.isalnum()
        ): column
        for column in df.columns
    }

    for name in possible_names:

        key = "".join(
            character.lower()
            for character in name
            if character.isalnum()
        )

        if key in normalized:
            return normalized[key]

    return None


def get_value(row, df, possible_names):

    column = find_column(df, possible_names)

    if column is None:
        return np.nan

    try:
        return float(row[column])
    except (ValueError, TypeError):
        return np.nan


def calculate_prediction_metrics(
    actual,
    predicted,
    baseline
):

    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)
    baseline = np.asarray(baseline, dtype=float)

    valid = (
        np.isfinite(actual)
        & np.isfinite(predicted)
        & np.isfinite(baseline)
    )

    actual = actual[valid]
    predicted = predicted[valid]
    baseline = baseline[valid]

    if len(actual) == 0:
        raise ValueError("No valid prediction observations.")

    return {
        "MAE": mean_absolute_error(actual, predicted),

        "RMSE": np.sqrt(
            mean_squared_error(actual, predicted)
        ),

        "R2": (
            r2_score(actual, predicted)
            if len(actual) > 1 else np.nan
        ),

        "Directional Accuracy": np.mean(
            np.sign(actual - baseline)
            == np.sign(predicted - baseline)
        ) * 100,

        "Baseline MAE": mean_absolute_error(
            actual, baseline
        ),

        "Baseline RMSE": np.sqrt(
            mean_squared_error(actual, baseline)
        )
    }


# ============================================================
# 1. LOAD TRADITIONAL ML RESULTS
# ============================================================

def load_traditional_models(symbol):

    file_path = (
        MODEL_DIR /
        f"{safe_symbol(symbol)}_results.csv"
    )

    if not file_path.exists():
        print("Traditional ML results not found.")
        return []

    df = pd.read_csv(file_path)

    model_col = find_column(df, ["Model"])

    if model_col is None:
        print("Model column missing in traditional results.")
        return []

    results = []

    for _, row in df.iterrows():

        model_name = str(row[model_col])

        if model_name.lower() == "previous close baseline":
            continue

        results.append({

            "Model": model_name,

            "Category": "Traditional ML",

            "Configuration": "Default",

            "MAE": get_value(
                row, df, ["MAE"]
            ),

            "RMSE": get_value(
                row, df, ["RMSE"]
            ),

            "R2": get_value(
                row, df, ["R2"]
            ),

            "Directional Accuracy": get_value(
                row, df,
                ["Directional Accuracy", "Directional Accuracy (%)"]
            ),

            "Baseline MAE": np.nan,

            "Baseline RMSE": np.nan,

            "Evaluation": "Chronological 80/20 holdout"

        })

    return results


# ============================================================
# 2. LOAD ARIMA RESULTS
# ============================================================

def load_arima_results(symbol):

    file_path = (
        MODEL_DIR /
        f"{safe_symbol(symbol)}_arima_comparison.csv"
    )

    if not file_path.exists():
        print("ARIMA comparison results not found.")
        return []

    df = pd.read_csv(file_path)

    if df.empty:
        return []

    rmse_col = find_column(df, ["RMSE"])

    if rmse_col is None:
        print("ARIMA RMSE column missing.")
        return []

    df = df.sort_values(
        by=rmse_col,
        ascending=True
    )

    # Keep the best ARIMA configuration
    row = df.iloc[0]

    order_col = find_column(
        df, ["Order", "ARIMA Order"]
    )

    configuration = (
        str(row[order_col])
        if order_col is not None
        else "Unknown"
    )

    return [{

        "Model": "ARIMA",

        "Category": "Statistical",

        "Configuration": configuration,

        "MAE": get_value(row, df, ["MAE"]),

        "RMSE": get_value(row, df, ["RMSE"]),

        "R2": get_value(row, df, ["R2"]),

        "Directional Accuracy": get_value(
            row, df,
            ["Directional Accuracy", "Directional Accuracy (%)"]
        ),

        "Baseline MAE": get_value(
            row, df, ["Baseline MAE"]
        ),

        "Baseline RMSE": get_value(
            row, df, ["Baseline RMSE"]
        ),

        "Evaluation": "Walk-forward validation"

    }]


# ============================================================
# 3. LOAD SARIMA RESULTS
# ============================================================

def load_sarima_results(symbol):

    file_path = (
        MODEL_DIR /
        f"{safe_symbol(symbol)}_sarima_comparison.csv"
    )

    if not file_path.exists():
        print("SARIMA comparison results not found.")
        return []

    df = pd.read_csv(file_path)

    if df.empty:
        return []

    rmse_col = find_column(df, ["RMSE"])

    if rmse_col is None:
        print("SARIMA RMSE column missing.")
        return []

    df = df.sort_values(
        by=rmse_col,
        ascending=True
    )

    row = df.iloc[0]

    order_col = find_column(
        df, ["Order"]
    )

    seasonal_col = find_column(
        df, ["Seasonal Order"]
    )

    configuration = (
        f"Order: {row[order_col]}, "
        f"Seasonal: {row[seasonal_col]}"
        if order_col is not None and seasonal_col is not None
        else "Unknown"
    )

    return [{

        "Model": "SARIMA",

        "Category": "Statistical",

        "Configuration": configuration,

        "MAE": get_value(row, df, ["MAE"]),

        "RMSE": get_value(row, df, ["RMSE"]),

        "R2": get_value(row, df, ["R2"]),

        "Directional Accuracy": get_value(
            row, df,
            ["Directional Accuracy", "Directional Accuracy (%)"]
        ),

        "Baseline MAE": get_value(
            row, df, ["Baseline MAE"]
        ),

        "Baseline RMSE": get_value(
            row, df, ["Baseline RMSE"]
        ),

        "Evaluation": "Walk-forward validation"

    }]


# ============================================================
# 4. LOAD LSTM RESULTS
# ============================================================

def load_lstm_results(symbol):

    file_path = (
        MODEL_DIR /
        f"{safe_symbol(symbol)}_lstm_predictions.csv"
    )

    if not file_path.exists():
        print("LSTM predictions not found.")
        return []

    df = pd.read_csv(file_path)

    actual_col = find_column(
        df, ["Actual"]
    )

    predicted_col = find_column(
        df, ["LSTM Prediction"]
    )

    baseline_col = find_column(
        df, ["Baseline Prediction"]
    )

    if not all([actual_col, predicted_col, baseline_col]):
        print("LSTM prediction columns are missing.")
        return []

    metrics = calculate_prediction_metrics(
        df[actual_col],
        df[predicted_col],
        df[baseline_col]
    )

    return [{

        "Model": "LSTM",

        "Category": "Deep Learning",

        "Configuration": "60-day lookback, 2 LSTM layers",

        **metrics,

        "Evaluation": "Walk-forward validation"

    }]


# ============================================================
# 5. CREATE UNIFIED COMPARISON
# ============================================================

def compare_all_models(symbol):

    print("\n" + "=" * 75)
    print(f"UNIFIED MODEL COMPARISON: {symbol}")
    print("=" * 75)

    all_results = []

    print("\nLoading Traditional ML models...")
    all_results.extend(
        load_traditional_models(symbol)
    )

    print("\nLoading ARIMA...")
    all_results.extend(
        load_arima_results(symbol)
    )

    print("\nLoading SARIMA...")
    all_results.extend(
        load_sarima_results(symbol)
    )

    print("\nLoading LSTM...")
    all_results.extend(
        load_lstm_results(symbol)
    )

    if not all_results:
        raise ValueError(
            "No model results were found."
        )

    results_df = pd.DataFrame(all_results)

    # Sort by RMSE
    results_df = results_df.sort_values(
        by="RMSE",
        ascending=True,
        na_position="last"
    ).reset_index(drop=True)

    results_df.insert(
        0,
        "Rank",
        range(1, len(results_df) + 1)
    )

    # Save unified comparison
    output_path = (
        MODEL_DIR /
        f"{safe_symbol(symbol)}_unified_comparison.csv"
    )

    results_df.to_csv(
        output_path,
        index=False
    )

    # --------------------------------------------------------
    # DISPLAY RESULTS
    # --------------------------------------------------------

    print("\n" + "=" * 100)
    print("UNIFIED MODEL PERFORMANCE")
    print("=" * 100)

    print(
        results_df.to_string(index=False)
    )

    print("\n" + "=" * 75)
    print("BEST MODEL BY CATEGORY")
    print("=" * 75)

    for category in results_df["Category"].unique():

        category_df = results_df[
            results_df["Category"] == category
        ].dropna(subset=["RMSE"])

        if category_df.empty:
            continue

        best = category_df.iloc[0]

        print(
            f"{category}: {best['Model']} "
            f"(RMSE: {best['RMSE']:.4f})"
        )

    print("\nUnified comparison saved:")
    print(output_path)

    return results_df


# ============================================================
# 6. RUN PROGRAM
# ============================================================

if __name__ == "__main__":

    symbol = "RELIANCE.NS"

    try:

        results = compare_all_models(symbol)

        print("\nCOMPARISON COMPLETED SUCCESSFULLY")

    except Exception as error:

        print("\nPROGRAM ERROR:")
        print(error)