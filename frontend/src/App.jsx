import { Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import CommunityHub from './pages/CommunityHub'
import Contact from './pages/Contact'
import FieldNoteDetail from './pages/FieldNoteDetail'
import FieldNotes from './pages/FieldNotes'
import Home from './pages/Home'
import HomeVisitDetail from './pages/HomeVisitDetail'
import NotFound from './pages/NotFound'
import StandardPage from './pages/StandardPage'
import Transparency from './pages/Transparency'
import { RequireAuth } from './auth'
import StudioAccount from './studio/StudioAccount'
import StudioAppearance from './studio/StudioAppearance'
import StudioDashboard from './studio/StudioDashboard'
import StudioLayout from './studio/StudioLayout'
import StudioLogin from './studio/StudioLogin'
import StudioLogs from './studio/StudioLogs'
import StudioPagePreview from './studio/StudioPagePreview'
import StudioRecordForm from './studio/StudioRecordForm'
import StudioResourceList from './studio/StudioResourceList'
import StudioUpload from './studio/StudioUpload'
import StudioVisits from './studio/StudioVisits'
import './studio.css'

export default function App() {
  const location = useLocation()
  const isStudio = location.pathname === '/studio' || location.pathname.startsWith('/studio/')

  if (isStudio) {
    return (
      <Routes>
        <Route path="/studio/login" element={<StudioLogin />} />
        <Route path="/studio" element={<RequireAuth><StudioLayout /></RequireAuth>}>
          <Route index element={<StudioDashboard />} />
          <Route path="resources/:resource" element={<StudioResourceList />} />
          <Route path="resources/:resource/new" element={<StudioRecordForm />} />
          <Route path="resources/:resource/:id" element={<StudioRecordForm />} />
          <Route path="preview/:slug" element={<StudioPagePreview />} />
          <Route path="logs" element={<StudioLogs />} />
          <Route path="visits" element={<StudioVisits />} />
          <Route path="upload" element={<StudioUpload />} />
          <Route path="appearance" element={<StudioAppearance />} />
          <Route path="account" element={<StudioAccount />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    )
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/our-story" element={<StandardPage slug="our-story" fallbackTitle="Our Story | 254 Active Love" />} />
        <Route path="/how-we-help" element={<StandardPage slug="how-we-help" fallbackTitle="How We Help | 254 Active Love" />} />
        <Route path="/our-impact" element={<StandardPage slug="our-impact" fallbackTitle="Our Impact | 254 Active Love" />} />
        <Route path="/field-notes" element={<FieldNotes />} />
        <Route path="/field-notes/:slug" element={<FieldNoteDetail />} />
        <Route path="/homes-we-visit/:slug" element={<HomeVisitDetail />} />
        <Route path="/get-involved" element={<StandardPage slug="get-involved" fallbackTitle="Get Involved | 254 Active Love" />} />
        <Route path="/support-us" element={<StandardPage slug="support-us" fallbackTitle="Support Us | 254 Active Love" />} />
        <Route path="/privacy" element={<StandardPage slug="privacy" fallbackTitle="Privacy & Safeguarding | 254 Active Love" />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/community-hub" element={<CommunityHub />} />
        <Route path="/transparency" element={<Transparency />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  )
}
