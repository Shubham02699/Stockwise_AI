from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

MODEL_DIR = BASE_DIR / "models"

MAX_CACHED_STOCKS = 5


def get_cached_stocks():
    """Find stocks that have saved model results."""

    symbols = set()

    for file in MODEL_DIR.glob("*_results.csv"):
        symbols.add(file.name.replace("_results.csv", ""))

    for file in MODEL_DIR.glob("*_arima.joblib"):
        symbols.add(file.name.replace("_arima.joblib", ""))

    return symbols


def cleanup_old_models(protected_symbols=None):

    protected_symbols = {
        symbol.upper().replace(".", "_")
        for symbol in (protected_symbols or [])
    }

    if not MODEL_DIR.exists():
        return

    symbols = get_cached_stocks()

    if len(symbols) <= MAX_CACHED_STOCKS:
        print("Storage cleanup: within cache limit.")
        return

    stock_activity = []

    for symbol in symbols:

        files = list(MODEL_DIR.glob(f"{symbol}_*"))

        if not files:
            continue

        latest_activity = max(
            file.stat().st_mtime for file in files
        )

        stock_activity.append((symbol, latest_activity))

    stock_activity.sort(
        key=lambda item: item[1],
        reverse=True
    )

    # Always protect the stock currently being predicted.
    protected = [
        item for item in stock_activity
        if item[0] in protected_symbols
    ]

    unprotected = [
        item for item in stock_activity
        if item[0] not in protected_symbols
    ]

    remaining_slots = max(
        0, MAX_CACHED_STOCKS - len(protected)
    )

    keep = protected + unprotected[:remaining_slots]

    keep_symbols = {item[0] for item in keep}

    delete_symbols = symbols - keep_symbols

    for symbol in delete_symbols:

        print(f"Removing cached files: {symbol}")

        for file in MODEL_DIR.glob(f"{symbol}_*"):

            if file.is_file():
                file.unlink()

    print("Storage cleanup completed.")


if __name__ == "__main__":
    cleanup_old_models()