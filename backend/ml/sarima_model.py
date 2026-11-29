import warnings
import joblib
import numpy as np
import pandas as pd

from pathlib import Path
from statsmodels.tsa.statespace.sarimax import SARIMAX
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


# ============================================================
# CONFIGURATION
# ============================================================

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "datasets"
MODEL_DIR = BASE_DIR / "models"

MODEL_DIR.mkdir(parents=True, exist_ok=True)

warnings.filterwarnings("ignore")

# SARIMA configurations to compare
SARIMA_CONFIGS = [
    (1, 0, 0, 5),
    (0, 0, 1, 5),
    (1, 0, 1, 5),
    (1, 1, 1, 5)
]

NON_SEASONAL_ORDER = (1, 1, 1)


# ============================================================
# 1. LOAD STOCK DATA
# ============================================================

def load_stock_prices(symbol):

    filename = f"{symbol.replace('.', '_')}.csv"
    file_path = DATA_DIR / filename

    if not file_path.exists():
        raise FileNotFoundError(
            f"Dataset not found: {file_path}"
        )

    df = pd.read_csv(file_path)

    if "Close" in df.columns:
        prices = df["Close"]
    elif "close" in df.columns:
        prices = df["close"]
    else:
        raise ValueError("Close price column not found.")

    prices = pd.to_numeric(prices, errors="coerce")
    prices = prices.replace([np.inf, -np.inf], np.nan)
    prices = prices.dropna()
    prices = prices[prices > 0].reset_index(drop=True)

    if len(prices) < 100:
        raise ValueError(
            "At least 100 valid observations are required."
        )

    return prices


# ============================================================
# 2. CALCULATE EVALUATION METRICS
# ============================================================

def calculate_metrics(actual, predicted, baseline):

    actual = np.array(actual)
    predicted = np.array(predicted)
    baseline = np.array(baseline)

    mae = mean_absolute_error(actual, predicted)

    rmse = np.sqrt(
        mean_squared_error(actual, predicted)
    )

    r2 = r2_score(actual, predicted)

    actual_direction = np.sign(
        actual - baseline
    )

    predicted_direction = np.sign(
        predicted - baseline
    )

    directional_accuracy = np.mean(
        actual_direction == predicted_direction
    ) * 100

    baseline_mae = mean_absolute_error(
        actual, baseline
    )

    baseline_rmse = np.sqrt(
        mean_squared_error(actual, baseline)
    )

    return {
        "MAE": round(mae, 4),
        "RMSE": round(rmse, 4),
        "R2": round(r2, 4),
        "Directional Accuracy (%)": round(
            directional_accuracy, 2
        ),
        "Baseline MAE": round(baseline_mae, 4),
        "Baseline RMSE": round(baseline_rmse, 4)
    }


# ============================================================
# 3. WALK-FORWARD VALIDATION
# ============================================================

def walk_forward_validation(
    data,
    order,
    seasonal_order,
    test_size=0.2
):

    split_index = int(len(data) * (1 - test_size))

    train = data[:split_index]
    test = data[split_index:]

    history = list(train)

    predictions = []
    actual_values = []
    baseline_predictions = []

    print(
        f"\nTraining observations: {len(train)}"
    )

    print(
        f"Testing observations: {len(test)}"
    )

    for i, actual in enumerate(test):

        try:

            model = SARIMAX(
                history,
                order=order,
                seasonal_order=seasonal_order,
                enforce_stationarity=False,
                enforce_invertibility=False
            )

            fitted_model = model.fit(
                disp=False,
                maxiter=100
            )

            forecast = fitted_model.forecast(steps=1)

            predicted_price = float(forecast[0])

        except Exception as error:

            raise RuntimeError(
                f"SARIMA failed at test step {i}: {error}"
            )

        predictions.append(predicted_price)

        actual_values.append(float(actual))

        # Previous closing price baseline
        baseline_predictions.append(
            float(history[-1])
        )

        # Add actual observation for next iteration
        history.append(float(actual))

        if (i + 1) % 50 == 0:
            print(
                f"Processed {i + 1}/{len(test)} observations"
            )

    return (
        actual_values,
        predictions,
        baseline_predictions
    )


# ============================================================
# 4. COMPARE SARIMA CONFIGURATIONS
# ============================================================

