'use client'

import { useState, useEffect, useMemo } from 'react'
import { AppShell } from '@/components/app-shell'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Calculator,
  TrendingUp,
  Trash2,
  History,
  Percent,
  Divide,
  Plus,
  Minus,
  X,
  ArrowRight,
  Sparkles,
  Save,
} from 'lucide-react'

interface SavedCalculation {
  id: string
  calculatorType: string
  calculatorLabel: string
  inputValue: number
  multiplier: number
  operation: string
  result: number
  note?: string
  createdAt: string
}

const STORAGE_KEY = 'trademind_calculations'

const DEFAULT_MULTIPLIER = 3.85

type Operation = 'multiply' | 'divide' | 'add' | 'subtract'

const operationConfig: Record<Operation, { label: string; symbol: string; icon: typeof X }> = {
  multiply: { label: 'Multiply', symbol: '×', icon: X },
  divide: { label: 'Divide', symbol: '÷', icon: Divide },
  add: { label: 'Add', symbol: '+', icon: Plus },
  subtract: { label: 'Subtract', symbol: '−', icon: Minus },
}

interface CalculatorType {
  id: string
  label: string
  description: string
  defaultMultiplier: number
  defaultOperation: Operation
  icon: typeof Percent
}

const calculatorTypes: CalculatorType[] = [
  {
    id: 'pip-value',
    label: 'Pip Value Multiplier',
    description: 'Multiply lot size or pip count by 3.85',
    defaultMultiplier: DEFAULT_MULTIPLIER,
    defaultOperation: 'multiply',
    icon: Percent,
  },
  {
    id: 'position-size',
    label: 'Position Size',
    description: 'Calculate position size from risk amount',
    defaultMultiplier: 1.0,
    defaultOperation: 'multiply',
    icon: TrendingUp,
  },
  {
    id: 'profit-target',
    label: 'Profit Target',
    description: 'Calculate take-profit from entry and ratio',
    defaultMultiplier: 2.0,
    defaultOperation: 'multiply',
    icon: TrendingUp,
  },
  {
    id: 'risk-reward',
    label: 'Risk / Reward',
    description: 'Divide target profit by risk amount',
    defaultMultiplier: 1.0,
    defaultOperation: 'divide',
    icon: Divide,
  },
  {
    id: 'percentage',
    label: 'Percentage of Value',
    description: 'Find a percentage of any number',
    defaultMultiplier: 10,
    defaultOperation: 'multiply',
    icon: Percent,
  },
  {
    id: 'custom',
    label: 'Custom Calculator',
    description: 'Set your own multiplier and operation',
    defaultMultiplier: 3.85,
    defaultOperation: 'multiply',
    icon: Calculator,
  },
]

function compute(input: number, multiplier: number, operation: Operation): number {
  switch (operation) {
    case 'multiply':
      return input * multiplier
    case 'divide':
      return multiplier !== 0 ? input / multiplier : 0
    case 'add':
      return input + multiplier
    case 'subtract':
      return input - multiplier
  }
}

