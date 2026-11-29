import warnings
import joblib
import numpy as np
import pandas as pd

from statsmodels.tsa.stattools import adfuller

from pathlib import Path
from statsmodels.tsa.arima.model import ARIMA
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

import warnings
from statsmodels.tsa.arima.model import ARIMA

import matplotlib.pyplot as plt

from statsmodels.graphics.tsaplots import plot_acf, plot_pacf

from sklearn.metrics import mean_absolute_error, mean_squared_error

warnings.filterwarnings("ignore")

BASE_DIR = Path(__file__).resolve().parent
DATASET_DIR = BASE_DIR / "datasets"
MODEL_DIR = BASE_DIR / "models"

MODEL_DIR.mkdir(parents=True, exist_ok=True)


def load_stock_prices(symbol):

    safe_symbol = symbol.replace(".", "_")
    file_path = DATASET_DIR / f"{safe_symbol}.csv"

    if not file_path.exists():
        raise FileNotFoundError(f"Dataset not found: {file_path}")

    df = pd.read_csv(file_path, index_col=0, parse_dates=True)

    if "close" not in df.columns:
        raise ValueError("Dataset must contain a close column.")

    prices = pd.to_numeric(df["close"], errors="coerce").dropna()

    prices.index = pd.to_datetime(prices.index)

    if prices.index.tz is not None:
        prices.index = prices.index.tz_localize(None)

    prices = prices[~prices.index.duplicated(keep="last")]
    prices = prices.sort_index()
    prices = prices[prices > 0]

    if len(prices) < 100:
        raise ValueError("Not enough historical data for ARIMA.")

    return prices

def check_stationarity(symbol):
    prices = load_stock_prices(symbol)

    if prices is None or prices.empty:
        print("No stock data available.")
        return

    print("\nOriginal Stock Prices")
    original_result = adfuller(prices)

    print(f"ADF Statistic: {original_result[0]:.4f}")
    print(f"P-value: {original_result[1]:.6f}")

    if original_result[1] <= 0.05:
        print("Original data is Stationary")
        return

    print("\nApplying First Differencing...")
    differenced = prices.diff().dropna()

    diff_result = adfuller(differenced)

    print("\nADF Test After First Differencing")
    print("---------------------------------")
    print(f"ADF Statistic: {diff_result[0]:.4f}")
    print(f"P-value: {diff_result[1]:.6f}")

    if diff_result[1] <= 0.05:
        print("Differenced data is Stationary")
        print("Recommended ARIMA differencing parameter: d = 1")
    else:
        print("Data is still Non-Stationary")
        print("Further investigation is required.")

def select_arima_order(data, d=1, max_p=3, max_q=3):

    print("\nAutomatic ARIMA Parameter Selection")
    print("=" * 50)

    results = []

    for p in range(max_p + 1):
        for q in range(max_q + 1):

            order = (p, d, q)

            try:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")

                    model = ARIMA(
                        data,
                        order=order,
                        enforce_stationarity=False,
                        enforce_invertibility=False
                    )

                    fitted_model = model.fit()

                results.append({
                    "order": order,
                    "aic": fitted_model.aic,
                    "bic": fitted_model.bic
                })

                print(
                    f"ARIMA{order} | "
                    f"AIC: {fitted_model.aic:.2f} | "
                    f"BIC: {fitted_model.bic:.2f}"
                )

            except Exception as e:
                print(f"ARIMA{order} failed: {e}")

    if not results:
        raise ValueError("No ARIMA model could be fitted.")

    # Select the model with the lowest AIC
    best_model = min(results, key=lambda x: x["aic"])

    print("\nBest ARIMA Configuration")
    print("-" * 40)
    print(f"Order: {best_model['order']}")
    print(f"AIC: {best_model['aic']:.2f}")
    print(f"BIC: {best_model['bic']:.2f}")

    return best_model["order"]

