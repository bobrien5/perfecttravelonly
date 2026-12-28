"""Daily Caribbean / Mexico all-inclusive deal DRAFTS - 2026-12-26 batch.

The Hotellook puller returned HTTP 404 for all 17 destinations (token set), so
this batch comes from Karisma's own booking engine. Every price was loaded on
2026-12-26 for 2 adults, 13-20 Feb 2027, all inclusive, USD, taxes included:
    price          = stay total for the cheapest room, Karisma's "Standard Rate"
    original_price = Karisma's higher strike price shown with that rate

Create only: ids are `drafts.*`, the `create` mutation fails if the id exists,
and the run aborts if any slug or resort already has a deal.

Usage: python3 scripts/add-deals-2026-12-26.py [--dry-run]
Reads .env.local, or the file named by VACATIONPRO_ENV_FILE.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ENV = {}
with open(os.environ.get("VACATIONPRO_ENV_FILE") or os.path.join(ROOT, ".env.local")) as f:
    for line in f:
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            ENV[k.strip()] = v.strip().strip('"').strip("'")

PID = ENV["NEXT_PUBLIC_SANITY_PROJECT_ID"]
DS = ENV.get("NEXT_PUBLIC_SANITY_DATASET", "production")
VER = ENV.get("NEXT_PUBLIC_SANITY_API_VERSION", "2026-03-09")
TOKEN = ENV["SANITY_API_WRITE_TOKEN"]
API = f"https://{PID}.api.sanity.io/v{VER}/data"

STAY22_AID = "6a4fa10b1b2dc574185e339d"
CHECKIN, CHECKOUT = "2027-02-13", "2027-02-20"
SITE = "https://www.karismahotels.com/"
# One results page lists every Karisma resort for these dates.
QUOTE_URL = "https://reservations.karismahotels.com/booking/hotels?" + urllib.parse.urlencode({
    "tbCheckInHotelReq": CHECKIN, "tbCheckOutHotelReq": CHECKOUT, "txtHotelPref": "ALL",
    "searchMask": "AA", "theme": "KARISMA", "productCode": "ALL-KAR", "searchType": "brand",
})

# Generic stock, as in the earlier seeders. Replace before publishing.
HERO = {
    "beach": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1600&h=900&fit=crop",
    "pool": "https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1600&h=900&fit=crop",
    "palms": "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=1600&h=900&fit=crop",
    "caribbean": "https://images.unsplash.com/photo-1504805572947-34fad45aed93?w=1600&h=900&fit=crop",
}


def stay22_url(name, address, campaign):
    return "https://www.stay22.com/allez/expedia?" + urllib.parse.urlencode({
        "aid": STAY22_AID,
        "campaign": re.sub(r"[^a-z0-9]+", "_", campaign.lower()).strip("_")[:60],
        "hotelname": name,
        "address": address,
        "checkin": CHECKIN,
        "checkout": CHECKOUT,
        "adults": "2",
    })


def deal(*, resort_slug, slug, name, room, address, destination, destination_slug, country, region,
         price, original, per_night, travel_dates, booking_window, expires_at, offer, offer_note,
         terms_copy, facts_path, about, highlights, hero, adults_only=False):
    savings = original - price
    pct = round(savings / original * 100)
    category, category_slug = (
        ("Adults-Only Resorts", "adults-only") if adults_only else ("Family Vacation Deals", "family")
    )
    short = (f"7 all-inclusive nights for two from ${price:,} total with taxes, {pct}% below "
             f"Karisma's ${original:,} comparison price.")
    return {
        "_type": "deal",
        "_id": f"drafts.deal-{slug}",
        "title": f"{name}: 7 All-Inclusive Nights for Two From ${price:,} Total",
        "slug": {"_type": "slug", "current": slug},
        "resortSlug": resort_slug,
        "shortDescription": short,
        "fullDescription": (
            f"{about} The price is for a {room} for two adults, February 13 to 20, 2027, taxes "
            f"included. {terms_copy} Rates vary by date."
        ),
        "heroImage": HERO[hero],
        "galleryImages": [],
        "provider": "Stay22 (Expedia)",
        "affiliateLink": stay22_url(name, address, f"deal_{category_slug}_{destination_slug}"),
        "ctaText": "Check Availability",
        "duration": "7 nights",
        "travelDates": travel_dates,
        "bookingWindow": booking_window,
        "whatsIncluded": highlights,
        "disclaimer": (
            f"Price is the total for 2 adults in a {room}, 7 nights all-inclusive, February 13-20, "
            f"2027, taxes included, as quoted on karismahotels.com on December 26, 2026. The "
            f"comparison price is the higher figure Karisma showed with that quote. Rates change by "
            f"date and availability, and the price on our booking partner's site may differ. Flights "
            f"are not included. Confirm the final price and cancellation terms before booking."
        ),
        "editorialNotes": (
            f"PRICE BASIS: total for 2 adults for 13-20 Feb 2027, taxes included. "
            f"SOURCES, all loaded 2026-12-26; price loaded at least twice, same figures each time. "
            f"(1) Price: {QUOTE_URL} showed {name} at USD {per_night} per night, USD {price:,} per "
            f"stay, against a strike price of USD {original:,} per stay. Its 'Check Rates' page gave "
            f"the room, {room}, and the same total with taxes. {pct}% is calculated from those two "
            f"totals. (2) Offer: '{offer}'. {offer_note} (3) Resort facts: {SITE}{facts_path}. "
            f"BEFORE PUBLISHING: only Feb 13-20 was priced, so recheck other dates. The CTA goes to "
            f"Expedia via Stay22, whose price was NOT checked and may differ. Replace the stock "
            f"hero image. Resort only, no flight."
        ),
        "faq": [
            {"_key": "faq_price", "question": f"Is ${price:,} per person or total?",
             "answer": "Total for two adults sharing one room for 7 nights, all-inclusive, with taxes."},
            {"_key": "faq_flights", "question": "Are flights included?",
             "answer": "No. This is a resort-only stay."},
            {"_key": "faq_dates", "question": "Is the price the same on other dates?",
             "answer": "Not necessarily. It was quoted for February 13-20, 2027. Other dates will vary."},
        ],
        "price": price,
        "originalPrice": original,
        "savingsAmount": savings,
        "savingsPercent": pct,
        "expiresAt": expires_at,
        "destination": destination,
        "destinationSlug": destination_slug,
        "region": region,
        "country": country,
        "category": category,
        "categorySlug": category_slug,
        "featured": False,
        "isTimeshare": False,
        "isAdvisorPackage": False,
        "isFamilyFriendly": not adults_only,
        "isAdultsOnly": adults_only,
        "isLuxury": False,
        "isBudget": False,
        "tags": [f"resort:{resort_slug}", "jan-apr-2027",
                 "mexico" if country == "Mexico" else "caribbean", "all-inclusive",
                 "adults-only" if adults_only else "family"],
        "seoTitle": f"{name}: 7 Nights From ${price:,} | VacationPro",
        "metaDescription": short[:155],
    }


# Shared by the three resorts on Karisma's "Endless Escapes" offer.
ENDLESS = {
    "travel_dates": "January - April 2027",
    "booking_window": "Book by December 21, 2027",
    "expires_at": CHECKIN,
    "offer": "Standard Rate | Endless Escapes - Up to 65% Off",
    "offer_note": (
        "The rate details say book by December 21, 2027, travel by December 22, 2027, blackout "
        "dates may apply. That deadline is after the Jan-Apr travel window, so expiresAt is set to "
        "the priced check-in date (2027-02-13) instead; this is our cut-off, not Karisma's. "
        "Cancellation: one-night deposit is non-refundable, changes and cancellation up to 30 days "
        "before arrival, balance due 30 days before and then non-refundable."
    ),
    "terms_copy": (
        "Karisma takes a non-refundable deposit of one night, and the balance is due 30 days before "
        "arrival."
    ),
}

DEALS = [
    deal(
        resort_slug="margaritaville-island-reserve-riviera-maya-by-karisma-adults-only",
        slug="margaritaville-island-reserve-riviera-maya-7-nights-jan-apr-2027",
        name="Margaritaville Island Reserve Riviera Maya",
        room="King Paradise Junior Suite",
        address="Puerto Morelos, Quintana Roo 77580, Mexico",
        destination="Riviera Maya", destination_slug="riviera-maya",
        country="Mexico", region="Riviera Maya",
        price=3192, original=7616, per_night="456.00",
        facts_path="margaritaville/margaritaville-island-reserve-riviera-maya",
        about=("An adults-only all-inclusive in Puerto Morelos with a beachfront LandShark Brewery, "
               "4 restaurants and 3 pools."),
        highlights=[
            "7 nights for two in a King Paradise Junior Suite",
            "All meals, specialty snacks and 24-hour room service",
            "Alcoholic and non-alcoholic drinks",
            "Live music from DJs, soloists, duos and full bands",
            "3 pools and 2 pickleball courts on site",
        ],
        hero="caribbean", adults_only=True, **ENDLESS,
    ),
    deal(
        resort_slug="margaritaville-island-reserve-riviera-cancun-by-karisma",
        slug="margaritaville-island-reserve-riviera-cancun-7-nights-jan-apr-2027",
        name="Margaritaville Island Reserve Riviera Cancún",
        room="Paradise Room",
        address="Bahía Petempich, Puerto Morelos 77580, Mexico",
        destination="Riviera Maya", destination_slug="riviera-maya",
        country="Mexico", region="Riviera Maya",
        price=3408, original=7206, per_night="486.86",
        facts_path="margaritaville/margaritaville-island-reserve-riviera-cancun",
        about=("A 146-suite all-inclusive at Bahía Petempich in Puerto Morelos, open to all ages, "
               "with 4 restaurants, 6 bars and 4 pools."),
        highlights=[
            "7 nights for two in a Paradise Room",
            "All meals, specialty snacks and 24-hour room service",
            "Alcoholic and non-alcoholic drinks",
            "Kayaks, paddle boards, snorkeling and other non-motorized water sports",
            "Live music and activities for all ages",
        ],
        hero="pool", **ENDLESS,
    ),
    deal(
        resort_slug="azul-beach-resort-negril-by-karisma",
        slug="azul-beach-resort-negril-7-nights-jan-apr-2027",
        name="Azul Beach Resort Negril",
        room="Premium Ocean View Suite",
        address="Negril, Westmoreland, Jamaica",
        destination="Negril", destination_slug="jamaica-negril",
        country="Jamaica", region="Jamaica",
        price=5365, original=8064, per_night="766.43",
        facts_path="azul-beach-resorts/negril",
        about=("A family-friendly all-inclusive on Negril's Seven Mile Beach with 7 restaurants and "
               "gourmet corners, 7 bars and 7 pools."),
        highlights=[
            "7 nights for two in a Premium Ocean View Suite",
            "All meals, plus alcoholic and non-alcoholic drinks",
            "Splash park and supervised Azulitos Playhouse for ages 4 to 12",
            "Daily activities, shows and live performances",
            "On Seven Mile Beach",
        ],
        hero="beach", **ENDLESS,
    ),
    deal(
        resort_slug="nickelodeon-hotels-and-resorts-riviera-maya-gourmet-all-inclusive-by-karisma",
        slug="nickelodeon-hotels-resorts-riviera-maya-7-nights-jan-feb-2027",
        name="Nickelodeon Hotels & Resorts Riviera Maya",
        room="Swim-Up Oceanfront King Suite",
        address="Riviera Maya, Quintana Roo, Mexico",
        destination="Riviera Maya", destination_slug="riviera-maya",
        country="Mexico", region="Riviera Maya",
        price=8076, original=11574, per_night="1,153.71",
        travel_dates="January - February 2027",
        booking_window="Book by January 17, 2027",
        expires_at="2027-01-17",
        offer="Standard Rate | Kids & Teens Stay Free!",
        offer_note=(
            "The rate details say book by January 17, 2027, travel December 8, 2026 to February 28, "
            "2027, new reservations only. The headline says ages 3-17 stay free and the terms say "
            "'under the age of 17', so confirm the age limit; the copy says only that kids and teens "
            "stay free. The quote was for 2 adults, no children. Cancellation terms for this rate "
            "were not read, so check them."),
        terms_copy=("Kids and teens stay free when sharing a room with adults, up to the room's "
                    "maximum occupancy. Book by January 17, 2027 for travel through February 28, 2027."),
        facts_path="nickelodeon-hotels-resorts/riviera-maya",
        about=("A family all-inclusive with 280 suites, Nickelodeon characters and the six-acre Aqua "
               "Nick water park."),
        highlights=[
            "7 nights for two adults in a Swim-Up Oceanfront King Suite",
            "Kids and teens stay free in the same room, up to its maximum occupancy",
            "Aqua Nick water park access throughout the stay",
            "One character dining experience and one private sliming session per reservation, subject to availability",
            "24-hour in-room dining",
        ],
        hero="palms",
    ),
]


def request(url, payload=None):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {TOKEN}"},
    )
    with urllib.request.urlopen(req) as resp:
        return json.load(resp)


def query(groq):
    return request(f"{API}/query/{DS}?perspective=raw&query={urllib.parse.quote(groq)}")["result"]


def main():
    with open(os.path.join(ROOT, "src", "data", "resorts", "catalog.generated.json")) as f:
        active = {r["id"] for r in json.load(f) if r["status"] == "active"}
    existing = query('*[_type == "deal"]{_id, "slug": slug.current, resortSlug, tags}')
    problems = []
    for d in DEALS:
        rs, slug = d["resortSlug"], d["slug"]["current"]
        if rs not in active:
            problems.append(f"{rs}: not an active catalog resort")
        problems += [
            f"{rs}: already covered by {e['_id']}" for e in existing
            if e.get("slug") == slug or e.get("resortSlug") == rs or f"resort:{rs}" in (e.get("tags") or [])
        ]
    if problems:
        sys.exit("Aborting, nothing written:\n  " + "\n  ".join(problems))

    for d in DEALS:
        print(f"{d['_id']}  ${d['price']} vs ${d['originalPrice']} ({d['savingsPercent']}%)")
    if "--dry-run" in sys.argv:
        print("Dry run, nothing written.")
        return
    try:
        # One transaction: all drafts are created, or none are.
        request(f"{API}/mutate/{DS}", {"mutations": [{"create": d} for d in DEALS]})
    except urllib.error.HTTPError as e:
        sys.exit(f"HTTP {e.code}: {e.read().decode()}")
    print(f"Created {len(DEALS)} drafts.")


if __name__ == "__main__":
    main()
