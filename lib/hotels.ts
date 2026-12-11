import type { Hotel, HotelSearchParams, RoomType, RoomGuestConfig, HotelImportantInfo } from './types'
import { ratehawkHeaders, RATEHAWK_ENV } from './ratehawk-env'
import { getResidency } from './residency'

import { BACKEND_URL } from './backend-url'

const ROOM_TEMPLATES: RoomType[] = [
  { room_id: 'std', name: 'Standard Double Room', max_guests: 2, price_per_night: 0, total_price: 0, meal_plan: 'Room only', cancellation: 'Free cancellation until 48h before check-in', beds: '1 double bed' },
  { room_id: 'sup', name: 'Superior Room', max_guests: 3, price_per_night: 0, total_price: 0, meal_plan: 'Breakfast included', cancellation: 'Free cancellation until 72h before check-in', beds: '1 king bed' },
  { room_id: 'dlx', name: 'Deluxe Suite', max_guests: 4, price_per_night: 0, total_price: 0, meal_plan: 'Half board', cancellation: 'Non-refundable', beds: '1 king bed + sofa bed' },
]

const AMENITY_POOLS = [
  ['Free WiFi', 'Pool', 'Spa', 'Restaurant', 'Fitness centre', 'Room service'],
  ['Free WiFi', 'Beach access', 'Pool', 'Air conditioning', 'Parking', 'Bar'],
  ['Free WiFi', 'City centre', 'Breakfast included', 'Air conditioning', 'Concierge'],
  ['Free WiFi', 'Sea view', 'Pool', 'Spa', 'All-inclusive available', 'Kids club'],
  ['Free WiFi', 'Mountain view', 'Restaurant', 'Parking', 'Terrace', 'Garden'],
]

const HOTEL_NAMES_BY_TIER: Record<string, string[]> = {
  luxury: ['Grand Palace Hotel', 'The Royal Residence', 'Bellevue Luxury Suites', 'Imperial Hotel & Spa', 'Crystal Bay Resort'],
  mid: ['Hotel Panorama', 'City Centre Inn', 'Sunset Beach Hotel', 'Mediterranean Hotel', 'Park View Hotel'],
  budget: ['Hostel Central', 'Budget Stay Inn', 'Economy Rooms', 'Backpacker Lodge', 'Simple Suites'],
}

