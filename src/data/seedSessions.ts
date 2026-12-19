import type { SessionRecord } from '../types'

/** Eight historical sessions so the dashboard tells a story on first load. 5 deflected, 3 escalated. */
export function seedSessions(reference = new Date()): SessionRecord[] {
  const day = 24 * 60 * 60 * 1000
  const at = (daysAgo: number, minutes: number) => {
    const start = new Date(reference.getTime() - daysAgo * day)
    const end = new Date(start.getTime() + minutes * 60 * 1000)
    return { startedAt: start.toISOString(), endedAt: end.toISOString() }
  }
  const base = { provider: 'Offline Demo Mode', seeded: true }
  return [
    { id: 'seed_1', ...at(6, 4), ...base, category: 'phones', firstQuery: 'Poly phone stuck on "Register Failed" after office move', outcome: 'deflected', turns: 2, docGaps: [] },
    { id: 'seed_2', ...at(6, 2), ...base, category: 'licensing', firstQuery: 'Assigned a seat to a new hire but they still see no access', outcome: 'deflected', turns: 1, docGaps: [] },
    { id: 'seed_3', ...at(5, 1), ...base, category: 'billing', firstQuery: 'We were charged twice and want a refund', outcome: 'escalated', turns: 0, escalationRuleId: 'refund', escalationLabel: 'Refund request', docGaps: [] },
    { id: 'seed_4', ...at(4, 3), ...base, category: 'billing', firstQuery: 'Auto-pay failed on the November invoice', outcome: 'deflected', turns: 2, docGaps: [] },
    { id: 'seed_5', ...at(3, 9), ...base, category: 'phones', firstQuery: 'How do I forward desk phone calls to my mobile after hours?', outcome: 'escalated', turns: 3, escalationRuleId: 'turn_limit', escalationLabel: 'Unresolved after 3 turns', docGaps: ['How do I forward desk phone calls to my mobile after hours?'] },
    { id: 'seed_6', ...at(2, 2), ...base, category: 'licensing', firstQuery: 'Assign license button is greyed out for me', outcome: 'deflected', turns: 1, docGaps: [] },
    { id: 'seed_7', ...at(1, 3), ...base, category: 'other', firstQuery: 'SAML SSO login loops for contractors', outcome: 'escalated', turns: 1, escalationRuleId: 'manual_request', escalationLabel: 'Asked for a human', docGaps: ['SAML SSO login loops for contractors'] },
    { id: 'seed_8', ...at(1, 5), ...base, category: 'billing', firstQuery: 'Invoices are not showing up in Xero', outcome: 'deflected', turns: 3, docGaps: ['Can I export invoices to NetSuite instead?'] },
  ]
}
