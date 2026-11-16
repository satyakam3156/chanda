import { useState } from 'react'
import type { ReactNode, SelectHTMLAttributes } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn, formatINR } from '@/lib/utils'
import { amountParts } from '@/lib/split'
import type { Split } from '@/lib/split'
import type { Member, SplitType } from '@/types/database'

export function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** Native select: the phone's own picker is easier to use than a custom dropdown. */
export function NativeSelect({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50 md:text-sm',
        className,
      )}
      {...props}
    />
  )
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-current" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return <p className="text-sm text-destructive">{children}</p>
}

export function SectionCard({
  title,
  description,
  action,
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 p-4 sm:p-6">
        <div className="space-y-1">
          <CardTitle className="text-base">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">{children}</CardContent>
    </Card>
  )
}

/** One tappable row in a settings list. */
export function ListRow({ title, subtitle, badge, onClick }: { title: string; subtitle?: string; badge?: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 rounded-md border border-border px-3 py-2.5 text-left transition-colors hover:bg-accent/50"
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{title}</span>
        {subtitle && <span className="line-clamp-2 text-xs text-muted-foreground">{subtitle}</span>}
      </span>
      {badge}
    </button>
  )
}

/**
 * Picks who bears a cost. The select value packs type and member together
 * ("member:<id>") so the common choices are one tap.
 */
export function SplitPicker({
  value,
  onChange,
  members,
  allowPayer = true,
  idPrefix,
  total,
}: {
  value: Split
  onChange: (s: Split) => void
  members: Member[]
  allowPayer?: boolean
  idPrefix: string
  /** The amount being split. When given, "Exact ₹" is offered (transactions only). */
  total?: number
}) {
  const selectValue = value.split_type === 'member' ? `member:${value.bearer_member_id}` : value.split_type

  function pick(v: string) {
    if (v.startsWith('member:')) {
      onChange({ split_type: 'member', bearer_member_id: v.slice(7), bearer_pct: null })
    } else if (v === 'custom') {
      onChange({ split_type: 'custom', bearer_member_id: value.bearer_member_id ?? members[0]?.id ?? null, bearer_pct: value.bearer_pct ?? 50 })
    } else if (v === 'amount') {
      // Start from an even split, rounded to the rupee.
      const half = Math.round((total ?? 0) / 2)
      onChange({ split_type: 'amount', bearer_member_id: value.bearer_member_id ?? members[0]?.id ?? null, bearer_pct: null, bearer_amount: half, of: total })
    } else {
      onChange({ split_type: v as SplitType, bearer_member_id: null, bearer_pct: null })
    }
  }

  return (
    <div className="space-y-2">
      <NativeSelect id={idPrefix} value={selectValue} onChange={(e) => pick(e.target.value)}>
        <option value="equal">50/50</option>
        {members.map((m) => (
          <option key={m.id} value={`member:${m.id}`}>
            Only {m.display_name}
          </option>
        ))}
        {allowPayer && <option value="payer">Whoever paid</option>}
        <option value="custom">Custom %</option>
        {total !== undefined && <option value="amount">Exact ₹ each</option>}
      </NativeSelect>
      {value.split_type === 'amount' && total !== undefined && (
        <AmountSplit value={{ ...value, of: total }} onChange={onChange} members={members} idPrefix={idPrefix} />
      )}
      {value.split_type === 'custom' && (
        <div className="flex items-center gap-2 text-sm">
          <NativeSelect
            aria-label="Person"
            className="w-auto flex-1"
            value={value.bearer_member_id ?? ''}
            onChange={(e) => onChange({ ...value, bearer_member_id: e.target.value })}
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </NativeSelect>
          <Input
            aria-label="Percentage"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            className="w-20"
            value={value.bearer_pct ?? ''}
            onChange={(e) => onChange({ ...value, bearer_pct: e.target.value === '' ? null : Number(e.target.value) })}
          />
          <span className="shrink-0 text-muted-foreground">%</span>
        </div>
      )}
      {value.split_type === 'custom' && (
        <p className="text-xs text-muted-foreground">
          {members.find((m) => m.id !== value.bearer_member_id)?.display_name} bears the rest (
          {100 - Number(value.bearer_pct ?? 0)}%).
        </p>
      )}
    </div>
  )
}

/** "Exact ₹ each": one box per person; typing in one fills the other with the rest. */
function AmountSplit({ value, onChange, members, idPrefix }: { value: Split; onChange: (s: Split) => void; members: Member[]; idPrefix: string }) {
  // The box being typed in keeps its raw text (so "12." survives); the other is worked out.
  const [typing, setTyping] = useState<{ id: string; text: string } | null>(null)
  const total = Number(value.of ?? 0)
  const bearerId = value.bearer_member_id ?? members[0]?.id
  const raw = Number(value.bearer_amount ?? 0)
  const { bearer, rest } = amountParts(value)
  const over = raw > total + 0.001

  function amountFor(id: string) {
    return id === bearerId ? raw : Math.round((total - raw) * 100) / 100
  }

  function change(id: string, text: string) {
    setTyping({ id, text })
    const n = text === '' ? 0 : Number(text)
    if (Number.isNaN(n)) return
    const bearerAmount = id === bearerId ? n : Math.round((total - n) * 100) / 100
    onChange({ ...value, bearer_member_id: bearerId ?? null, bearer_amount: bearerAmount })
  }

  return (
    <div className="space-y-2">
      {members.map((m) => (
        <div key={m.id} className="flex items-center gap-2 text-sm">
          <label htmlFor={`${idPrefix}-amt-${m.id}`} className="min-w-0 flex-1 truncate">
            {m.display_name} pays
          </label>
          <span className="text-muted-foreground">₹</span>
          <Input
            id={`${idPrefix}-amt-${m.id}`}
            type="number"
            inputMode="decimal"
            step="0.01"
            min={0}
            className="w-28 text-right tabular-nums"
            value={typing?.id === m.id ? typing.text : String(amountFor(m.id))}
            onChange={(e) => change(m.id, e.target.value)}
            onBlur={() => setTyping(null)}
          />
        </div>
      ))}
      <p className={cn('text-xs', over ? 'text-destructive' : 'text-muted-foreground')}>
        {total <= 0
          ? 'Enter the amount above first.'
          : over
            ? `That's more than the total of ${formatINR(total)}.`
            : `${formatINR(bearer)} + ${formatINR(rest)} = ${formatINR(total)}`}
      </p>
    </div>
  )
}
