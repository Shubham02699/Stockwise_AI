import pandas as pd
import numpy as np

from pathlib import Path


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
EVALUATION_DIR = BASE_DIR / "evaluation"

SYMBOL = "RELIANCE.NS"
SAFE_SYMBOL = SYMBOL.replace(".", "_")


# --------------------------------------------------
# LOAD EVALUATION FILES
# --------------------------------------------------

def load_evaluation_file(filename):

    file_path = EVALUATION_DIR / filename

    if not file_path.exists():
        raise FileNotFoundError(
            f"Evaluation file not found: {file_path}"
        )

    return pd.read_csv(file_path)


# --------------------------------------------------
# BUILD UNIFIED LEADERBOARD
# --------------------------------------------------

def create_unified_evaluation():

    print("\n" + "=" * 65)
    print("STOCKWISE AI - UNIFIED MODEL EVALUATION")
    print("=" * 65)

    # Load all four evaluation reports
    traditional = load_evaluation_file(
        f"{SAFE_SYMBOL}_traditional_evaluation.csv"
    )

    arima = load_evaluation_file(
        f"{SAFE_SYMBOL}_arima_evaluation.csv"
    )

    sarima = load_evaluation_file(
        f"{SAFE_SYMBOL}_sarima_evaluation.csv"
    )

    lstm = load_evaluation_file(
        f"{SAFE_SYMBOL}_lstm_evaluation.csv"
    )

    # --------------------------------------------------
    # EXTRACT MODEL RESULTS
    # --------------------------------------------------

    traditional_models = traditional[
        traditional["Category"] != "Baseline"
    ].copy()

    arima_models = arima[
        arima["Category"] != "Baseline"
    ].copy()

    sarima_models = sarima[
        sarima["Category"] != "Baseline"
    ].copy()

    lstm_models = lstm[
        lstm["Category"] != "Baseline"
    ].copy()

    # Combine all models
    models = pd.concat(
        [
            traditional_models,
            arima_models,
            sarima_models,
            lstm_models
        ],
        ignore_index=True,
        sort=False
    )

    # --------------------------------------------------
    # EXTRACT BASELINE
    # --------------------------------------------------

    baseline = traditional[
        traditional["Category"] == "Baseline"
    ].copy()

    if baseline.empty:
        raise ValueError(
            "Previous-close baseline not found."
        )

    baseline = baseline.iloc[[0]].copy()

    baseline["Directional Accuracy (%)"] = np.nan

    # --------------------------------------------------
    # CALCULATE BASELINE IMPROVEMENT
    # --------------------------------------------------

    baseline_mae = float(baseline.iloc[0]["MAE"])
    baseline_rmse = float(baseline.iloc[0]["RMSE"])

    models["MAE Improvement (%)"] = (
        (baseline_mae - models["MAE"])
        / baseline_mae
    ) * 100

    models["RMSE Improvement (%)"] = (
        (baseline_rmse - models["RMSE"])
        / baseline_rmse
    ) * 100

    # Positive value = better than baseline
    # Negative value = worse than baseline

    # Rank actual models, excluding baseline
    models["RMSE Rank"] = (
        models["RMSE"].rank(
            method="min",
            ascending=True
        ).astype(int)
    )

    models = models.sort_values(
        by="RMSE",
        ascending=True
    )

    # Add baseline to the combined leaderboard
    baseline["MAE Improvement (%)"] = 0.0
    baseline["RMSE Improvement (%)"] = 0.0
    baseline["RMSE Rank"] = np.nan

    leaderboard = pd.concat(
        [models, baseline],
        ignore_index=True,
        sort=False
    )

    leaderboard = leaderboard.sort_values(
        by="RMSE",
        ascending=True
    )

    # --------------------------------------------------
    # SAVE UNIFIED RESULTS
    # --------------------------------------------------

    output_path = (
        EVALUATION_DIR /
        f"{SAFE_SYMBOL}_unified_evaluation.csv"
    )

    leaderboard.to_csv(
        output_path,
        index=False
    )

    # --------------------------------------------------
    # DISPLAY LEADERBOARD
    # --------------------------------------------------

    display_columns = [
        "RMSE Rank",
        "Model",
        "Category",
        "MAE",
        "RMSE",
        "R2",
        "Directional Accuracy (%)",
        "MAE Improvement (%)",
        "RMSE Improvement (%)"
    ]

    print("\nFINAL MODEL LEADERBOARD")
    print("=" * 110)

    print(
        leaderboard[display_columns].to_string(
            index=False,
            float_format=lambda value: f"{value:.4f}"
        )
    )

    # --------------------------------------------------
    # BEST MODEL
    # --------------------------------------------------

    best_model = models.iloc[0]

    print("\n" + "=" * 65)
    print("BEST PERFORMING MODEL")
    print("=" * 65)

    print(f"Model: {best_model['Model']}")
    print(f"Category: {best_model['Category']}")
    print(f"MAE: {best_model['MAE']:.4f}")
    print(f"RMSE: {best_model['RMSE']:.4f}")
    print(
        "Directional Accuracy: "
        f"{best_model['Directional Accuracy (%)']:.2f}%"
    )

    print(
        f"RMSE Improvement over baseline: "
        f"{best_model['RMSE Improvement (%)']:.2f}%"
    )

    print("\nUnified evaluation completed!")
    print(f"Saved to: {output_path}")

    return leaderboard


# --------------------------------------------------
# RUN
# --------------------------------------------------

if __name__ == "__main__":

    create_unified_evaluation()