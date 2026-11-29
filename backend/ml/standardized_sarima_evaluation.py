import warnings
import numpy as np
import pandas as pd

from pathlib import Path
from statsmodels.tsa.statespace.sarimax import SARIMAX
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

warnings.filterwarnings("ignore")

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "datasets"
EVALUATION_DIR = BASE_DIR / "evaluation"

EVALUATION_DIR.mkdir(parents=True, exist_ok=True)

NON_SEASONAL_ORDER = (1, 1, 1)

SARIMA_CONFIGS = [
    (1, 0, 0, 5),
    (0, 0, 1, 5),
    (1, 0, 1, 5),
    (1, 1, 1, 5)
]


# --------------------------------------------------
# LOAD DATA
# --------------------------------------------------

def load_data(symbol):

    safe_symbol = symbol.replace(".", "_")

    raw_path = DATA_DIR / f"{safe_symbol}.csv"
    processed_path = DATA_DIR / f"{safe_symbol}_processed.csv"

    # Read dates as strings first
    raw = pd.read_csv(
        raw_path,
        index_col=0
    )

    processed = pd.read_csv(
        processed_path,
        index_col=0
    )

    # Convert all dates consistently to timezone-naive UTC
    raw.index = pd.to_datetime(
        raw.index,
        utc=True,
        errors="coerce"
    ).tz_convert(None)

    processed.index = pd.to_datetime(
        processed.index,
        utc=True,
        errors="coerce"
    ).tz_convert(None)

    # Remove invalid dates
    raw = raw[~raw.index.isna()]
    processed = processed[~processed.index.isna()]

    raw = raw.sort_index()
    processed = processed.sort_index()

    raw["close"] = pd.to_numeric(
        raw["close"], errors="coerce"
    )

    raw = raw.dropna(subset=["close"])
    raw = raw[raw["close"] > 0]

    processed = processed.dropna(
        subset=["close", "next_close"]
    )

    return raw["close"], processed

# --------------------------------------------------
# METRICS
# --------------------------------------------------

def calculate_metrics(actual, predicted, current):

    mae = mean_absolute_error(actual, predicted)

    rmse = np.sqrt(
        mean_squared_error(actual, predicted)
    )

    r2 = r2_score(actual, predicted)

    actual_direction = np.sign(actual - current)
    predicted_direction = np.sign(predicted - current)

    directional_accuracy = np.mean(
        actual_direction == predicted_direction
    ) * 100

    return {
        "MAE": mae,
        "RMSE": rmse,
        "R2": r2,
        "Directional Accuracy (%)": directional_accuracy
    }


# --------------------------------------------------
# SELECT CONFIGURATION USING TRAINING DATA ONLY
# --------------------------------------------------

def select_sarima_configuration(training_prices):

    results = []

    print("\nSelecting SARIMA configuration using training data...")

    for seasonal in SARIMA_CONFIGS:

        seasonal_order = seasonal

        try:

            model = SARIMAX(
                training_prices,
                order=NON_SEASONAL_ORDER,
                seasonal_order=seasonal_order,
                enforce_stationarity=False,
                enforce_invertibility=False
            )

            fitted = model.fit(
                disp=False,
                maxiter=100
            )

            results.append({
                "seasonal_order": seasonal_order,
                "aic": fitted.aic
            })

            print(
                f"SARIMA{NON_SEASONAL_ORDER}"
                f"x{seasonal_order} | AIC: {fitted.aic:.2f}"
            )

        except Exception as error:

            print(
                f"Configuration {seasonal_order} failed: {error}"
            )

    if not results:
        raise ValueError("No SARIMA configuration could be fitted.")

    best = min(results, key=lambda x: x["aic"])

    print(
        f"\nSelected seasonal order: {best['seasonal_order']}"
    )

    return best["seasonal_order"]


# --------------------------------------------------
# STANDARDIZED SARIMA EVALUATION
# --------------------------------------------------

