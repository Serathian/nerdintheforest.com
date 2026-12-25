import type { NitfLegalSettings } from '../types/models'

export const DEFAULT_LEGAL_SETTINGS: NitfLegalSettings = {
  operatorName: 'Jake Reddy',
  contactEmail: 'hello@nerdintheforest.com',
  locationCountry: 'Finland',
  postalAddress: null,
  businessId: null,
  lastUpdated: '2026-12-22T00:00:00.000Z',
  termsMarkdown: `## 1. Overview
**Nerd in the Forest** is an independent outdoor field atlas and journal operated from Finland. Purchasing a **Field Pass** grants personal, non-transferable access to supporter-only field notes, quiet shelter locations, and downloadable \`.gpx\` trail files.

## 2. Merchant of Record (Polar)
Payments, invoicing, VAT/sales tax calculation, and billing management for Field Pass are processed by **Polar Software Inc. ("Polar")** acting as our **Merchant of Record**. By completing a purchase, you also agree to Polar's checkout terms and privacy notice presented at checkout.

## 3. Access & Account Sign-In
Field Pass access is passwordless. You sign in using a one-time magic link sent to the email address used at checkout. Magic links expire automatically after a short window and are single-use.

## 4. Acceptable Use & Leave No Trace
Field Pass coordinates, quiet camp spots, and GPX tracks are shared for personal outdoor exploration. You may not republish, scrape, resell, or redistribute locked coordinates or GPX files in bulk. Always follow Finnish *Jokaisenoikeus* (Everyman's Right), local land-use rules, and Leave No Trace principles.

## 5. Availability & Changes
Content is updated as field dispatches are logged. While we aim to keep the atlas online continuously, temporary maintenance or updates may occur. We may update these Terms from time to time; the latest effective date is shown at the top of this page.

## 6. Governing Law
These Terms are governed by the laws of **Finland**, without prejudice to mandatory consumer protection rights applicable in your EU/EEA country of residence.`,
  privacyMarkdown: `## 1. Data Controller & Contact
Nerd in the Forest is operated by the individual listed in the Operator Details section of this page. For any privacy or GDPR requests (access, correction, deletion, or questions), email the contact address listed on this page.

## 2. Data Minimization Principles
We intentionally store as little personal data as possible:
- **Membership records**: Our database stores a cryptographic one-way **HMAC-SHA256 hash** of your email address (\`email_hash\`) alongside your Polar customer/order identifiers and pass status—**not** your plaintext email address.
- **Magic links**: One-time sign-in tokens are stored as SHA-256 hashes and the magic-link record (including the temporary email used to deliver it) is **deleted immediately upon consumption** or purged automatically once expired.

## 3. Subprocessors & Third-Party Services
- **Polar (Merchant of Record)**: Processes payments, billing details, and tax compliance. Polar retains your billing and email records under its own privacy policy so you can manage receipts and subscriptions. When you request a sign-in link, we may query Polar's API (if needed) to verify an active pass.
- **Resend (Transactional Email)**: Delivers your requested one-time Field Pass sign-in and welcome emails. Resend processes your email address solely to deliver the message.
- **Hosting Infrastructure**: The CMS and web application run on EU-hosted infrastructure (DigitalOcean / Hetzner / Cloudflare edge as configured).

## 4. Cookies & Session Storage
We use **strictly necessary cookies only**:
- \`nitf_field_pass\`: An \`HttpOnly\`, \`SameSite=Lax\` session cookie valid for up to 30 days that keeps your Field Pass unlocked across visits.
- We do **not** use third-party advertising cookies, cross-site tracking pixels, or behavioral analytics cookies.

## 5. Optional Mailing List
If you explicitly opt in to a separate mailing list or dispatch newsletter (when offered), your email is used solely for those updates and you can unsubscribe at any time via the link in every email. Transactional Field Pass sign-in emails are separate and sent only when you purchase or request a sign-in link.

## 6. Retention & Your GDPR Rights
- **Retention**: Membership status records are kept while your pass is active or for accounting/anti-abuse verification; consumed and expired magic-link rows are deleted.
- **Your Rights**: Under the EU General Data Protection Regulation (GDPR), you have the right to request access, rectification, erasure, restriction of processing, or data portability, and to lodge a complaint with the Finnish Data Protection Ombudsman (*Tietosuojavaltuutetun toimisto*).`,
  refundMarkdown: `## 1. Digital Content & Cancellation
Because a **Field Pass** unlocks digital field notes, quiet location details, and downloadable \`.gpx\` files immediately upon purchase, you consent to immediate digital delivery when completing checkout.

## 2. 14-Day Fair Refund Policy
If you experience a technical issue that prevents you from accessing Field Pass content, or if you purchased by mistake and have not substantially used the pass, email us within **14 days of purchase** and we will issue a full refund—no hassle.

## 3. Subscriptions & Renewals (If Applicable)
If your Field Pass plan is a recurring subscription, you can cancel at any time via your **Polar customer portal** (linked in your Polar receipt email) or by emailing us. Cancellation stops future renewals immediately while preserving access until the end of your current billing period.

## 4. How Refunds Are Processed
All refunds are processed through **Polar** (our Merchant of Record) back to your original payment method. When an order is refunded or a subscription is revoked, Field Pass access is automatically deactivated.`
}

