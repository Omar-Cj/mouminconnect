import { Building2, ClipboardList, LayoutDashboard, Users } from 'lucide-react'
import { DashboardLayout, type NavItem } from '@/components/layout/DashboardLayout'

const nav: NavItem[] = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/inquiries', label: 'Inquiries', icon: ClipboardList },
  { to: '/admin/companies', label: 'Companies', icon: Building2 },
  { to: '/admin/customers', label: 'Customers', icon: Users },
]

export default function AdminShell() {
  return <DashboardLayout nav={nav} areaLabel="Admin panel" />
}