def evaluate_sarima(symbol):

    print("\n" + "=" * 60)
    print("STANDARDIZED SARIMA EVALUATION")
    print("=" * 60)

    raw_prices, processed = load_data(symbol)

    # Same chronological split as traditional ML and ARIMA
    split_index = int(len(processed) * 0.80)

    train_data = processed.iloc[:split_index - 1]
    test_data = processed.iloc[split_index:]

    print(f"\nTraining observations: {len(train_data)}")
    print(f"Testing observations: {len(test_data)}")

    print(
        f"Testing period: {test_data.index[0]} "
        f"to {test_data.index[-1]}"
    )

    # Select seasonal configuration using training data only
    training_end_date = train_data.index[-1]

    selection_prices = raw_prices.loc[:training_end_date]

    seasonal_order = select_sarima_configuration(
        selection_prices
    )

    actual_values = []
    predicted_values = []
    current_prices = []
    prediction_dates = []

    print("\nStarting SARIMA walk-forward evaluation...")

    for i, (date, row) in enumerate(test_data.iterrows()):

        # Only historical prices available up to this date
        history = raw_prices.loc[:date]

        # Numeric index avoids Statsmodels index errors
        history = pd.Series(
            history.to_numpy(dtype=float),
            index=pd.RangeIndex(len(history))
        )

        try:

            model = SARIMAX(
                history,
                order=NON_SEASONAL_ORDER,
                seasonal_order=seasonal_order,
                enforce_stationarity=False,
                enforce_invertibility=False
            )

            fitted_model = model.fit(
                disp=False,
                maxiter=100
            )

            forecast = fitted_model.forecast(steps=1)

            predicted_price = float(
                np.asarray(forecast).reshape(-1)[0]
            )

        except Exception as error:

            raise RuntimeError(
                f"SARIMA failed at observation {i}: {error}"
            )

        actual_price = float(row["next_close"])
        current_price = float(row["close"])

        actual_values.append(actual_price)
        predicted_values.append(predicted_price)
        current_prices.append(current_price)
        prediction_dates.append(date)

        if (i + 1) % 25 == 0:
            print(
                f"Processed {i + 1}/{len(test_data)} observations"
            )

    actual = np.array(actual_values)
    predicted = np.array(predicted_values)
    current = np.array(current_prices)

    # SARIMA metrics
    metrics = calculate_metrics(
        actual,
        predicted,
        current
    )

    # Previous-close baseline
    baseline_predictions = current.copy()

    baseline_metrics = calculate_metrics(
        actual,
        baseline_predictions,
        current
    )
    baseline_metrics["Directional Accuracy (%)"] = np.nan

    # Display results
    print("\nSARIMA RESULTS")
    print("-" * 45)

    for metric, value in metrics.items():
        print(f"{metric}: {value:.4f}")

    print("\nPREVIOUS-CLOSE BASELINE")
    print("-" * 45)

    for metric, value in baseline_metrics.items():
        print(f"{metric}: {value:.4f}")

    # Save predictions
    predictions_df = pd.DataFrame({
        "Date": prediction_dates,
        "Current Price": current,
        "Actual": actual,
        "SARIMA Prediction": predicted,
        "Previous Close Prediction": baseline_predictions
    })

    safe_symbol = symbol.replace(".", "_")

    predictions_path = (
        EVALUATION_DIR /
        f"{safe_symbol}_sarima_predictions.csv"
    )

    predictions_df.to_csv(
        predictions_path,
        index=False
    )

    # Save metrics
    results_df = pd.DataFrame([
        {
            "Model": "SARIMA",
            "Category": "Statistical",
            "Order": str(NON_SEASONAL_ORDER),
            "Seasonal Order": str(seasonal_order),
            **metrics
        },
        {
            "Model": "Previous Close Baseline",
            "Category": "Baseline",
            "Order": "-",
            "Seasonal Order": "-",
            **baseline_metrics
        }
    ])

    results_path = (
        EVALUATION_DIR /
        f"{safe_symbol}_sarima_evaluation.csv"
    )

    results_df.to_csv(
        results_path,
        index=False
    )

    print("\nEvaluation completed!")
    print(f"Metrics: {results_path}")
    print(f"Predictions: {predictions_path}")

    return results_df


# --------------------------------------------------
# RUN
# --------------------------------------------------

if __name__ == "__main__":

    stocks = ["TCS.NS", "AAPL", "TTWO"]

    for symbol in stocks:
        try:
            evaluate_sarima(symbol)
        except Exception as error:
            print(f"\nSARIMA evaluation failed for {symbol}: {error}")