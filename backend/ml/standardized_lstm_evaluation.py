import warnings
import numpy as np
import pandas as pd
import tensorflow as tf

from pathlib import Path
from sklearn.preprocessing import MinMaxScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense, Dropout
from tensorflow.keras.callbacks import EarlyStopping

warnings.filterwarnings("ignore")

# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "datasets"
EVALUATION_DIR = BASE_DIR / "evaluation"

EVALUATION_DIR.mkdir(parents=True, exist_ok=True)

LOOKBACK = 60
EPOCHS = 50
BATCH_SIZE = 32
TEST_SIZE = 0.20

tf.random.set_seed(42)
np.random.seed(42)


# --------------------------------------------------
# LOAD DATA
# --------------------------------------------------

def load_data(symbol):

    safe_symbol = symbol.replace(".", "_")

    raw_path = DATA_DIR / f"{safe_symbol}.csv"
    processed_path = DATA_DIR / f"{safe_symbol}_processed.csv"

    raw = pd.read_csv(raw_path, index_col=0)
    processed = pd.read_csv(processed_path, index_col=0)

    raw.index = pd.to_datetime(
        raw.index, utc=True, errors="coerce"
    ).tz_convert(None)

    processed.index = pd.to_datetime(
        processed.index, utc=True, errors="coerce"
    ).tz_convert(None)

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
# CREATE LSTM SEQUENCES
# --------------------------------------------------

def create_sequences(raw_prices, processed_data, scaler):

    X = []
    y = []
    dates = []
    current_prices = []

    for date, row in processed_data.iterrows():

        # Historical prices available up to this date
        history = raw_prices.loc[:date]

        if len(history) < LOOKBACK:
            continue

        sequence = history.iloc[-LOOKBACK:].to_numpy()

        sequence_scaled = scaler.transform(
            sequence.reshape(-1, 1)
        )

        X.append(sequence_scaled)
        y.append(float(row["next_close"]))
        dates.append(date)
        current_prices.append(float(row["close"]))

    X = np.array(X)
    y = scaler.transform(
        np.array(y).reshape(-1, 1)
    )

    return (
        X,
        y,
        np.array(dates),
        np.array(current_prices)
    )


# --------------------------------------------------
# BUILD LSTM MODEL
# --------------------------------------------------

def build_model():

    model = Sequential([

        LSTM(
            50,
            return_sequences=True,
            input_shape=(LOOKBACK, 1)
        ),

        Dropout(0.2),

        LSTM(50),

        Dropout(0.2),

        Dense(25),

        Dense(1)
    ])

    model.compile(
        optimizer="adam",
        loss="mean_squared_error"
    )

    return model


# --------------------------------------------------
# CALCULATE METRICS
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
# STANDARDIZED LSTM EVALUATION
# --------------------------------------------------

def evaluate_lstm(symbol):

    print("\n" + "=" * 60)
    print("STANDARDIZED LSTM EVALUATION")
    print("=" * 60)

    raw_prices, processed = load_data(symbol)

    # Same chronological split as other models
    split_index = int(len(processed) * 0.80)

    train_data = processed.iloc[:split_index - 1]
    test_data = processed.iloc[split_index:]

    print(f"\nTraining observations: {len(train_data)}")
    print(f"Testing observations: {len(test_data)}")

    print(
        f"Testing period: {test_data.index[0]} "
        f"to {test_data.index[-1]}"
    )

    # --------------------------------------------------
    # FIT SCALER ON TRAINING DATA ONLY
    # --------------------------------------------------

    training_end_date = train_data.index[-1]

    training_prices = raw_prices.loc[:training_end_date]

    scaler = MinMaxScaler(feature_range=(0, 1))

    scaler.fit(
        training_prices.to_numpy().reshape(-1, 1)
    )

    # --------------------------------------------------
    # CREATE TRAINING AND TEST SEQUENCES
    # --------------------------------------------------

    X_train, y_train, train_dates, _ = create_sequences(
        raw_prices,
        train_data,
        scaler
    )

    X_test, y_test, test_dates, current_prices = create_sequences(
        raw_prices,
        test_data,
        scaler
    )

    y_test_actual = scaler.inverse_transform(y_test).flatten()

    print(f"\nTraining sequences: {len(X_train)}")
    print(f"Testing sequences: {len(X_test)}")

    # --------------------------------------------------
    # BUILD AND TRAIN MODEL
    # --------------------------------------------------

    print("\nBuilding LSTM model...")

    model = build_model()

    early_stopping = EarlyStopping(
        monitor="val_loss",
        patience=8,
        restore_best_weights=True
    )

    print("\nTraining LSTM...")

    model.fit(
        X_train,
        y_train,
        epochs=EPOCHS,
        batch_size=BATCH_SIZE,
        validation_split=0.1,
        callbacks=[early_stopping],
        shuffle=False,
        verbose=1
    )

    # --------------------------------------------------
    # PREDICT TEST DATA
    # --------------------------------------------------

    print("\nGenerating test predictions...")

    predictions_scaled = model.predict(
        X_test,
        verbose=0
    )

    predictions = scaler.inverse_transform(
        predictions_scaled
    ).flatten()

    # --------------------------------------------------
    # EVALUATION
    # --------------------------------------------------

    actual = y_test_actual
    current = current_prices

    metrics = calculate_metrics(
        actual,
        predictions,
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

    # --------------------------------------------------
    # DISPLAY RESULTS
    # --------------------------------------------------

    print("\nLSTM RESULTS")
    print("-" * 45)

    for metric, value in metrics.items():
        print(f"{metric}: {value:.4f}")

    print("\nPREVIOUS-CLOSE BASELINE")
    print("-" * 45)

    for metric, value in baseline_metrics.items():
        print(f"{metric}: {value:.4f}")

    # --------------------------------------------------
    # SAVE PREDICTIONS
    # --------------------------------------------------

    predictions_df = pd.DataFrame({

        "Date": test_dates,

        "Current Price": current,

        "Actual": actual,

        "LSTM Prediction": predictions,

        "Previous Close Prediction": baseline_predictions
    })

    safe_symbol = symbol.replace(".", "_")

    predictions_path = (
        EVALUATION_DIR /
        f"{safe_symbol}_lstm_predictions.csv"
    )

    predictions_df.to_csv(
        predictions_path,
        index=False
    )

    # --------------------------------------------------
    # SAVE METRICS
    # --------------------------------------------------

    results_df = pd.DataFrame([

        {
            "Model": "LSTM",
            "Category": "Deep Learning",
            **metrics
        },

        {
            "Model": "Previous Close Baseline",
            "Category": "Baseline",
            **baseline_metrics
        }

    ])

    results_path = (
        EVALUATION_DIR /
        f"{safe_symbol}_lstm_evaluation.csv"
    )

    results_df.to_csv(
        results_path,
        index=False
    )

    # Save trained model and scaler separately
    model.save(
        EVALUATION_DIR / f"{safe_symbol}_standardized_lstm.keras"
    )

    import joblib

    joblib.dump(
        scaler,
        EVALUATION_DIR / f"{safe_symbol}_standardized_lstm_scaler.joblib"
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
            evaluate_lstm(symbol)
        except Exception as error:
            print(f"\nLSTM evaluation failed for {symbol}: {error}")