'use client'

import { useState } from 'react'
import { Trade } from '@/lib/types/trading'
import { supabase } from '@/lib/supabase/client'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { format } from 'date-fns'
import { X, Plus, TrendingUp, TrendingDown, Calendar, Clock, Hash } from 'lucide-react'
import { toast } from 'sonner'

interface TradeDetailsModalProps {
  trade: Trade | null
  onClose: () => void
  onUpdate: () => void
}

export function TradeDetailsModal({ trade, onClose, onUpdate }: TradeDetailsModalProps) {
  const [setup, setSetup] = useState(trade?.notes?.setup || '')
  const [notes, setNotes] = useState(trade?.notes?.notes || '')
  const [mistakes, setMistakes] = useState(trade?.notes?.mistakes || '')
  const [lessons, setLessons] = useState(trade?.notes?.lessons || '')
  const [newTag, setNewTag] = useState('')
  const [tags, setTags] = useState<string[]>(trade?.tags || [])
  const [saving, setSaving] = useState(false)

  if (!trade) return null

  const handleAddTag = () => {
    if (newTag && !tags.includes(newTag)) {
      setTags([...tags, newTag])
      setNewTag('')
    }
  }

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter(tag => tag !== tagToRemove))
  }

  const handleSave = async () => {
    setSaving(true)

    try {
      if (trade.notes) {
        await supabase
          .from('trade_notes')
          .update({
            setup,
            notes,
            mistakes,
            lessons,
            updated_at: new Date().toISOString()
          })
          .eq('id', trade.notes.id)
      } else {
        await supabase
          .from('trade_notes')
          .insert({
            trade_id: trade.id,
            user_id: trade.user_id,
            setup,
            notes,
            mistakes,
            lessons
          })
      }

      await supabase
        .from('trade_tags')
        .delete()
        .eq('trade_id', trade.id)

      for (const tag of tags) {
        await supabase
          .from('trade_tags')
          .insert({
            trade_id: trade.id,
            tag
          })
      }

      toast.success('Trade updated successfully')
      onUpdate()
      onClose()
    } catch (error) {
      toast.error('Failed to save changes')
    } finally {
      setSaving(false)
    }
  }

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), 'MMM dd, yyyy HH:mm:ss')
  }

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    if (hours > 0) {
      return `${hours}h ${mins}m`
    }
    return `${mins}m`
  }

  return (
    <Dialog open={!!trade} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto bg-slate-800 border-slate-700">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-white flex items-center gap-2">
            Trade Details - {trade.symbol}
            <Badge variant={trade.direction === 'BUY' ? 'default' : 'secondary'}>
              {trade.direction}
            </Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
          <div className="space-y-4">
            <Card className="bg-slate-700/50 border-slate-600">
              <CardContent className="p-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-slate-400 mb-1">Profit</p>
                    <p className={`text-xl font-bold ${
                      trade.profit >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}>
                      {trade.profit >= 0 ? '+' : ''}${trade.profit.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400 mb-1">Lot Size</p>
                    <p className="text-xl font-bold text-white">{trade.lot_size}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400 mb-1">Entry Price</p>
                    <p className="text-lg font-semibold text-white">{trade.entry_price}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400 mb-1">Exit Price</p>
                    <p className="text-lg font-semibold text-white">{trade.exit_price || 'Open'}</p>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-600 space-y-2">
                  <div className="flex items-center gap-2 text-sm text-slate-300">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    <span>Opened: {formatDate(trade.open_time)}</span>
                  </div>
                  {trade.close_time && (
                    <div className="flex items-center gap-2 text-sm text-slate-300">
                      <Calendar className="h-4 w-4 text-slate-400" />
                      <span>Closed: {formatDate(trade.close_time)}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-sm text-slate-300">
                    <Clock className="h-4 w-4 text-slate-400" />
                    <span>Duration: {formatDuration(trade.duration_minutes)}</span>
                  </div>
                  {trade.commission > 0 && (
                    <div className="flex items-center gap-2 text-sm text-slate-300">
                      <Hash className="h-4 w-4 text-slate-400" />
                      <span>Commission: ${trade.commission.toFixed(2)}</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-200">Tags</Label>
              <div className="flex flex-wrap gap-2 mb-2">
                {tags.map((tag, index) => (
                  <Badge
                    key={index}
                    variant="secondary"
                    className="bg-slate-700 text-white gap-1 pr-1"
                  >
                    {tag}
                    <button
                      onClick={() => handleRemoveTag(tag)}
                      className="ml-1 hover:text-red-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="Add tag..."
                  className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400"
                  onKeyPress={(e) => e.key === 'Enter' && handleAddTag()}
                />
                <Button
                  variant="outline"
                  onClick={handleAddTag}
                  className="border-slate-600 text-white hover:bg-slate-700"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="setup" className="text-slate-200">Setup</Label>
              <Textarea
                id="setup"
                value={setup}
                onChange={(e) => setSetup(e.target.value)}
                placeholder="Describe your trade setup..."
                className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 resize-none"
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes" className="text-slate-200">Notes</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="General notes about this trade..."
                className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 resize-none"
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="mistakes" className="text-slate-200">Mistakes</Label>
              <Textarea
                id="mistakes"
                value={mistakes}
                onChange={(e) => setMistakes(e.target.value)}
                placeholder="What went wrong..."
                className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 resize-none"
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="lessons" className="text-slate-200">Lessons Learned</Label>
              <Textarea
                id="lessons"
                value={lessons}
                onChange={(e) => setLessons(e.target.value)}
                placeholder="What did you learn..."
                className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 resize-none"
                rows={2}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-700">
          <Button
            variant="outline"
            onClick={onClose}
            className="border-slate-600 text-white hover:bg-slate-700"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
