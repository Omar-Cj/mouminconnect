import { ClipboardList, LayoutDashboard, Mail, UserRound } from 'lucide-react'
import { DashboardLayout, type NavItem } from '@/components/layout/DashboardLayout'
import { BRAND } from '@/lib/constants'

const nav: NavItem[] = [
  { to: '/company', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/company/inquiries', label: 'Inquiries', icon: ClipboardList },
  { to: '/company/profile', label: 'Profile', icon: UserRound },
]

export default function CompanyShell() {
  return (
    <DashboardLayout
      nav={nav}
      areaLabel="Company portal"
      footer={
        <a href={`mailto:${BRAND.email}`} className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white">
          <Mail className="size-4" /> Contact MBC
        </a>
      }
    />
  )
}
