import { Link } from 'react-router-dom'
import { analytics, contactEmail, operatorName, plugins } from '../config'
import Logo from '../components/Logo'

const UPDATED = '19 November 2026'

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-8">
    <h2 className="display text-xl font-semibold">{title}</h2>
    <div className="mt-2 flex flex-col gap-2 text-muted">{children}</div>
  </section>
)

export default function Legal({ kind }: { kind: 'privacy' | 'terms' }) {
  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-5 pb-20 pt-[calc(1rem+env(safe-area-inset-top))]">
      <header className="flex items-center gap-3 py-3">
        <Link to="/" className="flex items-center gap-3">
          <Logo size={34} />
          <span className="display text-xl font-semibold">Tabi</span>
        </Link>
      </header>

      {kind === 'privacy' ? (
        <>
          <h1 className="display mt-6 text-4xl font-semibold">Privacy</h1>
          <p className="mt-1 text-sm text-muted">Last updated {UPDATED}. Plain language, not legal advice.</p>

          <Section title="What Tabi stores">
            <p>Your name and email from sign-in, and what you add to a trip: ideas, days, stays, flights, spending, trip log entries, photos, car spots and packing lists. Trip members can see everything in that trip. Nobody else can.</p>
            <p>Your location is only read on your device when you use a feature that needs it (near me, distance to the next stop, car spotter, photo location). It is saved only when you log a photo or a spot with it.</p>
          </Section>

          <Section title="Where it lives">
            <p>Trip data is stored in Google Firebase (Firestore and sign-in). If full-size photo storage is turned on, photos and videos are stored in Cloudflare R2 object storage. If backups are turned on, encrypted copies of trip data are kept by the person who runs this copy. A copy of your trip is also kept on your own devices so Tabi works offline.</p>
          </Section>

          <Section title="Services Tabi calls for you">
            <p>Wikipedia and Wikimedia (place photos and descriptions), OpenStreetMap-based services (Photon search, OpenFreeMap tiles), Esri (satellite imagery), Open-Meteo (weather and place lookup), Frankfurter (exchange rates){plugins.flights ? ' and AeroDataBox (flight status)' : ''}. These see the place names, coordinates or flight numbers needed for the lookup.</p>
            {plugins.ai && <p>If you use the AI features (snap and translate, receipt scan, Ask Tabi), the photo or the trip details needed for your question are sent to the AI service this site is set up with (for example Google Gemini or Anthropic) to get an answer. Tabi does not use them for anything else, and that service's own terms apply to what it receives.</p>}
            {plugins.google && <p>If you connect Google Calendar or Google Drive, Tabi writes to your own account using Google's narrow permissions, and can only see files and calendars it created.</p>}
          </Section>

          <Section title="What Tabi does not do">
            <p>No ads, no selling or sharing of your data, no tracking across other sites.</p>
          </Section>

          <Section title="Cookies and storage">
            <p>Tabi sets no advertising or analytics cookies. It keeps your sign-in and a copy of your trips in your browser's own storage so the app works offline. Clearing site data removes them.</p>
            {analytics && <p>To see which pages get used, this copy counts page views with Vercel Web Analytics. It uses no cookies and does not identify you, and trip, share and invite codes are removed from addresses before they are counted.</p>}
          </Section>

          <Section title="Who runs this">
            <p>This copy of Tabi is run by {operatorName || 'the person or group who set it up'}. Tabi is open source, so anyone can run their own copy, and whoever runs a copy is responsible for it and for the data in it.</p>
            <p>Tabi is not aimed at children under 13.</p>
          </Section>

          <Section title="Your control">
            <p>You can delete a trip (organiser) or leave a trip from the People page, and delete your account from the trips screen. Deleting removes your sign-in and your profile. Anything other people in a trip added stays with them. Backups made by the site owner may keep older copies for a limited time.</p>
            {contactEmail && (
              <p>Questions or requests: <a className="underline" href={`mailto:${contactEmail}`}>{contactEmail}</a>.</p>
            )}
          </Section>
        </>
      ) : (
        <>
          <h1 className="display mt-6 text-4xl font-semibold">Terms</h1>
          <p className="mt-1 text-sm text-muted">Last updated {UPDATED}.</p>

          <Section title="The deal">
            <p>Tabi is a free trip planner run as a side project. Use it for planning your own trips with people you choose.</p>
          </Section>
          <Section title="Your content">
            <p>What you add is yours. You are responsible for it, and for only adding photos and information you have the right to share with the other people in your trip.</p>
          </Section>
          <Section title="No promises">
            <p>Tabi is provided as is. Train times, opening hours, prices, flight data, translations and AI answers can be wrong or out of date, so check anything that matters (allergies, bookings, last trains) at the source. Do not rely on Tabi in an emergency.</p>
          </Section>
          <Section title="Fair use">
            <p>No abusing the service, scraping it, or using it to store anything unlawful. Accounts that put the service at risk may be removed.</p>
          </Section>
          {contactEmail && (
            <Section title="Contact">
              <p>
                <a className="underline" href={`mailto:${contactEmail}`}>{contactEmail}</a>
              </p>
            </Section>
          )}
        </>
      )}

      <p className="mt-12 text-sm text-muted">
        <Link className="underline" to="/privacy">Privacy</Link> · <Link className="underline" to="/terms">Terms</Link> · <Link className="underline" to="/">Back to Tabi</Link>
      </p>
    </main>
  )
}
