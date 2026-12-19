import type { Category, HelpDoc } from '../types'

export const CATEGORIES: Category[] = [
  { id: 'phones', label: 'Desk Phones & Network', short: 'Phones' },
  { id: 'licensing', label: 'Licenses & Seats', short: 'Licensing' },
  { id: 'billing', label: 'Billing & Invoices', short: 'Billing' },
  { id: 'other', label: 'Other / Custom docs', short: 'Other' },
]

export function categoryLabel(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id
}

const SEEDED_AT = '2026-12-01T09:00:00.000Z'

const PHONE_DOC = `# Desk Phone Provisioning & Network Setup

Applies to SIP desk phones (for example Yealink T4/T5, Poly VVX/Edge, Cisco MPP) managed from the Admin Console.

## Before you start

1. Confirm the phone is listed under **Admin Console › Devices** with the correct MAC address.
2. Confirm the switch port supplies PoE (802.3af or higher) or that the phone uses its own power adapter.
3. Confirm a user or common-area profile is assigned to the device.

## Voice VLAN and network requirements

Phones should sit on a dedicated voice VLAN so call traffic is prioritized and isolated.

1. Enable LLDP-MED (or CDP on Cisco switches) on the access port so the phone learns the voice VLAN ID automatically.
2. If LLDP is not available, set the VLAN ID manually on the phone under **Settings › Network › VLAN**.
3. Make sure DHCP on the voice VLAN hands out an address, gateway and DNS server.
4. Allow outbound SIP (TCP/TLS 5061) and RTP media (UDP 10000–20000) through the firewall.

**Diagnostic questions**

- Does the phone show an IP address in the voice VLAN subnet under Status › Network?
- Is the phone plugged into a port configured for the voice VLAN, or into a PC pass-through port?

## Register Failed or SIP registration timeout

"Register Failed", "No Service" or a SIP registration timeout means the phone reached the network but could not register with the calling service.

1. Open **Status › Account** on the phone and note the exact registration error (for example 403 Forbidden or 408 Request Timeout).
2. In **Admin Console › Devices**, select the phone and choose **Resync configuration** to push fresh SIP credentials.
3. A 403 usually means the SIP credentials are stale. Unassign and reassign the user profile, then resync.
4. A 408 or timeout usually means SIP traffic is blocked. Confirm TCP/TLS 5061 is allowed and that SIP ALG is disabled on the router or firewall.
5. Wait 2 minutes for the phone to retry registration before moving on.

**Diagnostic questions**

- What exact error code or message does Status › Account show?
- Did registration fail on one phone or on every phone at this site?

## Reboot and factory reset

Use these steps after network and registration checks pass but the phone still misbehaves.

1. Reboot from **Admin Console › Devices › Reboot**, or hold the phone's **X** key for 5 seconds.
2. If a reboot does not help, factory reset from the phone menu under **Settings › Advanced › Reset to Factory**. The default admin password is printed on the device label.
3. After a factory reset, the phone re-provisions automatically within 5 minutes if its MAC address is registered in the Admin Console.

**Diagnostic questions**

- Did the phone come back with the same error after the reboot?
- Is the MAC address in the Admin Console an exact match for the label on the back of the phone?

## When to contact support

Contact Tier-2 support if a phone still fails after a factory reset, shows physical damage, or every phone at a site lost registration at once.
`

