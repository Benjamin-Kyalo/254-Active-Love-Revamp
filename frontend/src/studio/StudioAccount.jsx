import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { postJSON } from '../api'
import { useSession } from '../auth'
import Icon from '../components/Icon'
import StudioField from './StudioField'
import { StudioPageHeader } from './StudioState'

export default function StudioAccount() {
  const { user, logout } = useSession()
  const navigate = useNavigate()
  const [values, setValues] = useState({ old_password: '', new_password: '', confirm_password: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const update = (name, value) => {
    setError('')
    setSuccess('')
    setValues((current) => ({ ...current, [name]: value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (!values.old_password || !values.new_password) {
      setError('Please enter your current password and a new password.')
      return
    }
    if (values.new_password !== values.confirm_password) {
      setError('The new passwords do not match.')
      return
    }

    setSaving(true)
    try {
      const data = await postJSON('studio/password/', {
        old_password: values.old_password,
        new_password: values.new_password,
      })
      setSuccess(data?.detail || 'Your password has been changed.')
      setValues({ old_password: '', new_password: '', confirm_password: '' })
    } catch (requestError) {
      setError(requestError.message || 'We could not change your password. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      // Navigate to the sign-in screen even if the request cannot be completed.
    } finally {
      navigate('/studio/login', { replace: true })
    }
  }

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow="Your account"
        title="Account"
        description="Manage your studio password and session."
        icon="user"
      />

      <div className="studio-columns studio-columns--account">
        <section className="studio-card" aria-label="Change password">
          <div className="studio-card__header"><h2><Icon name="shield" /> Change password</h2></div>
          <div className="studio-card__body">
            <form className="studio-form" onSubmit={handleSubmit} noValidate>
              <StudioField
                field={{ name: 'old_password', label: 'Current password', type: 'password', required: true, autoComplete: 'current-password' }}
                value={values.old_password}
                onChange={update}
                idPrefix="studio-account"
              />
              <StudioField
                field={{ name: 'new_password', label: 'New password', type: 'password', required: true, autoComplete: 'new-password' }}
                value={values.new_password}
                onChange={update}
                idPrefix="studio-account"
              />
              <StudioField
                field={{ name: 'confirm_password', label: 'Confirm new password', type: 'password', required: true, autoComplete: 'new-password' }}
                value={values.confirm_password}
                onChange={update}
                idPrefix="studio-account"
              />

              {error && <div className="studio-alert studio-alert--error" role="alert">{error}</div>}
              {success && <div className="studio-alert studio-alert--success" role="status">{success}</div>}

              <div className="studio-form-actions">
                <button className="studio-btn studio-btn--primary" type="submit" disabled={saving}>
                  <Icon name="save" /> {saving ? 'Saving…' : 'Update password'}
                </button>
              </div>
            </form>
          </div>
        </section>

        <aside className="studio-card" aria-label="Session details">
          <div className="studio-card__header"><h2><Icon name="user" /> Session</h2></div>
          <div className="studio-card__body">
            <dl className="studio-readonly">
              <div className="studio-readonly__item">
                <dt>Username</dt>
                <dd>{user?.username || '—'}</dd>
              </div>
              <div className="studio-readonly__item">
                <dt>Email</dt>
                <dd>{user?.email || '—'}</dd>
              </div>
              <div className="studio-readonly__item">
                <dt>Access</dt>
                <dd>{user?.is_superuser ? 'Superuser' : user?.is_staff ? 'Staff' : '—'}</dd>
              </div>
            </dl>
            <button className="studio-btn studio-btn--danger" type="button" onClick={handleLogout}>
              <Icon name="logout" /> Log out of studio
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}