def compare_sarima_models(
    symbol,
    test_size=0.2
):

    print("\n" + "=" * 60)
    print(f"SARIMA MODEL COMPARISON: {symbol}")
    print("=" * 60)

    data = load_stock_prices(symbol)

    results = []

    best_model = None
    best_predictions = None
    best_actual = None
    best_baseline = None

    for seasonal in SARIMA_CONFIGS:

        seasonal_order = (
            seasonal[0],
            seasonal[1],
            seasonal[2],
            seasonal[3]
        )

        print("\n" + "-" * 60)

        print(
            f"Testing SARIMA {NON_SEASONAL_ORDER}"
        )

        print(
            f"Seasonal Order: {seasonal_order}"
        )

        try:

            actual, predicted, baseline = (
                walk_forward_validation(
                    data=data,
                    order=NON_SEASONAL_ORDER,
                    seasonal_order=seasonal_order,
                    test_size=test_size
                )
            )

            metrics = calculate_metrics(
                actual,
                predicted,
                baseline
            )

            result = {
                "Order": str(NON_SEASONAL_ORDER),
                "Seasonal Order": str(seasonal_order),
                **metrics
            }

            results.append(result)

            print("\nRESULTS")

            for key, value in metrics.items():

                print(f"{key}: {value}")

            # Select using RMSE
            if (
                best_model is None
                or metrics["RMSE"] < best_model["RMSE"]
            ):

                best_model = {
                    **result,
                    "RMSE": metrics["RMSE"]
                }

                best_predictions = predicted
                best_actual = actual
                best_baseline = baseline

        except Exception as error:

            print(
                f"Configuration failed: {error}"
            )

    if not results:

        raise RuntimeError(
            "All SARIMA configurations failed."
        )

    # --------------------------------------------------------
    # SAVE COMPARISON RESULTS
    # --------------------------------------------------------

    results_df = pd.DataFrame(results)

    results_df = results_df.sort_values(
        by="RMSE",
        ascending=True
    )

    comparison_path = (
        MODEL_DIR /
        f"{symbol.replace('.', '_')}_sarima_comparison.csv"
    )

    results_df.to_csv(
        comparison_path,
        index=False
    )

    print("\n" + "=" * 60)
    print("FINAL SARIMA COMPARISON")
    print("=" * 60)

    print(results_df.to_string(index=False))

    print("\nBest SARIMA Configuration:")

    print(
        f"Order: {best_model['Order']}"
    )

    print(
        f"Seasonal Order: {best_model['Seasonal Order']}"
    )

    print(
        f"RMSE: {best_model['RMSE']}"
    )

    print(
        f"\nBaseline RMSE: {best_model['Baseline RMSE']}"
    )

    # --------------------------------------------------------
    # SAVE BEST MODEL'S VALIDATION PREDICTIONS
    # --------------------------------------------------------

    prediction_df = pd.DataFrame({

        "Actual": best_actual,

        "SARIMA Prediction": best_predictions,

        "Baseline Prediction": best_baseline

    })

    prediction_path = (
        MODEL_DIR /
        f"{symbol.replace('.', '_')}_sarima_predictions.csv"
    )

    prediction_df.to_csv(
        prediction_path,
        index=False
    )

    print(
        f"\nComparison saved to: {comparison_path}"
    )

    print(
        f"Predictions saved to: {prediction_path}"
    )

    # --------------------------------------------------------
    # TRAIN BEST CONFIGURATION ON FULL DATA
    # --------------------------------------------------------

    print("\nTraining best configuration on full dataset...")

    seasonal_order = eval(
        best_model["Seasonal Order"]
    )

    final_model = SARIMAX(
        data,
        order=NON_SEASONAL_ORDER,
        seasonal_order=seasonal_order,
        enforce_stationarity=False,
        enforce_invertibility=False
    )

    final_fitted_model = final_model.fit(
        disp=False,
        maxiter=100
    )

    # Save trained model
    model_path = (
        MODEL_DIR /
        f"{symbol.replace('.', '_')}_sarima.joblib"
    )

    joblib.dump(
        final_fitted_model,
        model_path
    )

    print(
        f"Trained model saved to: {model_path}"
    )

    # --------------------------------------------------------
    # NEXT TRADING DAY PREDICTION
    # --------------------------------------------------------

    next_prediction = final_fitted_model.forecast(
    steps=1
    )

    current_price = float(data.iloc[-1])

    predicted_price = float(
    np.asarray(next_prediction).reshape(-1)[0]
    )

    change_percentage = (
        (predicted_price - current_price)
        / current_price
    ) * 100

    print("\n" + "=" * 60)
    print("NEXT TRADING DAY PREDICTION")
    print("=" * 60)

    print(
        f"Current Price: {current_price:.2f}"
    )

    print(
        f"Predicted Price: {predicted_price:.2f}"
    )

    print(
        f"Expected Change: {change_percentage:.2f}%"
    )

    return {
        "symbol": symbol,
        "best_order": NON_SEASONAL_ORDER,
        "best_seasonal_order": seasonal_order,
        "current_price": current_price,
        "predicted_price": predicted_price,
        "change_percentage": change_percentage,
        "metrics": best_model,
        "model_path": str(model_path)
    }


# ============================================================
# 5. RUN PROGRAM
# ============================================================

if __name__ == "__main__":

    symbol = "RELIANCE.NS"

    try:

        final_results = compare_sarima_models(
            symbol=symbol,
            test_size=0.2
        )

        print("\nPROGRAM COMPLETED SUCCESSFULLY")

    except Exception as error:

        print("\nPROGRAM ERROR:")
        print(error)