def train_arima(symbol, order=(5, 1, 0), test_size=0.2):

    print(f"\nTraining ARIMA for {symbol}")
    print("=" * 50)

    prices = load_stock_prices(symbol)

    # Preserve actual trading dates for visualization
    dates = prices.index

    # Use numeric index to avoid Statsmodels frequency errors
    prices = pd.Series(
        prices.to_numpy(dtype=float),
        index=pd.RangeIndex(len(prices))
    )

    # Chronological train-test split
    split_index = int(len(prices) * (1 - test_size))

    train_data = prices.iloc[:split_index]
    test_data = prices.iloc[split_index:]

    order = select_arima_order(train_data, d=1)

    print(f"Training observations: {len(train_data)}")
    print(f"Testing observations: {len(test_data)}")
    print(f"ARIMA order: {order}")

    # Train model
    model = ARIMA(
        train_data,
        order=order,
        enforce_stationarity=False,
        enforce_invertibility=False
    )

    fitted_model = model.fit()

    # Forecast test period
    forecast = fitted_model.forecast(steps=len(test_data))

    actual = test_data.to_numpy()
    predicted = np.asarray(forecast)

    # Evaluation metrics
    mae = mean_absolute_error(actual, predicted)

    rmse = np.sqrt(
        mean_squared_error(actual, predicted)
    )

    r2 = r2_score(actual, predicted)

    # Directional accuracy
    previous_prices = prices.iloc[split_index - 1:-1].to_numpy()

    actual_direction = actual > previous_prices
    predicted_direction = predicted > previous_prices

    directional_accuracy = np.mean(
        actual_direction == predicted_direction
    ) * 100

    # Previous-close baseline
    baseline_predictions = np.concatenate([
        [train_data.iloc[-1]],
        test_data.iloc[:-1].to_numpy()
    ])

    baseline_mae = mean_absolute_error(
        actual, baseline_predictions
    )

    baseline_rmse = np.sqrt(
        mean_squared_error(actual, baseline_predictions)
    )

    # Display results
    print("\nARIMA Evaluation")
    print("-" * 40)
    print(f"MAE: {mae:.4f}")
    print(f"RMSE: {rmse:.4f}")
    print(f"R2 Score: {r2:.4f}")
    print(f"Directional Accuracy: {directional_accuracy:.2f}%")

    print("\nPrevious-Close Baseline")
    print("-" * 40)
    print(f"Baseline MAE: {baseline_mae:.4f}")
    print(f"Baseline RMSE: {baseline_rmse:.4f}")

    # Save predictions for future charts
    results = pd.DataFrame({
        "date": dates[split_index:],
        "actual": actual,
        "predicted": predicted
    })

    safe_symbol = symbol.replace(".", "_")

    results_path = MODEL_DIR / f"{safe_symbol}_arima_predictions.csv"
    results.to_csv(results_path, index=False)

    # Train final model using all available observations
    final_model = ARIMA(
        prices,
        order=order,
        enforce_stationarity=False,
        enforce_invertibility=False
    ).fit()

    model_path = MODEL_DIR / f"{safe_symbol}_arima.joblib"

    joblib.dump(final_model, model_path)

    print("\nModel saved successfully!")
    print(f"Model: {model_path}")
    print(f"Predictions: {results_path}")

    return {
        "symbol": symbol,
        "model": "ARIMA",
        "order": order,
        "mae": float(mae),
        "rmse": float(rmse),
        "r2": float(r2),
        "directional_accuracy": float(directional_accuracy),
        "baseline_mae": float(baseline_mae),
        "baseline_rmse": float(baseline_rmse)
    }


def predict_arima(symbol, steps=1):

    safe_symbol = symbol.replace(".", "_")

    model_path = MODEL_DIR / f"{safe_symbol}_arima.joblib"

    if not model_path.exists():
        raise FileNotFoundError(
            "ARIMA model not found. Train the model first."
        )

    model = joblib.load(model_path)

    forecast = model.forecast(steps=steps)

    return {
        "symbol": symbol,
        "model": "ARIMA",
        "predictions": [
            float(value) for value in forecast
        ]
    }

def walk_forward_validation(symbol, test_size=0.2):

    print("\nWALK-FORWARD VALIDATION")
    print("=" * 50)

    prices = load_stock_prices(symbol)

    if prices is None or len(prices) < 100:
        raise ValueError("Insufficient stock data.")

    split_index = int(len(prices) * (1 - test_size))

    train_data = prices.iloc[:split_index]
    test_data = prices.iloc[split_index:]

    # Select parameters using training data only
    best_order = select_arima_order(train_data, d=1)

    print(f"\nSelected ARIMA order: {best_order}")
    print(f"Training observations: {len(train_data)}")
    print(f"Testing observations: {len(test_data)}")

    history = list(train_data)
    predictions = []
    actual_values = []

    for i, actual in enumerate(test_data):

        try:
            model = ARIMA(
                history,
                order=best_order,
                enforce_stationarity=False,
                enforce_invertibility=False
            )

            fitted_model = model.fit()

            forecast = fitted_model.forecast(steps=1)[0]

            predictions.append(float(forecast))
            actual_values.append(float(actual))

            # Add actual observation before forecasting next day
            history.append(float(actual))

            if (i + 1) % 25 == 0:
                print(f"Processed {i + 1}/{len(test_data)} observations")

        except Exception as e:
            print(f"Error at observation {i}: {e}")
            raise

    # Previous-close baseline
    baseline_predictions = test_data.shift(1).copy()
    baseline_predictions.iloc[0] = train_data.iloc[-1]

    # Evaluation
    arima_mae = mean_absolute_error(actual_values, predictions)
    arima_rmse = np.sqrt(
        mean_squared_error(actual_values, predictions)
    )

    baseline_mae = mean_absolute_error(
        actual_values, baseline_predictions
    )

    baseline_rmse = np.sqrt(
        mean_squared_error(actual_values, baseline_predictions)
    )

    # Directional accuracy
    previous_prices = [
        float(train_data.iloc[-1])
    ] + [float(x) for x in test_data.iloc[:-1]]

    actual_direction = np.array(actual_values) > np.array(previous_prices)
    predicted_direction = np.array(predictions) > np.array(previous_prices)

    directional_accuracy = np.mean(
        actual_direction == predicted_direction
    ) * 100

    print("\nARIMA RESULTS")
    print("-" * 40)
    print(f"MAE: {arima_mae:.4f}")
    print(f"RMSE: {arima_rmse:.4f}")
    print(f"Directional Accuracy: {directional_accuracy:.2f}%")

    print("\nPREVIOUS-CLOSE BASELINE")
    print("-" * 40)
    print(f"MAE: {baseline_mae:.4f}")
    print(f"RMSE: {baseline_rmse:.4f}")

    return {
        "symbol": symbol,
        "order": best_order,
        "arima_mae": arima_mae,
        "arima_rmse": arima_rmse,
        "directional_accuracy": directional_accuracy,
        "baseline_mae": baseline_mae,
        "baseline_rmse": baseline_rmse
    }