const LICENSE_DOC = `# Self-Serve License & Seat Assignment

Admins can buy, assign and reclaim seats without contacting support.

## Assigning a seat to a new user

1. Go to **Admin Console › Users** and select the user.
2. Choose **Assign license**, pick the product plan, and click **Save**.
3. The user receives a welcome email once the seat is active.
4. If no seats are free, buy more under **Billing › Subscriptions › Add seats**.

**Diagnostic questions**

- Does the Users page show the license as Assigned or Pending?
- Are there unassigned seats left on the plan?

## New license not showing up (sync delays)

Most license changes take effect within 15 minutes. Users synced from a directory (Azure AD / Entra ID, Okta or Google Workspace) can take up to 60 minutes.

1. Check the user's status on **Admin Console › Users**. "Pending sync" means the change is still propagating.
2. If the user is directory-synced, open **Settings › Directory Sync** and click **Sync now**.
3. Ask the user to sign out of every app and sign back in to refresh their entitlements.
4. If the user still sees no license after 60 minutes, remove and reassign the license once.

**Diagnostic questions**

- Was this user created manually or synced from a directory such as Entra ID or Okta?
- How long ago was the license assigned?

## Role permissions

Only admins with the **License Admin** or **Global Admin** role can assign or remove seats.

1. Open **Admin Console › Roles** to see which role you hold.
2. If the Assign license button is greyed out, ask a Global Admin to grant you the License Admin role.
3. Role changes apply at next sign-in.

**Diagnostic questions**

- Is the Assign license button visible but greyed out, or missing entirely?
- Which role does your account show under Admin Console › Roles?

## Duplicate or unused seats

Duplicate seats usually come from a user who exists twice (for example a manual account plus a directory-synced account).

1. Go to **Admin Console › Users** and filter by **Duplicates**.
2. Merge the two accounts, or remove the license from the manual account.
3. Unused seats remain on your subscription until you reduce the seat count under **Billing › Subscriptions**.
4. Seat reductions take effect at the next renewal date.

**Diagnostic questions**

- Do you see the same person listed twice under Admin Console › Users?
- Do you want to reassign the extra seat or reduce the seat count?

## When to contact support

Contact support if a license is still missing 60 minutes after a sync, or if seat counts on the invoice do not match the Admin Console.
`

const BILLING_DOC = `# Billing Portal & Invoice Sync

The Billing Portal lets admins manage payment methods, invoices and orders.

## Updating the payment method

1. Go to **Billing › Payment methods** and click **Add payment method**.
2. Enter the new card or bank details and set it as **Default**.
3. Remove the old payment method once the new default is saved.

**Diagnostic questions**

- Are you a Billing Admin on this account?
- Is the new card saved as the default method?

## Failed auto-pay

Auto-pay can fail when a card expires, the bank blocks the charge, or the billing address does not match.

1. Open **Billing › Invoices** and find the invoice marked **Payment failed**.
2. Check that the default payment method is not expired and that the billing address matches the card.
3. Click **Retry payment** on the invoice. Retries can run once every 24 hours.
4. If the bank blocked the charge, ask the card holder to approve charges from the vendor, then retry.

**Diagnostic questions**

- What failure reason is shown on the invoice (expired card, insufficient funds or bank declined)?
- Has the payment method been updated since the failure?

## Order status

1. Go to **Billing › Orders** to see each order with status **Processing**, **Provisioned** or **Shipped**.
2. Hardware orders show a tracking link once shipped.
3. Seat and plan orders move to **Provisioned** within 15 minutes of payment.

**Diagnostic questions**

- What status does the order show right now?
- Is this a hardware order or a seat and plan order?

## Invoice sync to accounting software

Invoices sync to connected accounting tools (QuickBooks, Xero) once a day.

1. Open **Billing › Integrations** and confirm the accounting connection shows **Connected**.
2. Click **Sync now** to push invoices immediately.
3. If the connection shows **Expired**, reconnect it and sync again.

**Diagnostic questions**

- Does the accounting integration show Connected or Expired?
- Which invoice number is missing in your accounting tool?

## When to contact support

Refund requests, billing disputes and changes to contract terms are handled by the billing team, not self-serve.
`

export const SAMPLE_DOCS: HelpDoc[] = [
  { id: 'doc-phones', title: 'Desk Phone Provisioning & Network Setup', category: 'phones', source: 'sample', markdown: PHONE_DOC, updatedAt: SEEDED_AT },
  { id: 'doc-licensing', title: 'Self-Serve License & Seat Assignment', category: 'licensing', source: 'sample', markdown: LICENSE_DOC, updatedAt: SEEDED_AT },
  { id: 'doc-billing', title: 'Billing Portal & Invoice Sync', category: 'billing', source: 'sample', markdown: BILLING_DOC, updatedAt: SEEDED_AT },
]