function seededRandom(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function nightsBetween(checkin: string, checkout: string): number {
  return Math.max(1, Math.round((new Date(checkout).getTime() - new Date(checkin).getTime()) / 86400000))
}

function generateHotels(params: HotelSearchParams): Hotel[] {
  const seed = params.destination.length * 1000 + (params.regionId ?? 0)
  const rand = seededRandom(seed)
  const nights = nightsBetween(params.checkin, params.checkout)
  const hotels: Hotel[] = []

  const tiers = ['luxury', 'luxury', 'mid', 'mid', 'mid', 'mid', 'budget', 'budget'] as const
  const count = 8

  for (let i = 0; i < count; i++) {
    const tier = tiers[i]
    const basePrice = tier === 'luxury' ? 150 + Math.floor(rand() * 200)
      : tier === 'mid' ? 60 + Math.floor(rand() * 90)
      : 25 + Math.floor(rand() * 35)

    const stars = tier === 'luxury' ? 5 : tier === 'mid' ? (3 + Math.floor(rand() * 2)) : (2 + Math.floor(rand() * 2))
    const guestRating = tier === 'luxury' ? 8.5 + rand() * 1.5
      : tier === 'mid' ? 7.0 + rand() * 2
      : 6.0 + rand() * 2

    const namePool = HOTEL_NAMES_BY_TIER[tier]
    const name = namePool[i % namePool.length]
    const amenities = AMENITY_POOLS[i % AMENITY_POOLS.length]
    const distance = tier === 'budget' ? 1.5 + rand() * 3 : 0.2 + rand() * 2

    const rooms: RoomType[] = ROOM_TEMPLATES.map((rt, ri) => ({
      ...rt,
      room_id: `${params.destination.slice(0, 3)}-${i}-${rt.room_id}`,
      price_per_night: basePrice + ri * Math.floor(basePrice * 0.3),
      total_price: (basePrice + ri * Math.floor(basePrice * 0.3)) * nights,
    }))

    hotels.push({
      hotel_id: `rh-${params.destination.slice(0, 3)}-${i.toString().padStart(3, '0')}`,
      name: `${name} ${params.destination}`,
      stars,
      guest_rating: Math.round(guestRating * 10) / 10,
      address: `${Math.floor(rand() * 200) + 1} ${params.destination} Avenue`,
      distance_to_center: Math.round(distance * 10) / 10,
      price_per_night: basePrice,
      total_price: basePrice * nights,
      currency: params.currency || 'EUR',
      amenities,
      images: [
        `https://picsum.photos/seed/${params.destination}-${i}-1/800/600`,
        `https://picsum.photos/seed/${params.destination}-${i}-2/800/600`,
        `https://picsum.photos/seed/${params.destination}-${i}-3/800/600`,
      ],
      room_types: rooms,
      cancellation_policy: stars >= 4 ? 'Free cancellation until 48h before check-in' : 'Non-refundable',
      meal_plan: stars >= 4 ? 'Breakfast included' : 'Room only',
      latitude: 40 + rand() * 5,
      longitude: 20 + rand() * 10,
    })
  }

  return hotels
    .filter(h => !params.maxPricePerNight || h.price_per_night <= params.maxPricePerNight)
    .filter(h => !params.minStars || h.stars >= params.minStars)
    .filter(h => !params.maxStars || h.stars <= params.maxStars)
    .sort((a, b) => a.price_per_night - b.price_per_night)
}

// This must only ever query RateHawk's B2C-approved hotel file — a separate,
// limited set Christian maintains for online booking — never the full B2B
// inventory Balkanea staff browse directly in RateHawk's own platform (see
// project memory: balkanea-mobile booking flow, call with Jasmina
// 2026-06-30). The simulated fallback below stands in for that B2C file
// until real sandbox/production RateHawk credentials are available.
export interface SearchOutcome {
  hotels: Hotel[]
  // true = the search itself failed (backend/RateHawk unreachable, e.g. the
  // sandbox's HTTP 522 outages) -- NOT the same as a real zero-result search.
  unavailable: boolean
  // Backend's own explanation when there are no hotels (e.g. "Test mode:
  // only Los Angeles, Paris and Dubai") or the failure reason.
  message?: string
}

export async function searchHotels(params: HotelSearchParams): Promise<Hotel[]> {
  return (await searchHotelsDetailed(params)).hotels
}

export async function searchHotelsDetailed(params: HotelSearchParams): Promise<SearchOutcome> {
  let failMessage: string | undefined
  try {
    const res = await fetch(`${BACKEND_URL}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...ratehawkHeaders() },
      body: JSON.stringify({
        destination: params.destination,
        checkin: params.checkin,
        checkout: params.checkout,
        guests: params.adults + params.children,
        // Guest's residency (lib/residency.ts) -- same value on every pricing call.
        residency: getResidency(),
        max_price_per_night: params.maxPricePerNight,
        // Added 2026-08-27 -- minStars existed on this type but was never
        // actually sent to the real backend (only the simulated fallback
        // above honored it), so a real request for "2 star hotels" against
        // a live sandbox region searched unconstrained and could surface
        // any star rating.
        min_stars: params.minStars,
        max_stars: params.maxStars,
        // Was captured (lib/travel-profile.ts) and shown back to the
        // traveler in conversation, but never actually sent to the
        // backend for filtering until now -- "only hotels with a pool"
        // matched nothing against real amenity data, silently.
        amenity_preferences: params.amenityPreferences,
        // For the 3 sandbox regions (LA/Paris/Dubai), search-hotels.js now
        // requests real RateHawk rates in this currency (EUR/USD direct,
        // MKD/other converted from a real EUR quote) instead of a fake
        // simulated number -- was never sent at all before 2026-08-26, so
        // results always came back USD-quoted regardless of selection.
        currency: params.currency,
        // Real per-room composition (children with ages) when known, so
        // live card prices match the room page and the booking charge
        // (Chat search-hotels sandbox branch, 2026-09-28).
        ...(params.roomsConfig ? { rooms: params.roomsConfig.map(r => ({ adults: r.adults, childAges: r.childAges })) } : {}),
      }),
    })

    if (res.ok) {
      const data = await res.json()
      if (data.success && data.results && data.results.length > 0) {
        // `data.simulated === false` means these results came from RateHawk's
        // real live search (currently only Los Angeles) -- room_types is
        // always null on that path (search-hotels.js never populates it).
        // Marked here so hotel-detail.tsx / room-selection.tsx know to fetch
        // real rates via fetchRealRoomTypes below instead of falling through
        // to the fabricated ROOM_TEMPLATES fallback: fake room names and
        // made-up prices layered onto a real, bookable hotel. Deliberately
        // NOT fetched here for every result in a search -- that's up to 8
        // hotelpage calls on every search just to show cards that don't even
        // display per-room detail, multiplied by every screen that re-searches
        // (RateHawk's own error set includes endpoint_exceeded_limit). Fetch
        // once, lazily, only for the one hotel a guest actually opens.
        return { hotels: mapBackendHotels(data.results, data.simulated, params), unavailable: false }
      }
      // A genuine real search that just found nothing (e.g. the only live
      // RateHawk test hotel doesn't have a room under the requested budget)
      // is not the same as the backend being unreachable -- don't mask it
      // behind fabricated hotels the traveler could never actually book.
      // Callers that want a fallback (e.g. the chat flow retrying without
      // the price cap) see this as a real, empty result and can react to it.
      if (data.success) {
        return { hotels: [], unavailable: false, message: data.message }
      }
      failMessage = data.error
    }
  } catch (e) {
    console.log('Backend search unavailable')
  }

  // Sandbox testing must never show fabricated hotels: a tester would try to
  // book one, and an outage would look like real (fake) availability.
  // Outside sandbox mode the old simulated fallback is unchanged.
  if (RATEHAWK_ENV === 'sandbox') {
    return { hotels: [], unavailable: true, message: failMessage }
  }
  return { hotels: generateHotels(params), unavailable: false }
}

// Shape raw /api/search-hotels results into app Hotels. Shared by
// searchHotelsDetailed() and Nea's search_hotels tool results
// (lib/claude.ts), which come back from the backend in the same raw shape.
export function mapBackendHotels(results: any[], simulated: unknown, params: HotelSearchParams): Hotel[] {
  const isLive = simulated === false

  const mapped = results.map((h: any) => ({
    ...h,
    // Real rating or null -- no default (was a fabricated 8.0).
    guest_rating: h.guest_rating ?? null,
    review_count: h.review_count ?? 0,
    distance_to_center: h.distance_to_center ?? 1.0,
    images: h.images ?? [`https://picsum.photos/seed/${h.hotel_id}/800/600`],
    room_types: h.room_types ?? (isLive ? [] : ROOM_TEMPLATES.map((rt, i) => ({
      ...rt,
      room_id: `${h.hotel_id}-${rt.room_id}`,
      price_per_night: h.price_per_night + i * 20,
      total_price: (h.price_per_night + i * 20) * nightsBetween(params.checkin, params.checkout),
    }))),
    cancellation_policy: h.cancellation_policy ?? 'Contact hotel for cancellation policy',
    meal_plan: h.meal_plan ?? 'Room only',
    latitude: h.latitude ?? 0,
    longitude: h.longitude ?? 0,
    hasLiveRates: isLive,
  }))

  // Traveler asked for a SPECIFIC hotel by name (e.g. "book it again"
  // against a past booking) -- a plain destination search has no way
  // to know that, and the UI labels whatever comes back first as
  // "Nea's top pick" (see app/(tabs)/index.tsx's isTopPick={idx===0}).
  // Move a name match to the front rather than leaving it to
  // whatever the destination search happened to sort first -- this
  // was invisible while Los Angeles only ever returned one hotel
  // (Conrad), and became a real bug once it returned 50 real ones.
  if (params.hotelName) {
    const needle = params.hotelName.trim().toLowerCase()
    const matchIdx = mapped.findIndex((h: Hotel) => h.name.toLowerCase().includes(needle))
    if (matchIdx > 0) {
      const [match] = mapped.splice(matchIdx, 1)
      mapped.unshift(match)
    }
  }

  return mapped
}

