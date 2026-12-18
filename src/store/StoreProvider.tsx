import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { StoreContext, type StoreValue } from './store-context'
import { api, ApiError } from '@/lib/api'
import { DEFAULT_FEES } from '@/lib/constants'
import type { Company, CustomerRow, FeeSettings, Inquiry, Role, User } from '@/lib/types'

type InquiryRes = { inquiry: Inquiry }
type CompanyRes = { company: Company }
type UserRes = { user: User }
type FeesRes = { fees: FeeSettings }

function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50" role="status" aria-live="polite">
      <Loader2 className="size-8 animate-spin text-navy-700" aria-hidden />
      <span className="sr-only">Loading…</span>
    </div>
  )
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [booting, setBooting] = useState(true)
  const [dataLoading, setDataLoading] = useState(true)
  const [inquiries, setInquiries] = useState<Inquiry[]>([])
  const [companies, setCompanies] = useState<Company[]>([])
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [fees, setFees] = useState<FeeSettings>(DEFAULT_FEES)
  /** Bumped on every sign-in / sign-out so late responses from a previous session are ignored. */
  const session = useRef(0)

  const clearData = useCallback(() => {
    setInquiries([])
    setCompanies([])
    setCustomers([])
  }, [])

  /** Fees are public, but what a company pays is only sent to admin and company, so re-read on every sign-in / sign-out. */
  const loadFees = useCallback(() => {
    const s = session.current
    api
      .get<FeesRes>('/fees')
      .then((r) => s === session.current && setFees(r.fees))
      .catch(() => {})
  }, [])

  const signedOut = useCallback(() => {
    session.current++
    setUser(null)
    clearData()
    setDataLoading(false)
    loadFees()
  }, [clearData, loadFees])

  /** Load everything the given role may see. */
  const loadFor = useCallback(
    async (role: Role, approved = true) => {
      const s = session.current
      // a customer who has not been approved yet has nothing to load (the API answers 403)
      if (!approved) {
        setDataLoading(false)
        return
      }
      try {
        const [inq, comp, cust] = await Promise.all([
          api.get<{ inquiries: Inquiry[] }>('/inquiries'),
          role === 'admin' ? api.get<{ companies: Company[] }>('/companies') : Promise.resolve({ companies: [] as Company[] }),
          role === 'admin' ? api.get<{ customers: CustomerRow[] }>('/customers') : Promise.resolve({ customers: [] as CustomerRow[] }),
        ])
        if (s !== session.current) return
        setInquiries(inq.inquiries)
        setCompanies(comp.companies)
        setCustomers(cust.customers)
      } catch (e) {
        if (s !== session.current) return
        if (e instanceof ApiError && e.status === 401) signedOut()
        else console.error('Failed to load data', e)
      } finally {
        if (s === session.current) setDataLoading(false)
      }
    },
    [signedOut],
  )

  const signedIn = useCallback(
    (u: User) => {
      session.current++
      clearData()
      setDataLoading(true)
      setUser(u)
      loadFees()
      void loadFor(u.role, u.approved)
    },
    [clearData, loadFees, loadFor],
  )

  // boot: who am I?
  useEffect(() => {
    let alive = true
    api
      .get<{ user: User | null }>('/auth/me')
      .then((res) => {
        if (!alive) return
        if (res.user) signedIn(res.user)
        else signedOut()
      })
      .catch(() => alive && signedOut())
      .finally(() => alive && setBooting(false))
    return () => {
      alive = false
    }
  }, [signedIn, signedOut])

  // refresh silently when the tab regains focus (other roles may have acted meanwhile)
  const role = user?.role
  const approved = user?.approved
  useEffect(() => {
    if (!role || !approved) return
    let last = Date.now()
    const onFocus = () => {
      if (Date.now() - last < 15_000) return
      last = Date.now()
      loadFees()
      void loadFor(role)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [role, approved, loadFees, loadFor])

  // ---------- helpers ----------
  /** Runs an API call; a 401 means the session expired, so drop to signed-out. */
  const call = async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn()
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && user) signedOut()
      throw e
    }
  }

  const upsertInquiry = (inq: Inquiry) =>
    setInquiries((prev) => (prev.some((i) => i.id === inq.id) ? prev.map((i) => (i.id === inq.id ? inq : i)) : [inq, ...prev]))

  const upsertCompany = (c: Company) =>
    setCompanies((prev) => (prev.some((x) => x.id === c.id) ? prev.map((x) => (x.id === c.id ? c : x)) : [c, ...prev]))

  const inquiryAction = async (path: string, body?: Record<string, unknown> | FormData): Promise<Inquiry> => {
    const { inquiry } = await call(() => api.post<InquiryRes>(path, body))
    upsertInquiry(inquiry)
    return inquiry
  }

  /** Assignment counts on companies change when inquiries move; refresh them quietly for admin. */
  const refreshCompanies = () => {
    if (user?.role !== 'admin') return
    api
      .get<{ companies: Company[] }>('/companies')
      .then((r) => setCompanies(r.companies))
      .catch(() => {})
  }

  const clean = (s?: string) => (s && s.trim() ? s.trim() : undefined)

  // ---------- value ----------
  const value: StoreValue = {
    user,
    inquiries,
    companies,
    customers,
    fees,
    loading: booting || dataLoading,

    refresh: async () => {
      if (user) await loadFor(user.role, user.approved)
    },

    loadInquiry: async (id) => {
      const { inquiry } = await call(() => api.get<InquiryRes>(`/inquiries/${encodeURIComponent(id)}`))
      upsertInquiry(inquiry)
      return inquiry
    },

    // auth
    login: async (email, password) => {
      const { user: u } = await api.post<UserRes>('/auth/login', { email: email.trim(), password })
      signedIn(u)
      return u
    },
    register: async (input) => {
      const { user: u } = await api.post<UserRes>('/auth/register', {
        name: input.name.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        city: input.city,
        password: input.password,
      })
      signedIn(u)
      return u
    },
    logout: async () => {
      try {
        await api.post('/auth/logout')
      } catch {
        /* signed out locally either way */
      }
      signedOut()
    },
    updateProfile: async (patch) => {
      const { user: u } = await call(() => api.patch<UserRes>('/auth/profile', patch))
      setUser(u)
      return u
    },
    changePassword: async (current, next) => {
      await call(() => api.post('/auth/password', { current, next }))
    },
    submitFeePayment: async (reference) => {
      const { user: u } = await call(() => api.post<UserRes>('/auth/fee-payment', { reference: reference.trim() }))
      setUser(u)
      return u
    },
    refreshUser: async () => {
      const { user: u } = await api.get<{ user: User | null }>('/auth/me')
      if (!u) {
        signedOut()
        return null
      }
      // approval just came through: load the portal data
      if (user && !user.approved && u.approved) signedIn(u)
      else setUser(u)
      return u
    },

    // customer
    createInquiry: async (input) => {
      const { inquiry } = await call(() => api.post<InquiryRes>('/inquiries', { ...input }))
      upsertInquiry(inquiry)
      return inquiry
    },
    cancelInquiry: async (id, reason) => {
      const inq = await inquiryAction(`/inquiries/${id}/cancel`, { reason: clean(reason) })
      refreshCompanies()
      return inq
    },
    respondToBudget: (id, accept, reason) => inquiryAction(`/inquiries/${id}/budget-response`, { accept, reason: clean(reason) }),
    sendMessage: (id, text, channel) =>
      inquiryAction(`/inquiries/${id}/messages`, user?.role === 'admin' ? { text: text.trim(), channel: channel ?? 'customer' } : { text: text.trim() }),

    // admin
    startReview: (id) => inquiryAction(`/inquiries/${id}/review`),
    assignCompany: async (id, companyId, messageToCustomer, messageToCompany) => {
      const inq = await inquiryAction(`/inquiries/${id}/assign`, {
        companyId,
        messageToCustomer: clean(messageToCustomer),
        messageToCompany: clean(messageToCompany),
      })
      refreshCompanies()
      return inq
    },
    completeInquiry: (id, note, amount) => inquiryAction(`/inquiries/${id}/complete`, { note: clean(note), amount }),
    reopenInquiry: async (id, note) => {
      const inq = await inquiryAction(`/inquiries/${id}/reopen`, { note: clean(note) })
      refreshCompanies()
      return inq
    },
    addNote: (id, text) => inquiryAction(`/inquiries/${id}/notes`, { text: text.trim() }),
    setCommissionPaid: (id, side, paid) => inquiryAction(`/inquiries/${id}/commission-paid`, { side, paid }),

    // company
    decide: async (id, action, amount, reason) => {
      const body: Record<string, unknown> = { action }
      if (amount !== undefined) body.amount = amount
      if (clean(reason)) body.reason = clean(reason)
      const { inquiry } = await call(() => api.post<InquiryRes>(`/inquiries/${id}/decision`, body))
      // a rejected inquiry is no longer assigned to this company, so it leaves the company's list
      if (action === 'reject' && user?.role === 'company') setInquiries((prev) => prev.filter((i) => i.id !== id))
      else upsertInquiry(inquiry)
      return inquiry
    },
    postProgress: (id, input) => {
      const fd = new FormData()
      fd.append('stage', input.stage)
      fd.append('title', input.title.trim())
      fd.append('note', input.note.trim())
      for (const f of input.files) fd.append('media', f, f.name)
      return inquiryAction(`/inquiries/${id}/progress`, fd)
    },

    // customers
    setCustomerApproved: async (id, approved) => {
      const { customer } = await call(() => api.post<{ customer: CustomerRow }>(`/customers/${id}/approval`, { approved }))
      setCustomers((prev) => prev.map((c) => (c.id === id ? customer : c)))
      return customer
    },

    // settings
    updateFees: async (patch) => {
      const { fees: f } = await call(() => api.patch<FeesRes>('/settings/fees', { ...patch }))
      setFees(f)
      return f
    },

    // companies
    addCompany: async (input, login) => {
      const body: Record<string, unknown> = { ...input }
      if (login?.email) body.login = { email: login.email.trim(), password: login.password ?? '' }
      const { company } = await call(() => api.post<CompanyRes>('/companies', body))
      upsertCompany(company)
      return company
    },
    updateCompany: async (id, patch) => {
      const { company } = await call(() => api.patch<CompanyRes>(`/companies/${id}`, patch))
      upsertCompany(company)
      return company
    },
    deleteCompany: async (id) => {
      await call(() => api.del(`/companies/${id}`))
      setCompanies((prev) => prev.filter((c) => c.id !== id))
    },
    setCompanyLogin: async (id, email, password) => {
      const body: Record<string, unknown> = { email: email.trim() }
      if (password) body.password = password
      const { company } = await call(() => api.post<CompanyRes>(`/companies/${id}/login`, body))
      upsertCompany(company)
      return company
    },
  }

  if (booting) return <FullPageSpinner />
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
