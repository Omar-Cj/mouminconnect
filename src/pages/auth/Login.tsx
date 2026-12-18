import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Eye, EyeOff, Lock, LogIn, Mail } from 'lucide-react'
import { errorMessage } from '@/lib/api'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { isEmail } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import { homeFor } from '@/lib/routes'
import { useAuth } from '@/store/store-context'
import { useToast } from '@/store/toast-context'

export default function Login() {
  useTitle('Log in')
  const { login } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!isEmail(email)) return setError('Please enter a valid email address.')
    if (!password) return setError('Please enter your password.')
    setBusy(true)
    try {
      const u = await login(email, password)
      toast({ kind: 'success', title: `Welcome back, ${u.name.split(' ')[0]}` })
      // only return to the requested page if it belongs to this role's area
      const home = homeFor(u.role)
      navigate(from && from.startsWith(home) ? from : home, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to follow your projects, messages and progress updates."
      footer={
        <>
          New to Mumin Build Connect?{' '}
          <Link to="/register" className="font-semibold text-navy-800 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" leading={<Mail className="size-4" />} />
        <Input
          label="Password"
          type={show ? 'text' : 'password'}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          leading={<Lock className="size-4" />}
          trailing={
            <button type="button" onClick={() => setShow((s) => !s)} className="rounded-md p-1.5 text-slate-400 hover:text-navy-800" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          }
        />
        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>
          <LogIn className="size-4" /> Log in
        </Button>
      </form>

    </AuthLayout>
  )
}