export interface LegalInlineSpan {
  type: 'text' | 'strong' | 'em' | 'code'
  value: string
}

export interface LegalBlock {
  type: 'heading' | 'paragraph' | 'list'
  spans?: LegalInlineSpan[]
  items?: LegalInlineSpan[][]
}

export function parseInlineMarkdown(text: string): LegalInlineSpan[] {
  const spans: LegalInlineSpan[] = []
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ type: 'text', value: text.slice(lastIndex, match.index) })
    }
    const token = match[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      spans.push({ type: 'strong', value: token.slice(2, -2) })
    } else if (token.startsWith('`') && token.endsWith('`')) {
      spans.push({ type: 'code', value: token.slice(1, -1) })
    } else if (token.startsWith('*') && token.endsWith('*')) {
      spans.push({ type: 'em', value: token.slice(1, -1) })
    }
    lastIndex = pattern.lastIndex
  }

  if (lastIndex < text.length) {
    spans.push({ type: 'text', value: text.slice(lastIndex) })
  }

  return spans
}

export function parseLegalMarkdown(markdown: string): LegalBlock[] {
  const blocks: LegalBlock[] = []
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  let paragraphLines: string[] = []
  let listItems: LegalInlineSpan[][] = []

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return
    const joined = paragraphLines.join(' ').trim()
    if (joined) {
      blocks.push({ type: 'paragraph', spans: parseInlineMarkdown(joined) })
    }
    paragraphLines = []
  }

  const flushList = () => {
    if (listItems.length === 0) return
    blocks.push({ type: 'list', items: listItems })
    listItems = []
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) {
      flushParagraph()
      flushList()
      continue
    }

    if (line.startsWith('## ')) {
      flushParagraph()
      flushList()
      blocks.push({
        type: 'heading',
        spans: parseInlineMarkdown(line.slice(3).trim())
      })
      continue
    }

    if (line.startsWith('- ')) {
      flushParagraph()
      listItems.push(parseInlineMarkdown(line.slice(2).trim()))
      continue
    }

    flushList()
    paragraphLines.push(line)
  }

  flushParagraph()
  flushList()
  return blocks
}

export function mapCmsLegalSettings(raw: Record<string, unknown> | null | undefined): NitfLegalSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LEGAL_SETTINGS }
  }

  const strOrDefault = (val: unknown, fallback: string) =>
    typeof val === 'string' && val.trim() ? val.trim() : fallback

  const optionalStr = (val: unknown): string | null =>
    typeof val === 'string' && val.trim() ? val.trim() : null

  return {
    operatorName: strOrDefault(raw.operator_name, DEFAULT_LEGAL_SETTINGS.operatorName),
    contactEmail: strOrDefault(raw.contact_email, DEFAULT_LEGAL_SETTINGS.contactEmail),
    locationCountry: strOrDefault(raw.location_country, DEFAULT_LEGAL_SETTINGS.locationCountry),
    postalAddress: optionalStr(raw.postal_address),
    businessId: optionalStr(raw.business_id),
    lastUpdated: optionalStr(raw.last_updated) ?? DEFAULT_LEGAL_SETTINGS.lastUpdated,
    termsMarkdown: strOrDefault(raw.terms_markdown, DEFAULT_LEGAL_SETTINGS.termsMarkdown),
    privacyMarkdown: strOrDefault(raw.privacy_markdown, DEFAULT_LEGAL_SETTINGS.privacyMarkdown),
    refundMarkdown: strOrDefault(raw.refund_markdown, DEFAULT_LEGAL_SETTINGS.refundMarkdown)
  }
}
