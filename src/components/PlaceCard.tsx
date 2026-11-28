import { Suspense } from 'react'
import { useTrip } from '../trip'

// The destination's card that shows a place's name and address in the local script, for showing a taxi driver.
export default function PlaceCard(props: { name: string; lat: number; lon: number; onClose: () => void }) {
  const { pack } = useTrip()
  const Card = pack?.placeCard?.Card
  if (!Card) return null
  return (
    <Suspense fallback={null}>
      <Card {...props} />
    </Suspense>
  )
}

export const usePlaceCardLabel = () => useTrip().pack?.placeCard
