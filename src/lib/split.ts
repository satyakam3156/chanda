import { formatINR } from '@/lib/utils'
import type { Member, SplitType, Transaction } from '@/types/database'

/** The three columns that describe a split, wherever one is stored. */
export type Split = {
  split_type: SplitType
  bearer_member_id: string | null
  bearer_pct: number | null
  /** split_type 'amount' only: rupees bearer_member_id pays, out of `of`. */
  bearer_amount?: number | null
  /** split_type 'amount' only: the full amount being split (the transaction amount). */
  of?: number
}

/** A transaction's own split, or null when it follows its category or trip. */
export function txSplit(t: Pick<Transaction, 'split_type' | 'bearer_member_id' | 'bearer_pct' | 'bearer_amount' | 'amount'>): Split | null {
  if (!t.split_type) return null
  return {
    split_type: t.split_type,
    bearer_member_id: t.bearer_member_id,
    bearer_pct: t.bearer_pct,
    bearer_amount: t.bearer_amount,
    of: Number(t.amount),
  }
}

/** For split_type 'amount': what each person pays, bearer first. */
export function amountParts(s: Split): { bearer: number; rest: number } {
  const total = Number(s.of ?? 0)
  const bearer = Math.min(Math.max(Number(s.bearer_amount ?? 0), 0), total)
  return { bearer, rest: Math.round((total - bearer) * 100) / 100 }
}

export const EQUAL_SPLIT: Split = { split_type: 'equal', bearer_member_id: null, bearer_pct: null }

function nameOf(id: string | null, members: Member[]): string {
  return members.find((m) => m.id === id)?.display_name ?? '?'
}

function otherMember(id: string | null, members: Member[]): Member | undefined {
  return members.find((m) => m.id !== id)
}

/** Plain-English summary, e.g. "50/50", "Only Priya", "Rahul 60% · Priya 40%". */
export function describeSplit(s: Split, members: Member[]): string {
  switch (s.split_type) {
    case 'equal':
      return '50/50'
    case 'payer':
      return 'Whoever paid'
    case 'member':
      return `Only ${nameOf(s.bearer_member_id, members)}`
    case 'custom': {
      const pct = Number(s.bearer_pct ?? 0)
      const other = otherMember(s.bearer_member_id, members)
      return `${nameOf(s.bearer_member_id, members)} ${pct}% · ${other?.display_name ?? '?'} ${100 - pct}%`
    }
    case 'amount': {
      const { bearer, rest } = amountParts(s)
      const other = otherMember(s.bearer_member_id, members)
      return `${nameOf(s.bearer_member_id, members)} ${formatINR(bearer)} · ${other?.display_name ?? '?'} ${formatINR(rest)}`
    }
  }
}

/** Returns an error message, or null when the split is complete. */
export function validateSplit(s: Split): string | null {
  if ((s.split_type === 'member' || s.split_type === 'custom' || s.split_type === 'amount') && !s.bearer_member_id) {
    return 'Choose who bears it.'
  }
  if (s.split_type === 'custom') {
    const pct = Number(s.bearer_pct)
    if (s.bearer_pct === null || Number.isNaN(pct) || pct < 0 || pct > 100) return 'Percentage must be between 0 and 100.'
  }
  if (s.split_type === 'amount') {
    const amt = Number(s.bearer_amount)
    const total = Number(s.of ?? 0)
    if (s.bearer_amount == null || Number.isNaN(amt) || amt < 0) return 'Enter what each of you pays.'
    if (amt > total + 0.001) return `The two parts add up to more than ${formatINR(total)}.`
  }
  return null
}

/** Clears the columns the chosen split type doesn't use, so database checks pass. */
export function normaliseSplit(s: Split): Pick<Split, 'split_type' | 'bearer_member_id' | 'bearer_pct'> {
  return {
    split_type: s.split_type,
    bearer_member_id: s.split_type === 'member' || s.split_type === 'custom' ? s.bearer_member_id : null,
    bearer_pct: s.split_type === 'custom' ? Number(s.bearer_pct) : null,
  }
}

/** normaliseSplit for transactions, which can also split by exact amount. */
export function normaliseTxSplit(s: Split): Pick<Transaction, 'split_type' | 'bearer_member_id' | 'bearer_pct' | 'bearer_amount'> {
  if (s.split_type === 'amount') {
    return { split_type: 'amount', bearer_member_id: s.bearer_member_id, bearer_pct: null, bearer_amount: Math.round(Number(s.bearer_amount) * 100) / 100 }
  }
  return { ...normaliseSplit(s), bearer_amount: null }
}
