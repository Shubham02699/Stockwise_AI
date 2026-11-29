import warnings
import numpy as np
import pandas as pd

from pathlib import Path
from statsmodels.tsa.arima.model import ARIMA
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

warnings.filterwarnings("ignore")

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "datasets"
EVALUATION_DIR = BASE_DIR / "evaluation"

EVALUATION_DIR.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------
# LOAD DATA
# --------------------------------------------------

def load_data(symbol):

    safe_symbol = symbol.replace(".", "_")

    raw_path = DATA_DIR / f"{safe_symbol}.csv"
    processed_path = DATA_DIR / f"{safe_symbol}_processed.csv"

    if not raw_path.exists():
        raise FileNotFoundError(raw_path)

    if not processed_path.exists():
        raise FileNotFoundError(processed_path)

    raw = pd.read_csv(
        raw_path,
        index_col=0,
        parse_dates=True
    )

    processed = pd.read_csv(
        processed_path,
        index_col=0,
        parse_dates=True
    )

    raw.index = pd.to_datetime(raw.index, utc=True).tz_convert(None)
    processed.index = pd.to_datetime(processed.index, utc=True).tz_convert(None)

    if raw.index.tz is not None:
        raw.index = raw.index.tz_localize(None)

    if processed.index.tz is not None:
        processed.index = processed.index.tz_localize(None)

    raw.sort_index(inplace=True)
    processed.sort_index(inplace=True)

    raw["close"] = pd.to_numeric(
        raw["close"], errors="coerce"
    )

    raw.dropna(subset=["close"], inplace=True)

    processed.dropna(
        subset=["close", "next_close"],
        inplace=True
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
# SELECT ARIMA ORDER USING TRAINING DATA
# --------------------------------------------------

def select_order(training_prices):

    configurations = [
        (0, 1, 0),
        (0, 1, 1),
        (1, 1, 0),
        (1, 1, 1),
        (2, 1, 1),
        (3, 1, 3)
    ]

    results = []

    print("\nSelecting ARIMA configuration...")

    for order in configurations:

        try:

            model = ARIMA(
                training_prices,
                order=order,
                enforce_stationarity=False,
                enforce_invertibility=False
            )

            fitted = model.fit()

            results.append({
                "order": order,
                "aic": fitted.aic
            })

            print(
                f"ARIMA{order} | AIC: {fitted.aic:.2f}"
            )

        except Exception as error:

            print(f"ARIMA{order} failed: {error}")

    if not results:
        raise ValueError("No ARIMA configuration could be fitted.")

    best = min(results, key=lambda x: x["aic"])

    print(f"\nSelected ARIMA order: {best['order']}")

    return best["order"]


# --------------------------------------------------
# STANDARDIZED ARIMA EVALUATION
# --------------------------------------------------

def evaluate_arima(symbol):

    print("\n" + "=" * 60)
    print("STANDARDIZED ARIMA EVALUATION")
    print("=" * 60)

    raw_prices, processed = load_data(symbol)

    # Use exactly the same split as traditional ML
    split_index = int(len(processed) * 0.80)

    train_data = processed.iloc[:split_index - 1]
    test_data = processed.iloc[split_index:]

    print(f"\nTraining observations: {len(train_data)}")
    print(f"Testing observations: {len(test_data)}")

    print(
        f"Testing period: {test_data.index[0]} "
        f"to {test_data.index[-1]}"
    )

    # Select ARIMA order using training-period prices only
    training_end_date = train_data.index[-1]

    selection_prices = raw_prices.loc[:training_end_date]

    order = select_order(selection_prices)

    actual_values = []
    predicted_values = []
    current_prices = []
    prediction_dates = []

    print("\nStarting walk-forward evaluation...")

    # Walk-forward one-step-ahead forecasting
    for i, (date, row) in enumerate(test_data.iterrows()):

        history = raw_prices.loc[:date]

        if history.empty:
            raise ValueError(f"No price history available for {date}")
        # Use a numeric index to avoid Statsmodels index errors
        history = pd.Series(
            history.to_numpy(dtype=float),
            index=pd.RangeIndex(len(history))
        )
        model = ARIMA(
        history,
        order=order,
        enforce_stationarity=False,
        enforce_invertibility=False
        )

        fitted_model = model.fit()

        forecast = fitted_model.forecast(steps=1)

        predicted_price = float(
            np.asarray(forecast).reshape(-1)[0]
        )

        actual_price = float(row["next_close"])
        current_price = float(row["close"])

        predicted_values.append(predicted_price)
        actual_values.append(actual_price)
        current_prices.append(current_price)
        prediction_dates.append(date)

        if (i + 1) % 25 == 0:
            print(
                f"Processed {i + 1}/{len(test_data)} observations"
            )

    # Convert to arrays
    actual = np.array(actual_values)
    predicted = np.array(predicted_values)
    current = np.array(current_prices)

    # Calculate metrics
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
    print("\nARIMA RESULTS")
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
        "ARIMA Prediction": predicted,
        "Previous Close Prediction": baseline_predictions
    })

    safe_symbol = symbol.replace(".", "_")

    predictions_path = (
        EVALUATION_DIR /
        f"{safe_symbol}_arima_predictions.csv"
    )

    predictions_df.to_csv(predictions_path, index=False)

    # Save metrics
    results_df = pd.DataFrame([
        {
            "Model": "ARIMA",
            "Category": "Statistical",
            "Order": str(order),
            **metrics
        },
        {
            "Model": "Previous Close Baseline",
            "Category": "Baseline",
            "Order": "-",
            **baseline_metrics
        }
    ])

    results_path = (
        EVALUATION_DIR /
        f"{safe_symbol}_arima_evaluation.csv"
    )

    results_df.to_csv(results_path, index=False)

    print("\nEvaluation completed!")
    print(f"Metrics: {results_path}")
    print(f"Predictions: {predictions_path}")

    return results_df


# --------------------------------------------------
# RUN
# --------------------------------------------------

if __name__ == "__main__":

    stocks = [
        "TCS.NS",
        "AAPL",
        "TTWO"
    ]

    for symbol in stocks:

        try:
            evaluate_arima(symbol)

        except Exception as error:
            print(f"\nARIMA evaluation failed for {symbol}: {error}")