def plot_acf_pacf(symbol):

    prices = load_stock_prices(symbol)

    if prices is None or prices.empty:
        raise ValueError("No stock data available.")

    # First differencing
    differenced = prices.diff().dropna()

    print("\nGenerating ACF and PACF plots...")

    fig, axes = plt.subplots(2, 1, figsize=(12, 8))

    # ACF plot
    plot_acf(
        differenced,
        lags=40,
        ax=axes[0]
    )

    axes[0].set_title("ACF - Autocorrelation Function")

    # PACF plot
    plot_pacf(
        differenced,
        lags=40,
        ax=axes[1],
        method="ywm"
    )

    axes[1].set_title("PACF - Partial Autocorrelation Function")

    plt.tight_layout()
    plt.show()

def compare_arima_models(symbol, test_size=0.2):

    print("\nARIMA MODEL COMPARISON")
    print("=" * 60)

    prices = load_stock_prices(symbol)

    if prices is None or len(prices) < 100:
        raise ValueError("Insufficient stock data.")

    split_index = int(len(prices) * (1 - test_size))

    train_data = prices.iloc[:split_index]
    test_data = prices.iloc[split_index:]

    # Candidate configurations
    configurations = [
        (0, 1, 0),
        (0, 1, 1),
        (1, 1, 0),
        (1, 1, 1),
        (2, 1, 1)
    ]

    results = []

    # Previous-close baseline
    baseline_predictions = [
        float(train_data.iloc[-1])
    ] + [
        float(x) for x in test_data.iloc[:-1]
    ]

    baseline_mae = mean_absolute_error(
        test_data, baseline_predictions
    )

    baseline_rmse = np.sqrt(
        mean_squared_error(test_data, baseline_predictions)
    )

    for order in configurations:

        print(f"\nTesting ARIMA{order}...")

        history = list(train_data)
        predictions = []

        for i, actual in enumerate(test_data):

            model = ARIMA(
                history,
                order=order,
                enforce_stationarity=False,
                enforce_invertibility=False
            )

            fitted_model = model.fit()

            forecast = fitted_model.forecast(steps=1)[0]

            predictions.append(float(forecast))
            history.append(float(actual))

        mae = mean_absolute_error(
            test_data, predictions
        )

        rmse = np.sqrt(
            mean_squared_error(test_data, predictions)
        )

        previous_prices = np.array(baseline_predictions)

        actual_direction = (
            np.array(test_data) > previous_prices
        )

        predicted_direction = (
            np.array(predictions) > previous_prices
        )

        directional_accuracy = np.mean(
            actual_direction == predicted_direction
        ) * 100

        results.append({
            "Order": str(order),
            "MAE": mae,
            "RMSE": rmse,
            "Directional Accuracy": directional_accuracy
        })

        print(f"MAE: {mae:.4f}")
        print(f"RMSE: {rmse:.4f}")
        print(f"Directional Accuracy: {directional_accuracy:.2f}%")

    # Results table
    results_df = pd.DataFrame(results)

    print("\nFINAL COMPARISON")
    print("=" * 60)
    print(results_df.to_string(index=False))

    print("\nPREVIOUS-CLOSE BASELINE")
    print(f"MAE: {baseline_mae:.4f}")
    print(f"RMSE: {baseline_rmse:.4f}")

    # Save comparison
    output_path = (
        MODEL_DIR / f"{symbol.replace('.', '_')}_arima_comparison.csv"
    )

    results_df.to_csv(output_path, index=False)

    print(f"\nResults saved to: {output_path}")

    return results_df
    
if __name__ == "__main__":

    symbol = "RELIANCE.NS"

    try:
        compare_arima_models(symbol)

    except Exception as error:
        print(f"\nError: {error}")