export function searchHotelsSync(params: HotelSearchParams): Hotel[] {
  return generateHotels(params)
}

// Real per-room rates for one hotel (hotel.hasLiveRates === true only -- see
// searchHotels above for why this isn't fetched for every search result).
// Called once by whichever screen actually needs to show real rooms for this
// specific hotel -- currently just room-selection.tsx.
//
// `currency` is the traveler's selected display currency -- passed straight
// through to RateHawk when it's EUR or USD (real FX, see Chat/api/
// hotel-rooms.js), otherwise the backend requests EUR as a base. The
// response's `currency` field says which one was ACTUALLY used, since it
// won't always match what was requested -- callers must overwrite
// hotel.currency with this, not assume the request currency was honored.
export async function fetchRealRoomTypes(
  hotelId: string,
  checkin: string,
  checkout: string,
  adults: number,
  currency: string,
  // Real per-room composition (children with ages). When given, RateHawk
  // prices ALL rooms in one rate and each returned room is tagged with
  // priced_for_rooms -- see roomChargeTotal() in lib/rooms-config.ts.
  roomsConfig?: RoomGuestConfig[],
): Promise<{ roomTypes: RoomType[]; currency: string; importantInfo: HotelImportantInfo | null }> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/hotel-rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...ratehawkHeaders() },
      body: JSON.stringify(roomsConfig
        ? { hotel_id: hotelId, checkin, checkout, currency, residency: getResidency(), rooms: roomsConfig.map(r => ({ adults: r.adults, childAges: r.childAges })) }
        : { hotel_id: hotelId, checkin, checkout, adults, children: [], currency, residency: getResidency() }),
    })
    const data = await res.json()
    const roomTypes: RoomType[] = data.success && data.room_types ? data.room_types : []
    return {
      roomTypes: roomsConfig && data.priced_rooms
        ? roomTypes.map(rt => ({ ...rt, priced_for_rooms: data.priced_rooms }))
        : roomTypes,
      currency: data.currency || 'EUR',
      importantInfo: data.important_info || null,
    }
  } catch {
    return { roomTypes: [], currency: 'EUR', importantInfo: null }
  }
}

