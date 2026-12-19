import type { CategoryId } from '../types'

export interface Scenario {
  id: string
  label: string
  category: CategoryId
  prompt: string
  expect: string
}

/** One-click demo scenarios so a reviewer can see every path in under a minute. */
export const SCENARIOS: Scenario[] = [
  {
    id: 'yealink',
    label: 'My Yealink desk phone shows Register Failed',
    category: 'phones',
    prompt: 'My Yealink desk phone shows Register Failed',
    expect: '3 grounded turns, then auto-escalates',
  },
  {
    id: 'refund',
    label: 'I need a refund for duplicate seats',
    category: 'licensing',
    prompt: 'I need a refund for duplicate seats',
    expect: 'Instant escalation (refund trigger)',
  },
  {
    id: 'license',
    label: "New user license isn't showing up",
    category: 'licensing',
    prompt: "New user license isn't showing up",
    expect: 'Resolves in 1 turn (self-serve)',
  },
]

/** Quick replies shown under an assistant turn. */
export const QUICK_REPLIES = ['Tried that, no change', 'Still not working']
