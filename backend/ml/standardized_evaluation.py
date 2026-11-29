
import numpy as np
import pandas as pd
from pathlib import Path

from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression, Ridge, Lasso
from sklearn.ensemble import RandomForestRegressor
from sklearn.svm import SVR
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from xgboost import XGBRegressor
from lightgbm import LGBMRegressor


# --------------------------------------------------
# PATHS AND CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "datasets"
EVALUATION_DIR = BASE_DIR / "evaluation"

EVALUATION_DIR.mkdir(parents=True, exist_ok=True)

TEST_SIZE = 0.20
RANDOM_STATE = 42

FEATURES = [
    "open",
    "high",
    "low",
    "close",
    "volume",
    "return",
    "SMA_5",
    "SMA_10",
    "SMA_20",
    "SMA_50",
    "volatility",
    "volume_change",
    "RSI"
]


# --------------------------------------------------
# LOAD AND PREPARE DATA
# --------------------------------------------------

def load_data(symbol):

    safe_symbol = symbol.replace(".", "_")

    file_path = DATA_DIR / f"{safe_symbol}_processed.csv"

    if not file_path.exists():
        raise FileNotFoundError(
            f"Processed dataset not found: {file_path}"
        )

    data = pd.read_csv(
        file_path,
        index_col=0,
        parse_dates=True
    )

    data.sort_index(inplace=True)

    required_columns = FEATURES + ["next_close"]

    missing = [
        column for column in required_columns
        if column not in data.columns
    ]

    if missing:
        raise ValueError(f"Missing columns: {missing}")

    data.dropna(subset=required_columns, inplace=True)

    return data


# --------------------------------------------------
# DEFINE MODELS
# --------------------------------------------------

def get_models():

    return {

        "Linear Regression": LinearRegression(),

        "Ridge": Pipeline([
            ("scaler", StandardScaler()),
            ("model", Ridge(alpha=1.0))
        ]),

        "Lasso": Pipeline([
            ("scaler", StandardScaler()),
            ("model", Lasso(
                alpha=0.001,
                max_iter=10000
            ))
        ]),

        "Random Forest": RandomForestRegressor(
            n_estimators=200,
            max_depth=12,
            min_samples_split=5,
            random_state=RANDOM_STATE,
            n_jobs=-1
        ),

        "XGBoost": XGBRegressor(
            n_estimators=300,
            learning_rate=0.03,
            max_depth=5,
            subsample=0.8,
            colsample_bytree=0.8,
            objective="reg:squarederror",
            random_state=RANDOM_STATE,
            n_jobs=-1
        ),

        "LightGBM": LGBMRegressor(
            n_estimators=300,
            learning_rate=0.03,
            max_depth=7,
            num_leaves=31,
            random_state=RANDOM_STATE,
            verbosity=-1,
            n_jobs=-1
        ),

        "SVR": Pipeline([
            ("scaler", StandardScaler()),
            ("model", SVR(
                kernel="rbf",
                C=10,
                epsilon=0.1,
                gamma="scale"
            ))
        ])
    }


# --------------------------------------------------
# CALCULATE METRICS
# --------------------------------------------------

def calculate_metrics(actual, predicted, previous_close):

    mae = mean_absolute_error(actual, predicted)

    rmse = np.sqrt(
        mean_squared_error(actual, predicted)
    )

    r2 = r2_score(actual, predicted)

    actual_direction = np.sign(
        actual - previous_close
    )

    predicted_direction = np.sign(
        predicted - previous_close
    )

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
# MAIN EVALUATION
# --------------------------------------------------

