import { useState, type FormEvent, type ReactNode } from 'react'
import { Building2, Home, Info, MapPinned, Save, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Input } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/Misc'
import { fmtMoneyExact, fmtPct } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { FeeSettings } from '@/lib/types'
import { useFees, useStore } from '@/store/store-context'
import { useAction } from '@/store/useAction'

type Key = keyof FeeSettings
type Form = Record<Key, string>

const RATE_KEYS: Key[] = ['customerCommissionRate', 'companyCommissionRate', 'landCommissionRate']
const KEYS: Key[] = [...RATE_KEYS, 'rentServiceFee', 'registrationFee']
const MAX_FEE = 1_000_000

const isRate = (k: Key) => RATE_KEYS.includes(k)

/** Rates are edited as percentages (3 = 3%), fees as USD. */
function toForm(fees: FeeSettings): Form {
  const out = {} as Form
  for (const k of KEYS) {
    const v = fees[k] ?? 0
    out[k] = String(isRate(k) ? Number((v * 100).toFixed(2)) : v)
  }
  return out
}

/** The value to send to the API, or an error message. */
function parse(k: Key, raw: string): number | string {
  const text = raw.trim().replace(/,/g, '')
  const n = Number(text)
  if (text === '' || !Number.isFinite(n)) return 'Enter a number.'
  if (n < 0) return 'Cannot be negative.'
  if (isRate(k)) {
    if (n > 100) return 'Cannot be more than 100%.'
    return Math.round(n * 100) / 10000
  }
  if (n > MAX_FEE) return 'This amount is too large.'
  return Math.round(n * 100) / 100
}

const EXAMPLE_BUDGET = 100_000
const EXAMPLE_LAND = 20_000

function Section({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} action={<span className="text-gold-600">{icon}</span>} />
      <CardBody className="space-y-4">{children}</CardBody>
    </Card>
  )
}

