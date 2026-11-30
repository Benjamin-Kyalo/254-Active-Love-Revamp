import { useEffect, useState } from 'react'
import { getJSON } from '../api'
import { LoadingState } from './AsyncState'
import Icon from './Icon'

function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function StructuredTeam({ members }) {
  return (
    <>
      <p className="kicker"><Icon name="involvement" /> Our team</p>
      <h2 className="display">The people behind the work.</h2>
      <div className="team-grid">
        {members.map((member) => (
          <article className="team-card" key={member.id}>
            {member.photo_url ? (
              <img src={member.photo_url} alt={member.photo_alt || member.name} loading="lazy" />
            ) : (
              <div className="team-card__placeholder" aria-hidden="true">{initials(member.name)}</div>
            )}
            <div className="team-card__body">
              {member.role && <p className="team-card__role"><span className="badge"><Icon name="user" /> {member.role}</span></p>}
              <h3>{member.name}</h3>
              {member.description && <p>{member.description}</p>}
            </div>
          </article>
        ))}
      </div>
    </>
  )
}

export default function TeamSection({ fallbackHtml }) {
  const [members, setMembers] = useState(null)

  useEffect(() => {
    let active = true
    getJSON('team/')
      .then((data) => { if (active) setMembers(Array.isArray(data) ? data : []) })
      .catch(() => { if (active) setMembers([]) })
    return () => { active = false }
  }, [])

  if (members === null) return <LoadingState label="Loading team…" />

  if (!members.length) {
    return <div className="prose" dangerouslySetInnerHTML={{ __html: fallbackHtml || '' }} />
  }

  return (
    <div className="prose">
      <StructuredTeam members={members} />
    </div>
  )
}
