import { useState } from 'react'
import { postJSON } from '../api'
import Icon from './Icon'
import { CheckboxField, Honeypot, SelectField, TextAreaField, TextField } from './FormFields'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validateCommon(values) {
  const errors = {}
  if (!values.name.trim()) errors.name = 'Please enter your name.'
  if (!values.email.trim()) errors.email = 'Please enter your email address.'
  else if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = 'Please enter a valid email address.'
  if (!values.consent) errors.consent = 'Please agree to the privacy policy.'
  return errors
}

function Feedback({ feedback }) {
  if (!feedback) return null
  return (
    <p className={`form-status ${feedback.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
      <Icon name={feedback.type === 'error' ? 'warning' : 'check'} /> {feedback.message}
    </p>
  )
}

export function EnquiryForm() {
  const initial = { name: '', email: '', phone: '', organisation: '', enquiry_type: '', message: '', consent: false, website: '' }
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (event) => {
    const { name, type, value, checked } = event.target
    setValues((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = validateCommon(values)
    if (!values.enquiry_type) nextErrors.enquiry_type = 'Please choose an enquiry type.'
    if (!values.message.trim()) nextErrors.message = 'Please enter your message.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setSubmitting(true)
    setFeedback(null)
    try {
      await postJSON('enquiries/', values)
      setValues(initial)
      setFeedback({ type: 'success', message: 'Thank you. Your enquiry has been received.' })
    } catch (error) {
      setFeedback({ type: 'error', message: error.message })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="enquiry-form" onSubmit={submit} noValidate>
      <div className="form-grid">
        <TextField label="Name" name="name" value={values.name} onChange={update} error={errors.name} required maxLength={160} />
        <TextField label="Email" name="email" type="email" value={values.email} onChange={update} error={errors.email} required maxLength={180} />
        <TextField label="Phone" name="phone" type="tel" value={values.phone} onChange={update} maxLength={50} />
        <TextField label="Organisation" name="organisation" value={values.organisation} onChange={update} maxLength={180} />
        <SelectField
          label="Enquiry type"
          name="enquiry_type"
          value={values.enquiry_type}
          onChange={update}
          error={errors.enquiry_type}
          required
          options={[
            { value: 'general', label: 'General enquiry' },
            { value: 'volunteer', label: 'Volunteer enquiry' },
            { value: 'partnership', label: 'Partnership enquiry' },
            { value: 'donation', label: 'Donation enquiry' },
            { value: 'support', label: 'Support request' },
            { value: 'other', label: 'Other' },
          ]}
        />
      </div>
      <TextAreaField label="Message" name="message" value={values.message} onChange={update} error={errors.message} required maxLength={4000} />
      <CheckboxField
        label="I agree to the privacy policy and consent to my details being used to respond to this enquiry."
        name="consent"
        checked={values.consent}
        onChange={update}
        error={errors.consent}
      />
      <Honeypot value={values.website} onChange={update} />
      <button type="submit" className="button button--primary" disabled={submitting}>
        <Icon name={submitting ? 'clock' : 'contact'} /> {submitting ? 'Sending…' : 'Send enquiry'}
      </button>
      <Feedback feedback={feedback} />
    </form>
  )
}

export function NewsletterForm() {
  const initial = { email: '', consent: false, website: '' }
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (event) => {
    const { name, type, value, checked } = event.target
    setValues((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = {}
    if (!values.email.trim()) nextErrors.email = 'Please enter your email address.'
    else if (!EMAIL_PATTERN.test(values.email.trim())) nextErrors.email = 'Please enter a valid email address.'
    if (!values.consent) nextErrors.consent = 'Please agree to receive updates.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setSubmitting(true)
    setFeedback(null)
    try {
      await postJSON('newsletter/', values)
      setValues(initial)
      setFeedback({ type: 'success', message: 'You are on the list. Thank you.' })
    } catch (error) {
      setFeedback({ type: 'error', message: error.message })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="newsletter-form" onSubmit={submit} noValidate>
      <div className="newsletter-form__row">
        <TextField label="Email address" name="email" type="email" value={values.email} onChange={update} error={errors.email} required maxLength={180} />
        <button type="submit" className="button button--primary" disabled={submitting}><Icon name={submitting ? 'clock' : 'contact'} /> {submitting ? 'Joining…' : 'Join the list'}</button>
      </div>
      <CheckboxField label="I agree to receive occasional updates from 254 Active Love." name="consent" checked={values.consent} onChange={update} error={errors.consent} />
      <Honeypot value={values.website} onChange={update} />
      <Feedback feedback={feedback} />
    </form>
  )
}

export function VolunteerInterestForm({ opportunities = [] }) {
  const initial = { opportunity: '', name: '', email: '', phone: '', message: '', consent: false, website: '' }
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (event) => {
    const { name, type, value, checked } = event.target
    setValues((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = validateCommon(values)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setSubmitting(true)
    setFeedback(null)
    try {
      await postJSON('volunteer-interests/', values)
      setValues(initial)
      setFeedback({ type: 'success', message: 'Thank you for registering your interest.' })
    } catch (error) {
      setFeedback({ type: 'error', message: error.message })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="enquiry-form" onSubmit={submit} noValidate>
      <SelectField
        label="Opportunity"
        name="opportunity"
        value={values.opportunity}
        onChange={update}
        options={opportunities.map((item) => ({ value: item.id, label: item.title }))}
        placeholder="General interest"
      />
      <div className="form-grid">
        <TextField label="Name" name="name" value={values.name} onChange={update} error={errors.name} required maxLength={160} />
        <TextField label="Email" name="email" type="email" value={values.email} onChange={update} error={errors.email} required maxLength={180} />
        <TextField label="Phone" name="phone" type="tel" value={values.phone} onChange={update} maxLength={50} />
      </div>
      <TextAreaField label="How would you like to help?" name="message" value={values.message} onChange={update} maxLength={4000} />
      <CheckboxField label="I agree to the privacy policy." name="consent" checked={values.consent} onChange={update} error={errors.consent} />
      <Honeypot value={values.website} onChange={update} />
      <button type="submit" className="button button--primary" disabled={submitting}><Icon name={submitting ? 'clock' : 'involvement'} /> {submitting ? 'Sending…' : 'Register interest'}</button>
      <Feedback feedback={feedback} />
    </form>
  )
}

export function SupportOfferForm({ requests = [] }) {
  const initial = { support_request: '', name: '', email: '', phone: '', message: '', consent: false, website: '' }
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (event) => {
    const { name, type, value, checked } = event.target
    setValues((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = validateCommon(values)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setSubmitting(true)
    setFeedback(null)
    try {
      await postJSON('support-offers/', values)
      setValues(initial)
      setFeedback({ type: 'success', message: 'Thank you. Your offer has been recorded.' })
    } catch (error) {
      setFeedback({ type: 'error', message: error.message })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="enquiry-form" onSubmit={submit} noValidate>
      <SelectField
        label="Support request"
        name="support_request"
        value={values.support_request}
        onChange={update}
        options={requests.map((item) => ({ value: item.id, label: item.title }))}
        placeholder="General offer"
      />
      <div className="form-grid">
        <TextField label="Name" name="name" value={values.name} onChange={update} error={errors.name} required maxLength={160} />
        <TextField label="Email" name="email" type="email" value={values.email} onChange={update} error={errors.email} required maxLength={180} />
        <TextField label="Phone" name="phone" type="tel" value={values.phone} onChange={update} maxLength={50} />
      </div>
      <TextAreaField label="What can you offer?" name="message" value={values.message} onChange={update} maxLength={4000} />
      <CheckboxField label="I agree to the privacy policy." name="consent" checked={values.consent} onChange={update} error={errors.consent} />
      <Honeypot value={values.website} onChange={update} />
      <button type="submit" className="button button--primary" disabled={submitting}><Icon name={submitting ? 'clock' : 'help'} /> {submitting ? 'Sending…' : 'Offer support'}</button>
      <Feedback feedback={feedback} />
    </form>
  )
}
