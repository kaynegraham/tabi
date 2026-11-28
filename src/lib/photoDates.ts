// A photo whose date falls outside the trip (a camera set wrongly, an old shot added by mistake) says nothing about the trip,
// so it is shown as unmarked instead of under a date that makes no sense.
export const outOfTrip = (p: { day: string }, trip: { startDate: string; endDate: string }) => p.day < trip.startDate || p.day > trip.endDate

export const unmarked = (p: { day: string; undated?: boolean }, trip: { startDate: string; endDate: string }) => Boolean(p.undated) || outOfTrip(p, trip)
