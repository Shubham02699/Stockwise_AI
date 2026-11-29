const API_BASE_URL =
  import.meta.env["VITE_API_BASE_URL"] || "http://127.0.0.1:8000";

// Generic API request handler
async function apiRequest<T>(endpoint: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`);

  if (!response.ok) {
    let message = "Something went wrong";

    try {
      const error = await response.json();
      message = error.detail || message;
    } catch {
      // Use default error message
    }

    throw new Error(message);
  }

  return response.json();
}

// ------------------------------------
// TYPES
// ------------------------------------

export interface StockSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

export interface StockHistoryItem {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockHistory {
  symbol: string;
  period: string;
  total_records: number;
  history: StockHistoryItem[];
}

export interface StockPerformance {
  symbol: string;
  period: string;

  performance: {
    first_price: number;
    current_price: number;
    growth_percentage: number;
  };

  selected_period: {
    highest_price: number;
    lowest_price: number;
    average_price: number;
  };

  "52_week": {
    high: number | null;
    low: number | null;
  };

  all_time: {
    high: number | null;
    low: number | null;
  };

  risk: {
    maximum_drawdown: number;
  };
}

export interface StockIndicators {
  symbol: string;
  period: string;
  current_price: number;

  moving_averages: {
    sma_20: number | null;
    sma_50: number | null;
    sma_200: number | null;
  };

  rsi: {
    value: number | null;
    interpretation: string;
  };

  macd: {
    macd_line: number | null;
    signal_line: number | null;
    histogram: number | null;
  };

  bollinger_bands: {
    upper_band: number | null;
    middle_band: number | null;
    lower_band: number | null;
  };

  atr: {
    value: number | null;
    interpretation: string;
  };
}

export interface StockFundamentals {
  symbol: string;

  company: {
    name: string | null;
    description: string | null;
    sector: string | null;
    industry: string | null;
    website: string | null;
    employees: number | null;
  };

  market_data: {
    market_cap: number | null;
    current_price: number | null;
    "52_week_high": number | null;
    "52_week_low": number | null;
    volume: number | null;
    average_volume: number | null;
  };

  financials: {
    revenue: number | null;
    net_income: number | null;
    earnings_per_share: number | null;
    profit_margin: number | null;
    operating_margin: number | null;
  };

  valuation: {
    pe_ratio: number | null;
    forward_pe: number | null;
    price_to_book: number | null;
    debt_to_equity: number | null;
    dividend_yield: number | null;
  };
}

// ------------------------------------
// STOCK API FUNCTIONS
// ------------------------------------

export async function searchStocks(query: string) {
  return apiRequest<{
    query: string;
    results: StockSearchResult[];
  }>(`/api/stocks/search?query=${encodeURIComponent(query)}`);
}

export async function getStockHistory(
  symbol: string,
  period = "1y"
) {
  return apiRequest<StockHistory>(
    `/api/stocks/${encodeURIComponent(symbol)}/history?period=${encodeURIComponent(period)}`
  );
}

export async function getStockPerformance(
  symbol: string,
  period = "1y"
) {
  return apiRequest<StockPerformance>(
    `/api/stocks/${encodeURIComponent(symbol)}/performance?period=${encodeURIComponent(period)}`
  );
}

export async function getStockIndicators(
  symbol: string,
  period = "1y"
) {
  return apiRequest<StockIndicators>(
    `/api/stocks/${encodeURIComponent(symbol)}/indicators?period=${encodeURIComponent(period)}`
  );
}

export async function getStockFundamentals(symbol: string) {
  return apiRequest<StockFundamentals>(
    `/api/stocks/${encodeURIComponent(symbol)}/fundamentals`
  );
}

// ------------------------------------
// PREDICTIONS API
// ------------------------------------

export interface ModelPrediction {
  model: string;
  predicted_price: number;
  change_percentage: number;
  mae: number | null;
  rmse: number | null;
  r2: number | null;
  directional_accuracy: number | null;
  is_best_model: boolean;
}

export interface PredictionBaseline {
  model?: string;
  predicted_price?: number;
  mae?: number | null;
  rmse?: number | null;
  r2?: number | null;
}

export interface StockPrediction {
  symbol: string;
  current_price: number;
  prediction_horizon: string;

  predictions: ModelPrediction[];

  best_model: string;

  baseline?: PredictionBaseline;

  evaluation_metrics_available?: boolean;

  model_selection_note?: string;

  missing_models?: string[];

  disclaimer?: string;
}

// Fetch predictions for a selected stock
export async function getStockPredictions(
  symbol: string
): Promise<StockPrediction> {
  return apiRequest<StockPrediction>(
    `/api/predictions/${encodeURIComponent(symbol)}`
  );
}
