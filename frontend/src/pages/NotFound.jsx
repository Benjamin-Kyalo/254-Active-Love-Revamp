import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import { useDocumentMeta } from '../meta'

export default function NotFound() {
  useDocumentMeta('Page not found | 254 Active Love')
  return (
    <div className="page-shell">
      <section className="content-section">
        <div className="container container--narrow">
          <p className="kicker"><Icon name="warning" /> 404</p>
          <h1 className="display">This page is not available.</h1>
          <p>The page may have moved or no longer exists. Please return to the home page or use the navigation above.</p>
          <p><Link to="/" className="button button--primary"><Icon name="home" /> Go home</Link></p>
        </div>
      </section>
    </div>
  )
}
