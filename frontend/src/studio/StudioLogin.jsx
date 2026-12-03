import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { hasStudioAccess, useSession } from '../auth'
import Icon from '../components/Icon'
import { getBranding, refreshBranding, themeStyle } from '../siteBranding'
import StudioField from './StudioField'
import { siteUrl } from './studioHelpers'

export default function StudioLogin() {
  const { user, loading, login, error, clearError } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [branding, setBranding] = useState(() => getBranding())
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const from = location.state?.from?.pathname || '/studio'
  const brand = branding?.brand
  const theme = branding?.adminTheme
  const loginThemeStyle = themeStyle(theme)

  useEffect(() => {
    document.title = 'Studio sign in · 254 Active Love'
    let active = true
    refreshBranding()
      .then((next) => { if (active) setBranding(next) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  if (loading) {
    return (
      <div className="studio-boot" role="status">
        <span className="studio-spinner" aria-hidden="true" />
        <span>Checking your studio session…</span>
      </div>
    )
  }

  if (hasStudioAccess(user)) {
    return <Navigate to={from} replace />
  }

  const handleChange = (name, value) => {
    clearError()
    setFormError('')
    if (name === 'username') setUsername(value)
    if (name === 'password') setPassword(value)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setFormError('')
    clearError()

    if (!username.trim() || !password) {
      setFormError('Please enter both your username and password.')
      return
    }

    setSubmitting(true)
    try {
      await login(username.trim(), password)
      navigate(from, { replace: true })
    } catch (requestError) {
      setFormError(
        requestError?.status === 401
          ? 'Incorrect username or password.'
          : requestError?.message || 'We could not sign you in. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const message = formError || (error?.status === 401 ? 'Incorrect username or password.' : error?.message)

  return (
    <div className="studio-login al-studio" style={loginThemeStyle}>
      <section className="studio-login__brand" aria-label="About the studio">
        <div className="studio-login__brand-inner">
          {brand?.logo_url ? (
            <img className="studio-login__logo" src={brand.logo_url} alt={brand.alt_text || '254 Active Love'} />
          ) : (
            <span className="studio-login__mark" aria-hidden="true">254</span>
          )}
          <p className="studio-login__eyebrow"><Icon name="shield" /> Workspace access</p>
          <h1>Love in action, behind the scenes.</h1>
          <p className="studio-login__lede">
            Manage the stories, media and requests that keep the work moving.
          </p>
          {theme?.name && <p className="studio-login__theme">Active theme: {theme.name}</p>}
          <a className="studio-login__website" href={siteUrl()} target="_blank" rel="noreferrer">
            Visit the public website <Icon name="external" />
          </a>
        </div>
      </section>

      <section className="studio-login__panel">
        <div className="studio-login__card">
          <p className="studio-login__eyebrow"><Icon name="heart" /> 254 Active Love</p>
          <h2>Studio sign in</h2>
          <p className="studio-login__intro">Use your staff account to continue.</p>

          <form onSubmit={handleSubmit} noValidate>
            <StudioField
              field={{ name: 'username', label: 'Username', type: 'text', required: true, autoComplete: 'username' }}
              value={username}
              onChange={handleChange}
              idPrefix="studio-login"
            />
            <StudioField
              field={{ name: 'password', label: 'Password', type: 'password', required: true, autoComplete: 'current-password' }}
              value={password}
              onChange={handleChange}
              idPrefix="studio-login"
            />

            {message && (
              <div className="studio-alert studio-alert--error" role="alert">
                {message}
              </div>
            )}

            <button className="studio-btn studio-btn--primary studio-btn--wide" type="submit" disabled={submitting}>
              <Icon name="user" /> {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="studio-login__help">
            Need access? Ask an administrator to enable your staff account.
          </p>
        </div>
      </section>
    </div>
  )
}
