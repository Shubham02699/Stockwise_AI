from fastapi import APIRouter, HTTPException
from ml.predict import predict_stock

router = APIRouter(
    prefix="/api/predictions",
    tags=["Predictions"]
)


@router.get("/{symbol}")
def get_stock_prediction(symbol: str):
    result = predict_stock(symbol)

    if "error" in result:
        raise HTTPException(
            status_code=400,
            detail=result["error"]
        )

    return result