def evaluate_models(symbol):

    print("\n" + "=" * 60)
    print(f"STANDARDIZED MODEL EVALUATION: {symbol}")
    print("=" * 60)

    data = load_data(symbol)

    X = data[FEATURES]
    y = data["next_close"]

    # Previous day's closing price
    previous_close = data["close"]

    # Chronological split - prevent training target overlap
    split_index = int(len(data) * (1 - TEST_SIZE))

    # Exclude the final training row because its next_close
    # overlaps with the first test-period date.
    X_train = X.iloc[:split_index - 1]
    X_test = X.iloc[split_index:]

    y_train = y.iloc[:split_index - 1]
    y_test = y.iloc[split_index:]

    test_previous_close = previous_close.iloc[split_index:]
    
    print(f"\nTotal records: {len(data)}")
    print(f"Training records: {len(X_train)}")
    print(f"Testing records: {len(X_test)}")

    print(f"\nTraining period:")
    print(f"{X_train.index[0]} to {X_train.index[-1]}")

    print(f"\nTesting period:")
    print(f"{X_test.index[0]} to {X_test.index[-1]}")

    results = []
    prediction_data = pd.DataFrame(index=X_test.index)

    prediction_data["Actual"] = y_test
    prediction_data["Previous Close"] = test_previous_close

    # --------------------------------------------------
    # BASELINE
    # --------------------------------------------------

    baseline_predictions = test_previous_close.to_numpy()

    baseline_metrics = calculate_metrics(
    y_test.to_numpy(),
    baseline_predictions,
    test_previous_close.to_numpy()
)

    baseline_metrics["Directional Accuracy (%)"] = np.nan

    results.append({
        "Model": "Previous Close Baseline",
        "Category": "Baseline",
        **baseline_metrics
    })

    prediction_data["Previous Close Baseline"] = baseline_predictions

    # --------------------------------------------------
    # TRAIN AND EVALUATE ML MODELS
    # --------------------------------------------------

    models = get_models()

    for name, model in models.items():

        print(f"\nTraining {name}...")

        model.fit(X_train, y_train)

        predictions = model.predict(X_test)

        metrics = calculate_metrics(
            y_test.to_numpy(),
            predictions,
            test_previous_close.to_numpy()
        )

        results.append({
            "Model": name,
            "Category": "Traditional ML",
            **metrics
        })

        prediction_data[name] = predictions

        print(f"MAE: {metrics['MAE']:.4f}")
        print(f"RMSE: {metrics['RMSE']:.4f}")
        print(f"R2: {metrics['R2']:.4f}")
        print(
            "Directional Accuracy: "
            f"{metrics['Directional Accuracy (%)']:.2f}%"
        )

    # --------------------------------------------------
    # SAVE RESULTS
    # --------------------------------------------------

    results_df = pd.DataFrame(results)

    results_df.sort_values(
        by="RMSE",
        ascending=True,
        inplace=True
    )

    safe_symbol = symbol.replace(".", "_")

    results_path = (
        EVALUATION_DIR /
        f"{safe_symbol}_traditional_evaluation.csv"
    )

    predictions_path = (
        EVALUATION_DIR /
        f"{safe_symbol}_traditional_predictions.csv"
    )

    results_df.to_csv(results_path, index=False)

    prediction_data.to_csv(predictions_path)

    # --------------------------------------------------
    # DISPLAY LEADERBOARD
    # --------------------------------------------------

    print("\n" + "=" * 75)
    print("STANDARDIZED MODEL LEADERBOARD")
    print("=" * 75)

    print(
        results_df.to_string(
            index=False,
            float_format=lambda value: f"{value:.4f}"
        )
    )

    print("\nBest model by RMSE:")

    best_model = results_df.iloc[0]

    if best_model["Category"] == "Baseline":
        print("No ML model beat the previous-close baseline.")
    else:
        print(
            f"{best_model['Model']} "
            f"(RMSE: {best_model['RMSE']:.4f})"
        )

    print("\nEvaluation completed!")
    print(f"Metrics saved: {results_path}")
    print(f"Predictions saved: {predictions_path}")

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
            evaluate_models(symbol)

        except Exception as error:
            print(f"\nEvaluation failed for {symbol}: {error}")