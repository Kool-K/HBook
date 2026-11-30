'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  Calculator,
  CalendarDays,
  Delete,
  Pill,
  ArrowRight,
  Bell,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { addDays, format, parseISO } from 'date-fns'
import {
  cn,
  todayIST,
  formatDateWithDay,
  calcReminderDate,
  formatDate,
} from '@/lib/utils'

interface CalculatorWidgetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onUseDate?: (dateStr: string) => void
}

export function CalculatorWidget({
  open,
  onOpenChange,
  onUseDate,
}: CalculatorWidgetProps) {
  const router = useRouter()

  // Follow-up & Medicine Days Calculator state
  const [startDate, setStartDate] = useState(todayIST())
  const [daysInput, setDaysInput] = useState('15')
  const [totalUnits, setTotalUnits] = useState('')
  const [dosesPerDay, setDosesPerDay] = useState('2')
  const [reminderDays, setReminderDays] = useState('5')

  // Arithmetic calculator state
  const [display, setDisplay] = useState('0')
  const [expr, setExpr] = useState('')
  const [justEvaluated, setJustEvaluated] = useState(false)

  const effectiveDays = useMemo(() => {
    const u = parseFloat(totalUnits)
    const d = parseFloat(dosesPerDay)
    if (!Number.isNaN(u) && u > 0 && !Number.isNaN(d) && d > 0) {
      return Math.ceil(u / d)
    }
    const raw = parseInt(daysInput || '0', 10)
    return Number.isNaN(raw) ? 0 : Math.max(0, Math.min(3650, raw))
  }, [totalUnits, dosesPerDay, daysInput])

  const targetDateStr = useMemo(() => {
    try {
      return format(addDays(parseISO(startDate), effectiveDays), 'yyyy-MM-dd')
    } catch {
      return startDate
    }
  }, [startDate, effectiveDays])

  const remDaysNum = Math.max(
    0,
    Math.min(365, parseInt(reminderDays || '5', 10) || 0)
  )
  const reminderDateStr = useMemo(
    () => calcReminderDate(targetDateStr, remDaysNum),
    [targetDateStr, remDaysNum]
  )

  const handleApplyDate = () => {
    if (onUseDate) {
      onUseDate(targetDateStr)
      onOpenChange(false)
    } else {
      onOpenChange(false)
      router.push(`/scheduler?date=${targetDateStr}`)
    }
  }

  // Safe arithmetic evaluator (numbers + - * / only, no eval)
  const evaluateExpression = (input: string): string => {
    const cleaned = input.replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '')
    const tokens = cleaned.match(/(\d+\.?\d*|\.\d+|[+\-*/%])/g)
    if (!tokens || tokens.length === 0) return '0'

    // Collapse tokens respecting * / % then + -
    const nums: number[] = []
    const ops: string[] = []
    let expectNum = true
    let sign = 1

    for (const tok of tokens) {
      if (expectNum && (tok === '+' || tok === '-')) {
        sign = tok === '-' ? -1 : 1
        continue
      }
      if (!Number.isNaN(Number(tok)) && tok !== '') {
        nums.push(sign * Number(tok))
        sign = 1
        expectNum = false
      } else if (['+', '-', '*', '/', '%'].includes(tok) && !expectNum) {
        ops.push(tok)
        expectNum = true
      }
    }

    if (nums.length === 0) return '0'
    while (ops.length >= nums.length) ops.pop()

    // First pass: * / %
    const nums2: number[] = [nums[0]]
    const ops2: string[] = []
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i]
      const next = nums[i + 1]
      if (op === '*' || op === '/' || op === '%') {
        const prev = nums2.pop()!
        if (op === '*') nums2.push(prev * next)
        else if (op === '/') nums2.push(next === 0 ? NaN : prev / next)
        else nums2.push((prev * next) / 100)
      } else {
        ops2.push(op)
        nums2.push(next)
      }
    }

    // Second pass: + -
    let acc = nums2[0]
    for (let i = 0; i < ops2.length; i++) {
      if (ops2[i] === '+') acc += nums2[i + 1]
      else acc -= nums2[i + 1]
    }

    if (!Number.isFinite(acc)) return 'Error'
    return Number(acc.toFixed(6)).toString()
  }

  const pressKey = (key: string) => {
    if (key === 'AC') {
      setDisplay('0')
      setExpr('')
      setJustEvaluated(false)
      return
    }
    if (key === 'BACK') {
      if (justEvaluated || display.length <= 1) {
        setDisplay('0')
        setJustEvaluated(false)
      } else {
        setDisplay(display.slice(0, -1))
      }
      return
    }
    if (key === '=') {
      const full = `${expr}${display}`
      const res = evaluateExpression(full)
      setDisplay(res)
      setExpr('')
      setJustEvaluated(true)
      return
    }
    if (['+', '-', '×', '÷', '%'].includes(key)) {
      if (expr && !justEvaluated && display === '0') {
        setExpr(expr.slice(0, -1) + key)
      } else {
        setExpr(`${expr}${display}${key}`)
        setDisplay('0')
      }
      setJustEvaluated(false)
      return
    }
    if (key === '.') {
      if (justEvaluated) {
        setDisplay('0.')
        setJustEvaluated(false)
      } else if (!display.includes('.')) {
        setDisplay(display + '.')
      }
      return
    }
    // Digit
    if (justEvaluated || display === '0') {
      setDisplay(key)
      setJustEvaluated(false)
    } else if (display.length < 14) {
      setDisplay(display + key)
    }
  }

  const calcKeys = [
    ['AC', 'BACK', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '-'],
    ['1', '2', '3', '+'],
    ['0', '.', '='],
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-2xl p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <span className="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
              <Calculator className="w-4 h-4" />
            </span>
            Clinic Calculator
          </DialogTitle>
          <DialogDescription>
            Calculate medicine duration / follow-up dates or quick math.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="followup" className="w-full">
          <TabsList className="grid grid-cols-2 w-full rounded-xl bg-[#F8FAFC] p-1">
            <TabsTrigger value="followup" className="rounded-lg text-xs">
              Follow-up Dates
            </TabsTrigger>
            <TabsTrigger value="standard" className="rounded-lg text-xs">
              Calculator
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Follow-up & Dose Duration Calculator */}
          <TabsContent value="followup" className="space-y-3.5 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="calc-start-date" className="text-xs font-medium text-[#0F172A]">
                Start Date
              </Label>
              <Input
                id="calc-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="calc-days" className="text-xs font-medium text-[#0F172A] flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-[#2563EB]" />
                Duration (Days)
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {['7', '10', '15', '21', '30', '45'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setTotalUnits('')
                      setDaysInput(d)
                    }}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors',
                      !totalUnits && daysInput === d
                        ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1E3A8A]'
                        : 'bg-white border-[#E2E8F0] text-[#64748B] hover:bg-gray-50'
                    )}
                  >
                    +{d}d
                  </button>
                ))}
              </div>
              <Input
                id="calc-days"
                type="number"
                min={0}
                max={3650}
                value={daysInput}
                onChange={(e) => {
                  setTotalUnits('')
                  setDaysInput(e.target.value)
                }}
                placeholder="Enter number of days"
                className="h-10"
              />
            </div>

            {/* Medicine / Tablet Count Calculator */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <Pill className="w-3.5 h-3.5 text-[#2563EB]" />
                Or calculate from Tablets / Doses
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-[#64748B] block mb-1">
                    Total Tablets / Doses
                  </label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="e.g. 30"
                    value={totalUnits}
                    onChange={(e) => setTotalUnits(e.target.value)}
                    className="h-9 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#64748B] block mb-1">
                    Per Day
                  </label>
                  <Input
                    type="number"
                    min={0.5}
                    step={0.5}
                    placeholder="e.g. 2"
                    value={dosesPerDay}
                    onChange={(e) => setDosesPerDay(e.target.value)}
                    className="h-9 bg-white text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Calculated Result Card */}
            <div className="rounded-xl border border-blue-200 bg-[#EFF6FF] p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#1E3A8A]">
                <span>Follow-up Date (+{effectiveDays} days)</span>
                <div className="flex items-center gap-1">
                  <span>Remind</span>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={reminderDays}
                    onChange={(e) => setReminderDays(e.target.value)}
                    className="w-10 text-center rounded border border-blue-300 bg-white px-1 py-0.5 text-xs font-semibold"
                    aria-label="Reminder days before"
                  />
                  <span>d before</span>
                </div>
              </div>
              <p className="text-lg font-bold text-[#1E3A8A]">
                {formatDateWithDay(targetDateStr)}
              </p>
              <p className="text-xs text-[#2563EB] flex items-center gap-1">
                <Bell className="w-3 h-3" />
                Reminder on {formatDate(reminderDateStr)}
              </p>
            </div>

            <Button
              type="button"
              onClick={handleApplyDate}
              className="w-full h-11 bg-[#2563EB] hover:bg-[#1E3A8A] text-white font-semibold rounded-xl"
            >
              {onUseDate ? 'Use This Date' : 'Schedule on This Date'}
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </TabsContent>

          {/* Tab 2: Quick Standard Calculator */}
          <TabsContent value="standard" className="space-y-3 pt-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-right">
              <div className="text-xs text-[#64748B] h-4 truncate">
                {expr || ' '}
              </div>
              <div className="text-2xl font-bold text-[#0F172A] tracking-tight truncate mt-0.5">
                {display}
              </div>
            </div>

            <div className="space-y-2">
              {calcKeys.map((row, rIdx) => (
                <div key={rIdx} className="grid grid-cols-4 gap-2">
                  {row.map((key) => {
                    const isOp = ['+', '-', '×', '÷', '%'].includes(key)
                    const isEq = key === '='
                    const isZero = key === '0'
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => pressKey(key)}
                        className={cn(
                          'h-12 rounded-xl text-sm font-semibold border transition-colors flex items-center justify-center',
                          isZero && 'col-span-2',
                          isEq
                            ? 'bg-[#2563EB] border-[#2563EB] text-white hover:bg-[#1E3A8A]'
                            : isOp
                              ? 'bg-[#EFF6FF] border-blue-200 text-[#1E3A8A] hover:bg-blue-100'
                              : key === 'AC'
                                ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                                : 'bg-white border-[#E2E8F0] text-[#0F172A] hover:bg-gray-50'
                        )}
                      >
                        {key === 'BACK' ? <Delete className="w-4 h-4" /> : key}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