export default function CalculatorsPage() {
  const [selectedCalcId, setSelectedCalcId] = useState<string>('pip-value')
  const [inputValue, setInputValue] = useState('')
  const [multiplier, setMultiplier] = useState<string>(String(DEFAULT_MULTIPLIER))
  const [operation, setOperation] = useState<Operation>('multiply')
  const [note, setNote] = useState('')
  const [calculations, setCalculations] = useState<SavedCalculation[]>([])

  const selectedCalc = useMemo(
    () => calculatorTypes.find((c) => c.id === selectedCalcId) ?? calculatorTypes[0],
    [selectedCalcId]
  )

  // Load saved calculations from local storage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        setCalculations(JSON.parse(stored))
      }
    } catch {
      // ignore parse errors
    }
  }, [])

  // When switching calculator type, apply its defaults
  const handleCalcChange = (id: string) => {
    const calc = calculatorTypes.find((c) => c.id === id)
    if (calc) {
      setSelectedCalcId(id)
      setMultiplier(String(calc.defaultMultiplier))
      setOperation(calc.defaultOperation)
    }
  }

  const parsedInput = parseFloat(inputValue)
  const parsedMultiplier = parseFloat(multiplier)
  const inputValid = !isNaN(parsedInput)
  const multiplierValid = !isNaN(parsedMultiplier)
  const liveResult = inputValid && multiplierValid
    ? compute(parsedInput, parsedMultiplier, operation)
    : null

  const persist = (items: SavedCalculation[]) => {
    setCalculations(items)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      // ignore storage errors
    }
  }

  const handleCalculate = () => {
    if (!inputValid || !multiplierValid || liveResult === null) return

    const newCalc: SavedCalculation = {
      id: crypto.randomUUID(),
      calculatorType: selectedCalc.id,
      calculatorLabel: selectedCalc.label,
      inputValue: parsedInput,
      multiplier: parsedMultiplier,
      operation,
      result: liveResult,
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    }

    persist([newCalc, ...calculations])
    setNote('')
  }

  const handleDelete = (id: string) => {
    persist(calculations.filter((c) => c.id !== id))
  }

  const handleClearAll = () => {
    persist([])
  }

  const formatNum = (n: number) => {
    if (Number.isInteger(n)) return n.toLocaleString()
    return n.toLocaleString(undefined, { maximumFractionDigits: 4 })
  }

  const formatDate = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const opSymbol = operationConfig[operation].symbol

  return (
    <AppShell>
      <div className="p-4 md:p-8">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#00E676]/20 to-[#00E676]/5 border border-[#00E676]/30">
              <Calculator className="h-6 w-6 text-[#00E676]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Trading Calculators</h1>
              <p className="text-slate-400 mt-0.5">
                Multiply any number by 3.85 and more — every calculation is saved
              </p>
            </div>
          </div>

          {/* Calculator selector */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {calculatorTypes.map((calc) => {
              const Icon = calc.icon
              const isActive = calc.id === selectedCalcId
              return (
                <button
                  key={calc.id}
                  onClick={() => handleCalcChange(calc.id)}
                  className={`flex flex-col items-center gap-2 p-4 rounded-xl border transition-all duration-200 ${
                    isActive
                      ? 'bg-[#00E676]/10 border-[#00E676]/40 text-white'
                      : 'bg-slate-800/40 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 ${isActive ? 'text-[#00E676]' : 'text-slate-500'}`}
                  />
                  <span className="text-xs font-medium text-center leading-tight">
                    {calc.label}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Main calculator card */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-lg text-white flex items-center gap-2">
                {(() => {
                  const Icon = selectedCalc.icon
                  return <Icon className="h-5 w-5 text-[#00E676]" />
                })()}
                {selectedCalc.label}
              </CardTitle>
              <p className="text-sm text-slate-400">{selectedCalc.description}</p>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Operation selector */}
              <div>
                <Label className="text-slate-300 text-sm mb-2 block">Operation</Label>
                <div className="grid grid-cols-4 gap-2">
                  {(Object.keys(operationConfig) as Operation[]).map((op) => {
                    const cfg = operationConfig[op]
                    const Icon = cfg.icon
                    const isActive = operation === op
                    return (
                      <button
                        key={op}
                        onClick={() => setOperation(op)}
                        className={`flex flex-col items-center gap-1.5 py-3 rounded-lg border transition-all duration-200 ${
                          isActive
                            ? 'bg-[#3B82F6]/15 border-[#3B82F6]/50 text-white'
                            : 'bg-slate-700/30 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span className="text-xs">{cfg.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Inputs */}
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="input-value" className="text-slate-300 text-sm mb-2 block">
                    Input Value
                  </Label>
                  <Input
                    id="input-value"
                    type="number"
                    inputMode="decimal"
                    placeholder="Enter a number..."
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCalculate()
                    }}
                    className="bg-slate-900/60 border-slate-700 text-white text-lg font-semibold h-12 focus:border-[#00E676]/50"
                  />
                </div>
                <div>
                  <Label htmlFor="multiplier" className="text-slate-300 text-sm mb-2 block">
                    Multiplier / Factor
                  </Label>
                  <Input
                    id="multiplier"
                    type="number"
                    inputMode="decimal"
                    placeholder="3.85"
                    value={multiplier}
                    onChange={(e) => setMultiplier(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCalculate()
                    }}
                    className="bg-slate-900/60 border-slate-700 text-white text-lg font-semibold h-12 focus:border-[#00E676]/50"
                  />
                </div>
              </div>

              {/* Live result preview */}
              <div className="flex items-center justify-center gap-4 py-4 bg-slate-900/40 rounded-xl border border-slate-700/50">
                <div className="text-center">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Input</p>
                  <p className="text-2xl font-bold text-white">
                    {inputValid ? formatNum(parsedInput) : '—'}
                  </p>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-3xl font-bold text-[#3B82F6]">{opSymbol}</span>
                  <span className="text-xs text-slate-500 mt-1">
                    {multiplierValid ? formatNum(parsedMultiplier) : '—'}
                  </span>
                </div>
                <ArrowRight className="h-6 w-6 text-slate-600" />
                <div className="text-center">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Result</p>
                  <p
                    className={`text-3xl font-bold ${
                      liveResult !== null && liveResult >= 0
                        ? 'text-[#00E676]'
                        : 'text-red-400'
                    }`}
                  >
                    {liveResult !== null ? formatNum(liveResult) : '—'}
                  </p>
                </div>
              </div>

              {/* Optional note */}
              <div>
                <Label htmlFor="note" className="text-slate-300 text-sm mb-2 block">
                  Note <span className="text-slate-500">(optional)</span>
                </Label>
                <Input
                  id="note"
                  type="text"
                  placeholder="Add a label or note for this calculation..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCalculate()
                  }}
                  className="bg-slate-900/60 border-slate-700 text-white focus:border-[#00E676]/50"
                />
              </div>

              {/* Save button */}
              <Button
                onClick={handleCalculate}
                disabled={!inputValid || !multiplierValid}
                className="w-full h-12 bg-[#00E676] hover:bg-[#00C853] text-[#0B0F19] font-bold text-base disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-all duration-200"
              >
                <Save className="h-5 w-5 mr-2" />
                Calculate &amp; Save
              </Button>
            </CardContent>
          </Card>

          {/* Saved calculations history */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg text-white flex items-center gap-2">
                  <History className="h-5 w-5 text-slate-400" />
                  Saved Calculations
                  {calculations.length > 0 && (
                    <Badge className="bg-[#00E676]/20 text-[#00E676] border-[#00E676]/30">
                      {calculations.length}
                    </Badge>
                  )}
                </CardTitle>
                {calculations.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleClearAll}
                    className="text-slate-400 hover:text-red-400 hover:bg-red-500/10 text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                    Clear All
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {calculations.length === 0 ? (
                <div className="py-12 text-center">
                  <Sparkles className="h-10 w-10 text-slate-700 mx-auto mb-3" />
                  <p className="text-slate-500">No calculations saved yet</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Run a calculation above and it will appear here
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[500px] overflow-y-auto">
                  {calculations.map((calc) => {
                    const cfg = operationConfig[calc.operation as Operation] ?? operationConfig.multiply
                    return (
                      <div
                        key={calc.id}
                        className="group flex items-center gap-4 p-3 bg-slate-900/40 rounded-lg border border-slate-700/50 hover:border-slate-600 transition-all duration-200"
                      >
                        <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-slate-700/40 flex items-center justify-center">
                          <span className="text-lg font-bold text-[#3B82F6]">
                            {cfg.symbol}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium text-white">
                              {calc.calculatorLabel}
                            </span>
                            <span className="text-xs text-slate-500">
                              {formatDate(calc.createdAt)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-sm mt-1">
                            <span className="text-slate-300">{formatNum(calc.inputValue)}</span>
                            <span className="text-slate-500">{cfg.symbol}</span>
                            <span className="text-slate-300">{formatNum(calc.multiplier)}</span>
                            <ArrowRight className="h-3 w-3 text-slate-600" />
                            <span
                              className={`font-bold ${
                                calc.result >= 0 ? 'text-[#00E676]' : 'text-red-400'
                              }`}
                            >
                              {formatNum(calc.result)}
                            </span>
                          </div>
                          {calc.note && (
                            <p className="text-xs text-slate-500 mt-1 italic">
                              &ldquo;{calc.note}&rdquo;
                            </p>
                          )}
                        </div>
                        <button
                          onClick={() => handleDelete(calc.id)}
                          className="opacity-0 group-hover:opacity-100 p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all duration-200"
                          aria-label="Delete calculation"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}
