import { useMemo, useState } from 'react'
import { useTrip } from '../trip'
import { clearPhotoPlaces, keepPhotoPlaces } from '../lib/db'
import { placeIssues } from '../lib/photoPlace'
import Icon from './Icon'
import Sheet from './Sheet'
import type { Photo } from '../types'

// Points out photos whose location cannot be right (a camera with no GPS fix, or thousands of kilometres from the
// rest of the trip) so they can be fixed before they end up on the map or in the recap.
export default function PlaceCheck({ photos }: { photos: Photo[] }) {
  const { trip, ideas } = useTrip()
  const anchors = useMemo(() => ideas.filter((i) => i.lat !== undefined && i.lon !== undefined).map((i) => ({ lat: i.lat!, lon: i.lon! })), [ideas])
  const issues = useMemo(() => placeIssues(photos, anchors), [photos, anchors])
  const [open, setOpen] = useState(false)
  if (!issues.length) return null

  const ids = (list = issues) => list.map((i) => i.photo.id)
  return (
    <>
      <button className="card flex min-h-14 items-center gap-3 border-accent/40 p-3 text-left" onClick={() => setOpen(true)}>
        <Icon name="pin" className="h-5 w-5 shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">
            {issues.length} {issues.length === 1 ? 'photo has a location' : 'photos have locations'} that look wrong
          </span>
          <span className="block text-sm text-muted">Tap to check them before they land on the map.</span>
        </span>
        <Icon name="arrow" className="h-4 w-4 text-muted" />
      </button>
      {open && (
        <Sheet title="Locations to check" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted">Remove a location and the photo stays, just without a place. Keep it if it really was taken there, like a photo from the plane.</p>
            <div className="flex flex-col divide-y divide-line">
              {issues.map(({ photo, kind, km }) => (
                <div key={photo.id} className="flex items-center gap-3 py-3">
                  {photo.thumb ? <img src={photo.thumb} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" /> : <div className="h-14 w-14 shrink-0 rounded-xl bg-surface2" />}
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="font-medium">{kind === 'none' ? 'No real location' : `${km!.toLocaleString()} km from the rest of the trip`}</div>
                    <div className="text-muted">{kind === 'none' ? 'The camera saved 0, 0, which is in the ocean off Ghana.' : 'Probably an old position the phone kept.'}</div>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <button className="btn btn-sm" onClick={() => clearPhotoPlaces(trip.id, [photo.id])}>
                      Remove
                    </button>
                    {kind === 'far' && (
                      <button className="btn btn-sm btn-ghost" onClick={() => keepPhotoPlaces(trip.id, [photo.id])}>
                        Keep
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <button
              className="btn btn-primary min-h-12"
              onClick={() => {
                clearPhotoPlaces(trip.id, ids())
                setOpen(false)
              }}
            >
              Remove all {issues.length} locations
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
