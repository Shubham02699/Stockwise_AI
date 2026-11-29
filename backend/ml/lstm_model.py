import warnings
import joblib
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

# ============================================================
# CONFIGURATION
# ============================================================

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "datasets"
MODEL_DIR = BASE_DIR / "models"

MODEL_DIR.mkdir(parents=True, exist_ok=True)

LOOKBACK = 60
EPOCHS = 50
BATCH_SIZE = 32
TEST_SIZE = 0.20

np.random.seed(42)
tf.random.set_seed(42)


# ============================================================
# 1. LOAD STOCK DATA
# ============================================================

def load_stock_data(symbol):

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

    if len(prices) < 200:
        raise ValueError(
            "At least 200 valid observations are required."
        )

    print(f"Loaded {len(prices)} observations.")

    return prices


# ============================================================
# 2. CREATE TIME SERIES SEQUENCES
# ============================================================

def create_sequences(data, lookback):

    X = []
    y = []

    for i in range(lookback, len(data)):

        X.append(data[i - lookback:i])
        y.append(data[i])

    return np.array(X), np.array(y)


# ============================================================
# 3. BUILD LSTM MODEL
# ============================================================

def build_lstm_model(input_shape):

    model = Sequential([

        LSTM(
            50,
            return_sequences=True,
            input_shape=input_shape
        ),

        Dropout(0.2),

        LSTM(
            50,
            return_sequences=False
        ),

        Dropout(0.2),

        Dense(25),

        Dense(1)

    ])

    model.compile(
        optimizer="adam",
        loss="mean_squared_error"
    )

    return model


# ============================================================
# 4. CALCULATE EVALUATION METRICS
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
# 5. TRAIN AND EVALUATE LSTM
# ============================================================