// Display helper for the real guest rating (null when RateHawk has none).
// Shows "—" rather than any default -- see Hotel.guest_rating in types.ts.
export function formatGuestRating(hotel: Pick<Hotel, 'guest_rating'>): string {
  return hotel.guest_rating != null && hotel.guest_rating > 0 ? hotel.guest_rating.toFixed(1) : '—'
}

// Real RateHawk guest reviews for one hotel (sandbox: Chat
// sandbox.hotel_ratings via search-hotels mode 'hotel_reviews'). Empty
// result = no reviews; errors resolve to null (the page just hides them).
export interface HotelReview {
  id?: number
  review_plus: string | null
  review_minus: string | null
  created: string | null
  rating: number | null
  trip_type?: string | null
}
export interface HotelReviews {
  rating: number | null
  detailed_ratings: Record<string, number | string | null> | null
  reviews: HotelReview[]
  review_count: number
}

export async function fetchHotelReviews(hotelId: string): Promise<HotelReviews | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...ratehawkHeaders() },
      body: JSON.stringify({ mode: 'hotel_reviews', hotel_id: hotelId }),
    })
    const data = await res.json()
    if (!data.success) return null
    return {
      rating: typeof data.rating === 'number' ? data.rating : null,
      detailed_ratings: data.detailed_ratings ?? null,
      reviews: Array.isArray(data.reviews) ? data.reviews : [],
      review_count: data.review_count ?? 0,
    }
  } catch {
    return null
  }
}