function Example({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600">{children}</p>
}

export default function AdminSettings() {
  useTitle('Commission & fees')
  const fees = useFees()
  const { updateFees } = useStore()
  const { pending, run } = useAction()
  // Edits on top of the saved values; cleared after a save so the form shows what the server stored.
  const [draft, setDraft] = useState<Partial<Form>>({})

  const saved = toForm(fees)
  const form: Form = { ...saved, ...draft }
  const parsed = Object.fromEntries(KEYS.map((k) => [k, parse(k, form[k])])) as Record<Key, number | string>
  const errorOf = (k: Key) => (typeof parsed[k] === 'string' ? (parsed[k] as string) : undefined)
  const num = (k: Key) => (typeof parsed[k] === 'number' ? (parsed[k] as number) : 0)
  const changed = KEYS.filter((k) => typeof parsed[k] === 'number' && parsed[k] !== parse(k, saved[k]))
  const invalid = KEYS.some((k) => typeof parsed[k] === 'string')

  const set = (k: Key) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (invalid || changed.length === 0) return
    const patch: Partial<FeeSettings> = {}
    for (const k of changed) patch[k] = parsed[k] as number
    const res = await run('save', () => updateFees(patch), { title: 'Commission & fees saved', description: 'The new values apply from now on.' })
    if (res) setDraft({})
  }

  const pct = <span className="text-sm font-semibold text-slate-500">%</span>
  const usd = <span className="text-sm font-semibold">$</span>

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <PageHeader
        title="Commission & fees"
        description="What Mumin Build Connect charges for each kind of request. The website and the customer and company portals show these values."
        actions={
          <>
            {changed.length > 0 && (
              <Button variant="ghost" onClick={() => setDraft({})} disabled={!!pending}>
                Discard changes
              </Button>
            )}
            <Button type="submit" variant="primary" loading={pending === 'save'} disabled={invalid || changed.length === 0}>
              <Save className="size-4" /> Save changes
            </Button>
          </>
        }
      />

      <p className="mb-6 flex items-start gap-2 rounded-xl bg-gold-50 p-3.5 text-sm text-navy-900">
        <Info className="mt-0.5 size-4 shrink-0 text-gold-600" aria-hidden />
        <span>
          A change only applies to what is charged afterwards. Budgets that are already approved, requests that are already completed and customers who have already registered keep the
          amount they were charged. Set a value to 0 to charge nothing.
        </span>
      </p>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section icon={<Building2 className="size-5" />} title="Construction" description="Commission on the approved budget, charged to both sides when the budget is agreed.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Customer commission"
              inputMode="decimal"
              value={form.customerCommissionRate}
              onChange={set('customerCommissionRate')}
              trailing={pct}
              error={errorOf('customerCommissionRate')}
              hint="Paid by the customer."
            />
            <Input
              label="Company commission"
              inputMode="decimal"
              value={form.companyCommissionRate}
              onChange={set('companyCommissionRate')}
              trailing={pct}
              error={errorOf('companyCommissionRate')}
              hint="Paid by the construction company. Never shown to customers."
            />
          </div>
          <Example>
            On a {fmtMoneyExact(EXAMPLE_BUDGET)} budget: {fmtMoneyExact(EXAMPLE_BUDGET * num('customerCommissionRate'))} from the customer ({fmtPct(num('customerCommissionRate'))}) +{' '}
            {fmtMoneyExact(EXAMPLE_BUDGET * num('companyCommissionRate'))} from the company ({fmtPct(num('companyCommissionRate'))}) ={' '}
            <strong className="text-navy-900">{fmtMoneyExact(EXAMPLE_BUDGET * (num('customerCommissionRate') + num('companyCommissionRate')))}</strong> for MBC.
          </Example>
        </Section>

        <Section icon={<MapPinned className="size-5" />} title="Land" description="Commission on the purchase price, charged to the customer when you mark the land request completed.">
          <Input
            label="Land commission"
            inputMode="decimal"
            value={form.landCommissionRate}
            onChange={set('landCommissionRate')}
            trailing={pct}
            error={errorOf('landCommissionRate')}
            hint="You enter the agreed purchase price when you complete the request."
            className="sm:max-w-xs"
          />
          <Example>
            {num('landCommissionRate') > 0 ? (
              <>
                On a {fmtMoneyExact(EXAMPLE_LAND)} plot: <strong className="text-navy-900">{fmtMoneyExact(EXAMPLE_LAND * num('landCommissionRate'))}</strong> from the customer.
              </>
            ) : (
              'No commission is charged on land requests.'
            )}
          </Example>
        </Section>

        <Section icon={<Home className="size-5" />} title="Rent" description="A fixed price, charged to the customer when you mark the rent request completed.">
          <Input
            label="Rent service fee (USD)"
            inputMode="decimal"
            value={form.rentServiceFee}
            onChange={set('rentServiceFee')}
            leading={usd}
            error={errorOf('rentServiceFee')}
            hint="The same amount for every rent request, whatever the monthly rent."
            className="sm:max-w-xs"
          />
          <Example>
            {num('rentServiceFee') > 0 ? (
              <>
                Every completed rent request: <strong className="text-navy-900">{fmtMoneyExact(num('rentServiceFee'))}</strong> from the customer.
              </>
            ) : (
              'No service fee is charged on rent requests.'
            )}
          </Example>
        </Section>

        <Section icon={<UserPlus className="size-5" />} title="Registration" description="One-off service fee a new customer pays before you approve the account.">
          <Input
            label="Registration fee (USD)"
            inputMode="decimal"
            value={form.registrationFee}
            onChange={set('registrationFee')}
            leading={usd}
            error={errorOf('registrationFee')}
            hint="Customers who already registered keep the fee shown to them at sign-up."
            className="sm:max-w-xs"
          />
          <Example>
            {num('registrationFee') > 0 ? (
              <>
                New customers pay <strong className="text-navy-900">{fmtMoneyExact(num('registrationFee'))}</strong> and wait for your approval on the Customers page.
              </>
            ) : (
              'Registration is free: new accounts open straight away, without your approval.'
            )}
          </Example>
        </Section>
      </div>
    </form>
  )
}
