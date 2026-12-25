"""Daily Caribbean / Mexico all-inclusive deal DRAFTS - 2026-12-25 batch.

The Hotellook puller returned HTTP 404 for every destination (token set), so
this batch comes from Iberostar's own site. Every price is a booking-engine
quote loaded on 2026-12-25 for 2 adults, 13-20 Feb 2027, all inclusive, USD:
    price          = "PAY AT THE HOTEL - FLEXIBLE RATE"
    original_price = "Without discounts" on the same rate line

Create only: ids are `drafts.*`, the `create` mutation fails if the id exists,
and the run aborts if any slug or resort already has a deal.

Usage: python3 scripts/add-deals-2026-12-25.py [--dry-run]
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
OFFERS_PAGE = "https://www.iberostar.com/en/offers/"
HOTELS = "https://www.iberostar.com/en/hotels/"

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


def quote_url(hotel_code):
    return "https://booking.iberostar.com/Reservations/Availability?" + urllib.parse.urlencode({
        "adultohab0": 2, "bebehab0": 0, "codiconc": hotel_code, "conccodi": 76,
        "edadpersona0_0": 30, "edadpersona0_1": 30, "fechafin": "20/02/2027",
        "fechaini": "13/02/2027", "idiocodi": 2, "idiomercodi": "en", "monecodi": "USD",
        "ninohab0": 0, "numerohabitaciones": 1, "numeropersonas0": 2, "ok_promo": 0,
        "origen_soporte": "IBE", "search_origin": "hotel",
    })


def deal(*, resort_slug, name, room, address, destination, destination_slug, country, region,
         price, original, prepaid, hotel_code, hotel_path, offer_shown, about, highlights, hero,
         adults_only=False, luxury=False):
    slug = f"{resort_slug}-7-nights-jan-apr-2027"
    savings = original - price
    pct = round(savings / original * 100)
    category, category_slug = (
        ("Adults-Only Resorts", "adults-only") if adults_only else ("Family Vacation Deals", "family")
    )
    source = quote_url(hotel_code)
    short = (f"7 all-inclusive nights for two from ${price:,} total, {pct}% below Iberostar's "
             f"undiscounted ${original:,}, on a free-cancellation rate.")
    return {
        "_type": "deal",
        "_id": f"drafts.deal-{slug}",
        "title": f"{name}: 7 All-Inclusive Nights for Two From ${price:,} Total",
        "slug": {"_type": "slug", "current": slug},
        "resortSlug": resort_slug,
        "shortDescription": short,
        "fullDescription": (
            f"{about} The price is for a {room} for two adults, February 13 to 20, 2027, on "
            f"Iberostar's flexible rate: no advance payment and free cancellation. Iberostar's "
            f"offer covers bookings through January 20, 2027 for stays through May 31, 2027. "
            f"Rates vary by date."
        ),
        "heroImage": HERO[hero],
        "galleryImages": [],
        "provider": "Stay22 (Expedia)",
        "affiliateLink": stay22_url(name, address, f"deal_{category_slug}_{destination_slug}"),
        "ctaText": "Check Availability",
        "duration": "7 nights",
        "travelDates": "January - April 2027",
        "bookingWindow": "Book by January 20, 2027",
        "whatsIncluded": highlights,
        "disclaimer": (
            f"Price is the total for 2 adults in a {room}, 7 nights all-inclusive, February 13-20, "
            f"2027, on the flexible rate, as quoted on iberostar.com on December 25, 2026. The comparison price is the "
            f"'Without discounts' figure shown with that quote. Rates change by date and "
            f"availability, and the price on our booking partner's site may differ. Flights are "
            f"not included. Confirm the final price and cancellation terms before booking."
        ),
        "editorialNotes": (
            f"PRICE BASIS: total for 2 adults for 13-20 Feb 2027 on the flexible rate. "
            f"SOURCES, all loaded 2026-12-25; price loaded twice, same figures both times. (1) Price: {source} showed {name}, {room}, all "
            f"inclusive, 2 adults, 02/13/2027-02/20/2027: 'Without discounts USD {original:,}'; "
            f"'PAY AT THE HOTEL - FLEXIBLE RATE' USD {price:,} (used here); 'MODIFIABLE PREPAID "
            f"RATE', non-refundable, USD {prepaid:,}. {pct}% is calculated from the flexible rate. "
            f"(2) Offer: {offer_shown} (3) Resort facts: {HOTELS}{hotel_path}. "
            f"BEFORE PUBLISHING: only Feb 13-20 was priced, so recheck other dates. The CTA goes to "
            f"Expedia via Stay22, whose price was NOT checked and may differ. Replace the stock "
            f"hero image. Resort only, no flight."
        ),
        "faq": [
            {"_key": "faq_price", "question": f"Is ${price:,} per person or total?",
             "answer": "Total for two adults sharing one room for 7 nights, all-inclusive."},
            {"_key": "faq_flights", "question": "Are flights included?",
             "answer": "No. This is a resort-only stay."},
            {"_key": "faq_dates", "question": "Is the price the same on other dates?",
             "answer": "Not necessarily. It was quoted for February 13-20, 2027. Other dates will vary."},
        ],
        "price": price,
        "originalPrice": original,
        "savingsAmount": savings,
        "savingsPercent": pct,
        "expiresAt": "2027-01-20",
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
        "isLuxury": luxury,
        "isBudget": False,
        "tags": [f"resort:{resort_slug}", "jan-apr-2027",
                 "mexico" if country == "Mexico" else "caribbean", "all-inclusive",
                 "adults-only" if adults_only else "family"] + (["luxury"] if luxury else []),
        "seoTitle": f"{name}: 7 Nights From ${price:,} | VacationPro",
        "metaDescription": short[:155],
    }


def own_offer(offer_id, pct, path):
    return (f"{OFFERS_PAGE} listed this resort at 'UP TO {pct}%', booking until 01/20/2027, stays "
            f"12/09/2026-05/31/2027; same dates in the terms at {HOTELS}{path}?offer={offer_id}.")


DEALS = [
    deal(
        resort_slug="iberostar-selection-riviera-cancun",
        name="Iberostar Selection Riviera Cancún",
        room="Junior Suite Pool View",
        address="Carretera Federal Cancún Km 27.5, Puerto Morelos 77580, Mexico",
        destination="Riviera Maya", destination_slug="riviera-maya",
        country="Mexico", region="Riviera Maya",
        price=2786, original=5065, prepaid=2382, hotel_code=353,
        hotel_path="riviera-maya/iberostar-selection-riviera-cancun/",
        offer_shown=(
            f"{OFFERS_PAGE} listed this resort at 'UP TO 60% OFF + FREE PRIVATE TRANSFERS' with no "
            f"dates. The booking deadline comes from the 'Offers in Riviera Maya' terms at "
            f"{HOTELS}riviera-maya/ (book until 01/20/2027, stays 12/09/2026-05/31/2027), which say "
            f"'selected hotels' without naming them, so confirm it applies here. Transfers were not "
            f"shown on the quote and are left out of the copy."),
        about=("A beachfront all-inclusive about 20 minutes from the airport, near Puerto Morelos, "
               "for couples or families."),
        highlights=[
            "7 nights for two in a Junior Suite Pool View",
            "Breakfast, lunch and dinner buffet",
            "4 a la carte restaurants: Italian, Mexican, Caribbean and Spanish",
            "Water park and Star Camp activities for children",
            "Evening entertainment and live music every day",
        ],
        hero="pool",
    ),
    deal(
        resort_slug="iberostar-selection-coral-cancun",
        name="Iberostar Selection Coral Cancún",
        room="Junior Suite Ocean Front",
        address="Boulevard Kukulcan km. 17, Cancun 77500, Mexico",
        destination="Cancun", destination_slug="cancun",
        country="Mexico", region="Caribbean (Mexico)",
        price=4776, original=6822, prepaid=4083, hotel_code=294,
        hotel_path="cancun/iberostar-selection-coral-cancun/",
        offer_shown=own_offer(5062, 50, "cancun/iberostar-selection-coral-cancun/"),
        about=("An adults-only (18+) beachfront resort set within the Iberostar Selection Cancún "
               "complex, with its own private pool and direct beach access."),
        highlights=[
            "7 nights for two in a Junior Suite Ocean Front",
            "Buffet breakfast and lunch, plus unlimited specialty dinners (reservation required)",
            "24-hour room service and a minibar restocked daily",
            "Access to the facilities and restaurants at Iberostar Selection Cancún",
            "24-hour valet, bellhop and concierge service",
        ],
        hero="caribbean", adults_only=True, luxury=True,
    ),
    deal(
        resort_slug="iberostar-selection-playa-mita",
        name="Iberostar Selection Playa Mita",
        room="Premium Promo Room",
        address="Camino Ingreso a Litibú, Lote 15, Higuera Blanca, Riviera Nayarit 63734, Mexico",
        destination="Puerto Vallarta", destination_slug="puerto-vallarta",
        country="Mexico", region="Pacific Mexico",
        price=3158, original=4858, prepaid=2700, hotel_code=138,
        hotel_path="riviera-nayarit/iberostar-selection-playa-mita/",
        offer_shown=own_offer(6183, 45, "riviera-nayarit/iberostar-selection-playa-mita/"),
        about=("A beachfront all-inclusive in the Punta Mita area of Riviera Nayarit, on Mexico's "
               "Pacific coast, with 5 restaurants and an infinity pool."),
        highlights=[
            "7 nights for two in a Premium Promo Room",
            "Buffet breakfast, lunch and dinner, plus unlimited specialty dinners",
            "One hour a day of non-motorized water sports, including kayaking and snorkeling",
            "Star Camp activities for children",
            "Evening show and live music every day",
        ],
        hero="beach",
    ),
    deal(
        resort_slug="iberostar-waves-cozumel",
        name="Iberostar Waves Cozumel",
        room="Premium Room",
        address="Carretera Costera Sur Km 17.782, Cozumel 77600, Mexico",
        destination="Cozumel", destination_slug="cozumel",
        country="Mexico", region="Caribbean (Mexico)",
        price=3105, original=3881, prepaid=2794, hotel_code=68,
        hotel_path="cozumel/iberostar-waves-cozumel/",
        offer_shown=own_offer(5391, 40, "cozumel/iberostar-waves-cozumel/"),
        about=("A beachfront all-inclusive on Cozumel with bungalow-style rooms, three pools and a "
               "PADI-certified scuba center (dives cost extra)."),
        highlights=[
            "7 nights for two in a Premium Room",
            "Buffet breakfast, lunch and dinner, plus unlimited specialty dinners",
            "One hour a day of non-motorized water sports, including kayaking and snorkeling",
            "Star Camp activities for children",
            "Live show every evening",
        ],
        hero="palms",
    ),
    deal(
        resort_slug="joia-bavaro-by-iberostar",
        name="JOIA Bávaro by Iberostar",
        room="Suite",
        address="Carretera Arena Gorda, Playa Bávaro, Punta Cana 23000, Dominican Republic",
        destination="Punta Cana", destination_slug="punta-cana",
        country="Dominican Republic", region="Caribbean",
        price=7025, original=8781, prepaid=6322, hotel_code=135,
        hotel_path="punta-cana/joia-bavaro-by-iberostar/",
        offer_shown=own_offer(3380, 35, "punta-cana/joia-bavaro-by-iberostar/")
        + " The quote page also showed a free private shuttle ($190 to $0) and a free room upgrade.",
        about=("A luxury adults-only resort on Playa Bávaro with 7 restaurants, butler and concierge "
               "services and three ocean-view pools."),
        highlights=[
            "7 nights for two in a Suite, with a complimentary room upgrade",
            "Private shuttle included",
            "Buffet breakfast, lunch and dinner, plus unlimited specialty dinners",
            "24-hour room service menu and in-room breakfast",
            "Minibar restocked daily",
        ],
        hero="beach", adults_only=True, luxury=True,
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
