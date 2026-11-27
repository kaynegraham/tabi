export const TIP_CATEGORIES: { value: string; icon: string }[] = [
  { value: 'Just landed', icon: '🛬' },
  { value: 'Money', icon: '💴' },
  { value: 'Food & drink', icon: '🍜' },
  { value: 'Connectivity', icon: '📶' },
  { value: 'Transport', icon: '🚆' },
  { value: 'Etiquette', icon: '🙇' },
  { value: 'Health', icon: '💊' },
  { value: 'Shopping', icon: '🛍️' },
  { value: 'Cars', icon: '🏎️' },
  { value: 'Safety', icon: '🚨' },
  { value: 'Other', icon: '💡' },
]
export const tipIcon = (c: string) => TIP_CATEGORIES.find((x) => x.value === c)?.icon ?? '💡'

// A small starting pack for Japan. Everything here can be edited or deleted.
export const STARTER_TIPS: { title: string; body: string; category: string; link?: string }[] = [
  { category: 'Money', title: 'Supermarkets beat convenience stores on price', body: 'Konbini are handy but pricier. Supermarkets and Don Quijote are cheaper for drinks, snacks and lunch, and many mark food down in the evening.' },
  { category: 'Money', title: 'Carry some cash', body: 'Small restaurants, shrines and some ticket machines are cash only. 7-Eleven and post office ATMs usually take foreign cards.' },
  { category: 'Food & drink', title: 'Use Tabelog for restaurant reviews', body: 'Locals rate places on Tabelog, and its scores are tougher than Google Maps. Around 3.5 and up is very good.', link: 'https://tabelog.com/en/' },
  { category: 'Food & drink', title: 'Ticket machines at ramen shops', body: 'Pay at the machine by the door, then hand the ticket to the staff. Look for the picture buttons if you cannot read the menu.' },
  { category: 'Food & drink', title: 'Anti-hangover kit', body: 'Grab a turmeric or liver drink (like Ukon no Chikara or Hepalyse) from a konbini or pharmacy before drinking, then water, an electrolyte drink and shijimi (clam) miso soup the next day.' },
  { category: 'Connectivity', title: 'Get an eSIM before you fly', body: 'Install one before you land so you have data at the airport. Compare a few providers and check your phone supports eSIM.', link: 'https://www.airalo.com/japan-esim' },
  { category: 'Transport', title: 'Put a Suica or Pasmo on your phone', body: 'If your phone supports it, add one to your wallet and top up there. Otherwise buy a physical card at the airport.' },
  { category: 'Transport', title: 'Know the last train', body: 'Trains stop around midnight and taxis are expensive. Check the last train home when you plan a night out.' },
  { category: 'Transport', title: 'Big bags: forward them', body: 'Takkyubin luggage forwarding from your hotel is cheap and saves you on crowded trains. Large suitcases can need a seat reservation on the Shinkansen, so check the rule.' },
  { category: 'Etiquette', title: 'Quiet on trains', body: 'No phone calls, keep voices low and put your bag on your lap or the rack.' },
  { category: 'Etiquette', title: 'No tipping', body: 'Tipping is not expected and can cause confusion. A thank you is enough.' },
  { category: 'Health', title: 'Pharmacies are great', body: 'Drugstores stock good stomach, cold and blister remedies. Bring a letter for any prescription medicine.' },
  { category: 'Cars', title: 'Daikoku Parking Area etiquette', body: 'Friday and Saturday nights are best. It can close to new cars when full, so have a plan B. No revving or burnouts, and leave the way you found it.' },
  { category: 'Safety', title: 'Emergency numbers', body: 'Police 110. Fire and ambulance 119. The Japan Safe Travel app from the tourism board sends alerts in English.' },
]

// For stepping off an early morning flight into Haneda. Editable like the rest.
export const LANDING_TIPS: { title: string; body: string; category: string; link?: string }[] = [
  { category: 'Just landed', title: 'Immigration first, then bags', body: 'Have Visit Japan Web QR codes (immigration and customs) ready before you land. At 8am the morning wave of international arrivals queues up, so fill them in on the plane or in the first minutes.', link: 'https://www.vjw.digital.go.jp/' },
  { category: 'Just landed', title: 'Get connected at the airport', body: 'Switch on your eSIM or pick up a pocket wifi at the arrivals hall. You need data for maps, train apps and messaging the hotel.' },
  { category: 'Just landed', title: 'Cash from a 7-Eleven or post office ATM', body: 'Take out some yen at the airport ATMs, or a 7-Eleven in the terminal. Many small places are still cash only.' },
  { category: 'Just landed', title: 'Haneda to the city: pick one', body: 'Keikyu line to Shinagawa (fast and cheap), Tokyo Monorail to Hamamatsucho, or an airport limousine bus to your hotel area. Taxi is far dearer. Rush hour is busy at 8 to 9am, so a seat is not guaranteed with big bags.' },
  { category: 'Just landed', title: 'Hotel is too early for check-in', body: 'Check-in is usually mid afternoon. Message the hotel before you land to ask for early check-in, or drop your bags at the front desk and go exploring.' },
  { category: 'Just landed', title: 'Bags: send them ahead', body: 'Haneda has takkyubin counters in the arrivals hall. Send your suitcase to the hotel the same day and travel light on the train.' },
  { category: 'Just landed', title: 'Stay up and get daylight', body: 'Eat breakfast, walk around in the sun and aim to stay awake until about 9pm to beat jet lag. A short nap, not a long one.' },
  { category: 'Just landed', title: 'Breakfast near the station', body: 'Konbini onigiri and coffee will do you fine. Many cafes do a cheap "morning set" until about 11am.' },
]

export const ETIQUETTE_TIPS: { title: string; body: string; category: string; link?: string }[] = [
  { category: 'Etiquette', title: 'Trains are quiet', body: 'Set your phone to silent, no calls, keep your voice low and put your backpack on the floor or in front of you on a busy train.' },
  { category: 'Etiquette', title: 'Onsen rules', body: 'Wash fully at the stools before getting in, tie long hair up, no towel in the water (leave it on your head or the side) and no swimwear. Many places refuse visible tattoos, so check first.' },
  { category: 'Etiquette', title: 'Shrines: bow, wash, bow', body: 'Bow at the torii gate, rinse your hands at the water pavilion, then at the main hall: throw a coin, bow twice, clap twice, pray, bow once. Stay off the centre of the path.' },
  { category: 'Etiquette', title: 'No tipping', body: 'Tipping is not done and can confuse staff. A polite "gochisousama deshita" when leaving a restaurant is the thanks.' },
  { category: 'Etiquette', title: 'Do not eat while walking', body: 'Eat at the stall or shop, or stand beside the vending machine. Street food areas like Nakamise and Nishiki are the exception.' },
  { category: 'Etiquette', title: 'Chopsticks', body: 'Never stick them upright in rice or pass food chopstick to chopstick. Rest them on the holder when you pause.' },
  { category: 'Etiquette', title: 'Shoes off', body: 'Take them off at the genkan step in homes, ryokan and many restaurants. Wear clean socks without holes, and use the slippers provided, but never on tatami.' },
  { category: 'Etiquette', title: 'Take your rubbish with you', body: 'Public bins are rare. Carry a small bag and bin things at konbini or the station.' },
  { category: 'Etiquette', title: 'Photos', body: 'Ask before photographing people, geisha in Gion especially, and respect no photo signs in temples and private lanes.' },
]
