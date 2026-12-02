import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export type Database = {
  public: {
    Tables: {
      accounts: {
        Row: {
          id: string
          user_id: string
          name: string
          broker: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          broker?: string
          created_at?: string
        }
      }
      trades: {
        Row: {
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
        }
        Insert: {
          id?: string
          user_id: string
          account_id: string
          symbol: string
          direction: 'BUY' | 'SELL'
          entry_price: number
          exit_price?: number
          profit?: number
          lot_size: number
          open_time: string
          close_time?: string
          duration_minutes?: number
          commission?: number
          created_at?: string
        }
      }
      trade_notes: {
        Row: {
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
        Insert: {
          id?: string
          trade_id: string
          user_id: string
          setup?: string
          notes?: string
          mistakes?: string
          lessons?: string
          created_at?: string
          updated_at?: string
        }
      }
      trade_tags: {
        Row: {
          id: string
          trade_id: string
          tag: string
        }
        Insert: {
          id?: string
          trade_id: string
          tag: string
        }
      }
      insights: {
        Row: {
          id: string
          user_id: string
          insight_type: string
          insight_text: string
          confidence: number
          metadata: Record<string, unknown>
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          insight_type: string
          insight_text: string
          confidence?: number
          metadata?: Record<string, unknown>
          created_at?: string
        }
      }
      coaching_reports: {
        Row: {
          id: string
          user_id: string
          report_type: 'daily' | 'weekly' | 'monthly'
          report_date: string
          content: Record<string, unknown>
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          report_type: 'daily' | 'weekly' | 'monthly'
          report_date: string
          content: Record<string, unknown>
          created_at?: string
        }
      }
      ai_memory: {
        Row: {
          id: string
          user_id: string
          memory_type: string
          memory_key: string
          memory_value: string
          importance: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          memory_type: string
          memory_key: string
          memory_value: string
          importance?: number
          created_at?: string
          updated_at?: string
        }
      }
      user_badges: {
        Row: {
          id: string
          user_id: string
          badge_type: string
          earned_at: string
          metadata: Record<string, unknown>
        }
        Insert: {
          id?: string
          user_id: string
          badge_type: string
          earned_at?: string
          metadata?: Record<string, unknown>
        }
      }
      user_scores: {
        Row: {
          id: string
          user_id: string
          score_date: string
          discipline_score: number
          risk_score: number
          consistency_score: number
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          score_date: string
          discipline_score?: number
          risk_score?: number
          consistency_score?: number
          created_at?: string
        }
      }
    }
  }
}