def train_lstm(symbol):

    print("\n" + "=" * 60)
    print(f"LSTM STOCK PREDICTION: {symbol}")
    print("=" * 60)

    # Load prices
    prices = load_stock_data(symbol)

    values = prices.values.reshape(-1, 1)

    # Chronological train/test split
    split_index = int(len(values) * (1 - TEST_SIZE))

    train_values = values[:split_index]

    test_values = values[split_index:]

    print(f"\nTraining observations: {len(train_values)}")
    print(f"Testing observations: {len(test_values)}")

    # --------------------------------------------------------
    # NORMALIZATION
    # --------------------------------------------------------

    scaler = MinMaxScaler(feature_range=(0, 1))

    scaler.fit(train_values)

    scaled_values = scaler.transform(values)

    # --------------------------------------------------------
    # CREATE TRAINING SEQUENCES
    # --------------------------------------------------------

    train_scaled = scaled_values[:split_index]

    X_train, y_train = create_sequences(
        train_scaled,
        LOOKBACK
    )

    print("\nTraining sequence shape:", X_train.shape)

    # --------------------------------------------------------
    # BUILD MODEL
    # --------------------------------------------------------

    model = build_lstm_model(
        (LOOKBACK, 1)
    )

    model.summary()

    # --------------------------------------------------------
    # TRAIN MODEL
    # --------------------------------------------------------

    early_stopping = EarlyStopping(
        monitor="val_loss",
        patience=8,
        restore_best_weights=True
    )

    print("\nTraining LSTM model...")

    history = model.fit(
        X_train,
        y_train,
        epochs=EPOCHS,
        batch_size=BATCH_SIZE,
        validation_split=0.1,
        shuffle=False,
        callbacks=[early_stopping],
        verbose=1
    )

    print("\nTraining completed.")

    # --------------------------------------------------------
    # WALK-FORWARD TESTING
    # --------------------------------------------------------

    predictions = []
    actual_values = []
    baseline_predictions = []

    # Start with the historical observations before test
    history_values = list(
        scaled_values[:split_index].flatten()
    )

    print("\nStarting walk-forward evaluation...")

    for i, actual in enumerate(test_values):

        # Last 60 observations
        sequence = np.array(
            history_values[-LOOKBACK:]
        ).reshape(1, LOOKBACK, 1)

        # Predict next closing price
        predicted_scaled = model.predict(
            sequence,
            verbose=0
        )

        predicted_price = scaler.inverse_transform(
            predicted_scaled
        )[0][0]

        # Actual closing price
        actual_price = float(actual[0])

        # Previous closing price baseline
        previous_price = float(
            scaler.inverse_transform(
                np.array(
                    history_values[-1]
                ).reshape(1, 1)
            )[0][0]
        )

        predictions.append(predicted_price)

        actual_values.append(actual_price)

        baseline_predictions.append(previous_price)

        # Append actual observation for next prediction
        actual_scaled = scaled_values[
            split_index + i
        ][0]

        history_values.append(actual_scaled)

        if (i + 1) % 50 == 0:

            print(
                f"Processed {i + 1}/{len(test_values)} observations"
            )

    # --------------------------------------------------------
    # EVALUATION
    # --------------------------------------------------------

    metrics = calculate_metrics(
        actual_values,
        predictions,
        baseline_predictions
    )

    print("\n" + "=" * 60)
    print("LSTM EVALUATION RESULTS")
    print("=" * 60)

    for key, value in metrics.items():

        print(f"{key}: {value}")

    # --------------------------------------------------------
    # SAVE PREDICTIONS
    # --------------------------------------------------------

    prediction_df = pd.DataFrame({

        "Actual": actual_values,

        "LSTM Prediction": predictions,

        "Baseline Prediction": baseline_predictions

    })

    prediction_path = (
        MODEL_DIR /
        f"{symbol.replace('.', '_')}_lstm_predictions.csv"
    )

    prediction_df.to_csv(
        prediction_path,
        index=False
    )

    # --------------------------------------------------------
    # SAVE MODEL AND SCALER
    # --------------------------------------------------------

    model_path = (
        MODEL_DIR /
        f"{symbol.replace('.', '_')}_lstm.keras"
    )

    scaler_path = (
        MODEL_DIR /
        f"{symbol.replace('.', '_')}_lstm_scaler.joblib"
    )

    model.save(model_path)

    joblib.dump(
        scaler,
        scaler_path
    )

    # --------------------------------------------------------
    # NEXT TRADING DAY PREDICTION
    # --------------------------------------------------------

    latest_sequence = scaled_values[-LOOKBACK:]

    latest_sequence = latest_sequence.reshape(
        1,
        LOOKBACK,
        1
    )

    next_scaled_prediction = model.predict(
        latest_sequence,
        verbose=0
    )

    next_prediction = scaler.inverse_transform(
        next_scaled_prediction
    )[0][0]

    current_price = float(values[-1][0])

    change_percentage = (
        (next_prediction - current_price)
        / current_price
    ) * 100

    print("\n" + "=" * 60)
    print("NEXT TRADING DAY PREDICTION")
    print("=" * 60)

    print(f"Current Price: {current_price:.2f}")

    print(f"Predicted Price: {next_prediction:.2f}")

    print(f"Expected Change: {change_percentage:.2f}%")

    print("\nFiles saved successfully.")

    print(f"Model: {model_path}")

    print(f"Scaler: {scaler_path}")

    print(f"Predictions: {prediction_path}")

    return {
        "symbol": symbol,
        "current_price": current_price,
        "predicted_price": float(next_prediction),
        "change_percentage": float(change_percentage),
        "metrics": metrics,
        "model_path": str(model_path)
    }


# ============================================================
# 6. RUN PROGRAM
# ============================================================

if __name__ == "__main__":

    symbol = "RELIANCE.NS"

    try:

        results = train_lstm(symbol)

        print("\nPROGRAM COMPLETED SUCCESSFULLY")

    except Exception as error:

        print("\nPROGRAM ERROR:")
        print(error)