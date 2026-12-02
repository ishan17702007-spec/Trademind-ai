export interface Trade {
  id: string
  user_id: string
  account_id: string
  symbol: string
  direction: 'BUY' | 'SELL'
  entry_price: number
  exit_price: number | null
  profit: number
  lot_size: number
  open_time: string
  close_time: string | null
  duration_minutes: number
  commission: number
  created_at: string
  account?: Account
  notes?: TradeNote
  tags?: string[]
}

export interface Account {
  id: string
  user_id: string
  name: string
  broker: string
  created_at: string
}

export interface TradeNote {
  id: string
  trade_id: string
  user_id: string
  setup: string
  notes: string
  mistakes: string
  lessons: string
  created_at: string
  updated_at: string
}

export interface Insight {
  id: string
  user_id: string
  insight_type: string
  insight_text: string
  confidence: number
  metadata: Record<string, unknown>
  created_at: string
}

export interface CoachingReport {
  id: string
  user_id: string
  report_type: 'daily' | 'weekly' | 'monthly'
  report_date: string
  content: Record<string, unknown>
  created_at: string
}

export interface AIMemory {
  id: string
  user_id: string
  memory_type: string
  memory_key: string
  memory_value: string
  importance: number
  created_at: string
  updated_at: string
}

export interface UserBadge {
  id: string
  user_id: string
  badge_type: string
  earned_at: string
  metadata: Record<string, unknown>
}

export interface UserScore {
  id: string
  user_id: string
  score_date: string
  discipline_score: number
  risk_score: number
  consistency_score: number
  created_at: string
}

export interface DashboardStats {
  totalTrades: number
  netProfit: number
  grossProfit: number
  grossLoss: number
  winRate: number
  lossRate: number
  profitFactor: number
  averageWinner: number
  averageLoser: number
  largestWinner: number
  largestLoser: number
  averageRR: number
  averageDuration: number
  consecutiveWins: number
  consecutiveLosses: number
  totalCommissions: number
}

export interface SessionPerformance {
  session: 'London' | 'New York' | 'Asian' | 'Overlap'
  winRate: number
  profitFactor: number
  netPnL: number
  tradeCount: number
}

export interface TimeAnalysis {
  dayOfWeek: string
  hour: number
  month: string
  winRate: number
  netPnL: number
  tradeCount: number
}

export interface BehaviorAnalysis {
  category: string
  score: number
  description: string
  recommendation: string
}

export interface CSVImportResult {
  success: boolean
  tradesImported: number
  errors: string[]
  account: Account
}

export interface ChartDataPoint {
  date: string
  value: number
}

export interface EquityCurveData {
  date: string
  equity: number
  drawdown: number
}

export interface ImportHistory {
  id: string
  user_id: string
  account_id: string
  file_name: string
  trades_uploaded: number
  trades_added: number
  duplicates_skipped: number
  status: 'pending' | 'success' | 'failed' | 'partial'
  error_message: string | null
  created_at: string
  account?: Account
}

export interface DailyReport {
  id: string
  user_id: string
  account_id: string | null
  report_date: string
  total_trades: number
  net_pnl: number
  win_rate: number
  profit_factor: number
  winners: number
  losers: number
  gross_profit: number
  gross_loss: number
  avg_winner: number
  avg_loser: number
  largest_winner: number
  largest_loser: number
  strengths: string[]
  mistakes: string[]
  tomorrow_focus: string[]
  overall_grade: string
  created_at: string
  updated_at: string
}
