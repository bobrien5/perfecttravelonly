"""Daily Caribbean / Mexico all-inclusive deal DRAFTS - 2026-12-27 batch.

The Hotellook puller returned HTTP 404 for all 17 destinations (token set), so
this batch comes from Majestic's and Bahia Principe's own booking engines. Every
price was loaded at least twice on 2026-12-27 for 2 adults, 7 nights, all
inclusive, USD, taxes included:
    price          = stay total for the cheapest room, rounded to the dollar
    original_price = the brand's own pre-discount price for the same room

Create only: ids are `drafts.*`, the `create` mutation fails if the id exists,
and the run aborts if any slug or resort already has a deal.

Usage: python3 scripts/add-deals-2026-12-27.py [--dry-run]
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

# Generic stock, as in the earlier seeders. Replace before publishing.
HERO = {
    "beach": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1600&h=900&fit=crop",
    "pool": "https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1600&h=900&fit=crop",
    "palms": "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=1600&h=900&fit=crop",
    "caribbean": "https://images.unsplash.com/photo-1504805572947-34fad45aed93?w=1600&h=900&fit=crop",
}

MAJESTIC = {
    "brand": "Majestic Resorts", "site": "majestic-resorts.com",
    "checkin": "2027-02-06", "checkout": "2027-02-13", "dates": "February 6-13, 2027",
    "travel_dates": "January 4 - February 15, 2027",
    "booking_window": "Book by January 15, 2027",
    "expires_at": "2027-01-15",
    "offer_url": "https://www.majestic-resorts.com/offers-majestic/winter-vacation-savings",
    "offer_note": (
        "'Winter Is Better in Mexico With Up to 50% Savings': book through January 15, 2027, travel "
        "January 4 to February 15, 2027, at the two Costa Mujeres resorts. It adds a $100 resort "
        "credit for January travel, which does not apply to the dates priced. The separate 5% "
        "Majestic Membership discount was not used."
    ),
    "terms_copy": (
        "Majestic showed free cancellation before January 23, 2027 on this rate, with a choice of a "
        "20% deposit or paying in full. Book by January 15, 2027 for travel through February 15, 2027."
    ),
    "tax_note": "Taxes and tourist tax are included.",
}
BAHIA = {
    "brand": "Bahia Principe", "site": "bahia-principe.com",
    "checkin": "2027-02-13", "checkout": "2027-02-20", "dates": "February 13-20, 2027",
    "travel_dates": "January - April 2027",
    "booking_window": "Book by January 4, 2027",
    "expires_at": "2027-01-04",
    "offer_url": "https://www.bahia-principe.com/en/offers/flash-sale-usa/",
    "offer_note": (
        "'Flash Sale - Ultimate Sun Savings': book December 21, 2026 to January 4, 2027, stay until "
        "December 31, 2027, subject to availability, up to 45% off."
    ),
}


def majestic_url(code):
    return "https://cmspublic.hotetec.com/commonAvailability.meta/?" + urllib.parse.urlencode({
        "bookingEngine": "88", "hotelCode": code, "language": "EN", "dateFrom": "06/02/2027",
        "dateTo": "13/02/2027", "distribution": "ad-2", "currency": "USD",
    })


def bahia_url(code):
    return (f"https://en.book.bahia-principe.com/bookcore/availability/{code}/2027-02-13/2027-02-20/"
            f"2/0/?rrc=1&adults=2&occp=1")


def stay22_url(name, address, campaign, checkin, checkout):
    return "https://www.stay22.com/allez/expedia?" + urllib.parse.urlencode({
        "aid": STAY22_AID,
        "campaign": re.sub(r"[^a-z0-9]+", "_", campaign.lower()).strip("_")[:60],
        "hotelname": name,
        "address": address,
        "checkin": checkin,
        "checkout": checkout,
        "adults": "2",
    })


def deal(*, resort_slug, slug, name, room, address, destination, destination_slug, country, region,
         price, original, quoted, quote_url, facts_url, about, highlights, hero, brand, site, checkin,
         checkout, dates, travel_dates, booking_window, expires_at, offer_url, offer_note, terms_copy,
         tax_note, check="", adults_only=False):
    savings = original - price
    pct = round(savings / original * 100)
    category, category_slug = (
        ("Adults-Only Resorts", "adults-only") if adults_only else ("Family Vacation Deals", "family")
    )
    short = (f"7 all-inclusive nights for two from ${price:,} total with taxes, {pct}% below "
             f"{brand}'s ${original:,} pre-discount price.")
    return {
        "_type": "deal",
        "_id": f"drafts.deal-{slug}",
        "title": f"{name}: 7 All-Inclusive Nights for Two From ${price:,} Total",
        "slug": {"_type": "slug", "current": slug},
        "resortSlug": resort_slug,
        "shortDescription": short,
        "fullDescription": (
            f"{about} The price is for a {room} for two adults, {dates}. {tax_note} {terms_copy} "
            f"Rates vary by date."
        ),
        "heroImage": HERO[hero],
        "galleryImages": [],
        "provider": "Stay22 (Expedia)",
        "affiliateLink": stay22_url(name, address, f"deal_{category_slug}_{destination_slug}",
                                    checkin, checkout),
        "ctaText": "Check Availability",
        "duration": "7 nights",
        "travelDates": travel_dates,
        "bookingWindow": booking_window,
        "whatsIncluded": highlights,
        "disclaimer": (
            f"Price is the total for 2 adults in a {room}, 7 nights all-inclusive, {dates}, rounded "
            f"to the nearest dollar, as quoted on {site} on December 27, 2026. {tax_note} The "
            f"comparison price is {brand}'s own pre-discount price for the same room and dates. Rates "
            f"change by date and availability, and the price and cancellation terms on our booking "
            f"partner's site may differ. Flights are not included. Confirm the final price and "
            f"cancellation terms before booking."
        ),
        "editorialNotes": (
            f"PRICE BASIS: total for 2 adults, 7 nights, {checkin} to {checkout}. {tax_note} "
            f"SOURCES, all loaded 2026-12-27; price loaded at least twice, same figures each time. "
            f"(1) Price: {quote_url} showed {room}, all inclusive: {quoted}. {pct}% is calculated "
            f"from those totals. (2) Offer: {offer_url} {offer_note} (3) Resort facts: {facts_url}. "
            f"BEFORE PUBLISHING: only these dates were priced, so recheck others. The CTA goes to "
            f"Expedia via Stay22, whose price and cancellation terms were NOT checked and may differ. "
            f"Replace the stock hero image. Resort only, no flight. {check}"
        ).strip(),
        "faq": [
            {"_key": "faq_price", "question": f"Is ${price:,} per person or total?",
             "answer": f"Total for two adults sharing one room for 7 nights, all-inclusive. {tax_note}"},
            {"_key": "faq_flights", "question": "Are flights included?",
             "answer": "No. This is a resort-only stay."},
            {"_key": "faq_dates", "question": "Is the price the same on other dates?",
             "answer": f"Not necessarily. It was quoted for {dates}. Other dates will vary."},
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


DEALS = [
    deal(
        resort_slug="majestic-mirage-costa-mujeres-all-suite-resort",
        slug="majestic-mirage-costa-mujeres-7-nights-jan-feb-2027",
        name="Majestic Mirage Costa Mujeres",
        room="Family Club One Bedroom Suite (Outdoor Jacuzzi)",
        address="Carretera Libre 85, Punta Sam - Isla Blanca, Costa Mujeres 77400, Mexico",
        destination="Cancún", destination_slug="cancun", country="Mexico", region="Costa Mujeres",
        price=4253, original=8505,
        quoted="USD 4,252.50 against USD 8,505.00, labeled 50% discount",
        quote_url=majestic_url("53260"),
        facts_url="https://www.majestic-resorts.com/costa-mujeres/resorts/majestic-mirage-costa-mujeres-all-suite-resort",
        about=("An all-suite beachfront resort just north of Cancún with butler service for all guests, "
               "separate sections for adults and families, and an on-site water park."),
        highlights=[
            "7 nights for two in a Family Club One Bedroom Suite with an outdoor jacuzzi",
            "All-inclusive meal plan",
            "Butler service for all guests",
            "On-site water park, Kids Club and Teens Club",
            "Daily activities and evening entertainment",
        ],
        hero="caribbean", **MAJESTIC,
    ),
    deal(
        resort_slug="majestic-elegance-costa-mujeres",
        slug="majestic-elegance-costa-mujeres-7-nights-jan-feb-2027",
        name="Majestic Elegance Costa Mujeres",
        room="Club Junior Suite (Outdoor Jacuzzi, 18+ only)",
        address="Carretera Libre 85, Punta Sam - Isla Blanca, Costa Mujeres 77400, Mexico",
        destination="Cancún", destination_slug="cancun", country="Mexico", region="Costa Mujeres",
        price=3972, original=8566,
        quoted="USD 3,971.77 against USD 8,566.32, labeled 54% discount",
        quote_url=majestic_url("50280"),
        facts_url="https://www.majestic-resorts.com/costa-mujeres/resorts/majestic-elegance-costa-mujeres",
        about=("A beachfront resort about 20 minutes north of Cancún with unlimited restaurant visits "
               "and ocean-view infinity pools. The resort takes families, but the room priced here is "
               "in the adults-only Club section."),
        highlights=[
            "7 nights for two in an adults-only Elegance Club Junior Suite with an outdoor jacuzzi",
            "Unlimited visits to the resort's restaurants",
            "Unlimited premium liquor",
            "Butler service in the Club section",
            "Infinity pools with an ocean view",
        ],
        check=("ROOM: the cheapest room is 18+ only, though the resort takes families. The cheapest room "
               "without an age limit was the Sky View Suite at USD 4,225.34 against USD 8,450.68 (50%). "
               "Decide whether the family category still fits."),
        hero="pool", **MAJESTIC,
    ),
    deal(
        resort_slug="bahia-principe-explore-tulum",
        slug="bahia-principe-explore-tulum-7-nights-jan-apr-2027",
        name="Bahia Principe Explore Tulum",
        room="Junior Suite",
        address="Riviera Maya, Quintana Roo, Mexico",
        destination="Riviera Maya", destination_slug="riviera-maya", country="Mexico",
        region="Riviera Maya",
        price=2432, original=3465,
        quoted=("'Flash Sale | Lowest rate - Non refundable' at USD 2,432 against USD 3,465, labeled "
                "-29.8%. The flexible rate, free cancellation until 02/10/2027, was USD 2,703 (-22%)"),
        quote_url=bahia_url("bpgrandtulum"),
        facts_url="https://www.bahia-principe.com/en/mexico/riviera-maya/resort-tulum/",
        about=("A 24-hour all-inclusive family resort on the Riviera Maya with themed restaurants, "
               "pools, evening shows and a kids' area built around Mayan culture."),
        highlights=[
            "7 nights for two in a Junior Suite",
            "24-hour all-inclusive",
            "Zama Kids Zone for younger children",
            "Pools, sports and themed restaurants",
            "Evening shows and daily entertainment",
        ],
        terms_copy=("This is Bahia Principe's non-refundable rate; a free-cancellation rate was $2,703. "
                    "Book by January 4, 2027."),
        tax_note=("Taxes are included except a local environmental tax of 33.94 MXN per night, paid at "
                  "the resort."),
        hero="palms", **BAHIA,
    ),
    deal(
        resort_slug="bahia-principe-escape-runaway-bay",
        slug="bahia-principe-escape-runaway-bay-7-nights-jan-apr-2027",
        name="Bahia Principe Escape Runaway Bay",
        room="Deluxe Junior Suite",
        address="Runaway Bay, Jamaica",
        destination="Ocho Rios", destination_slug="jamaica-ocho-rios", country="Jamaica",
        region="Jamaica",
        price=3381, original=4582,
        quoted=("'Flash Sale | Lowest rate - Non refundable' at USD 3,381 against USD 4,582, labeled "
                "-26.2%. The flexible rate, free cancellation until 02/10/2027, was USD 3,757 (-18%)"),
        quote_url=bahia_url("bpluxrunbay"),
        facts_url="https://www.bahia-principe.com/en/jamaica/runaway-bay/resort-runaway-bay/",
        about=("An adults-only (18+) beachfront resort in Runaway Bay, Jamaica, in a colonial style, "
               "with a 24-hour all-inclusive plan and live music."),
        highlights=[
            "7 nights for two in a Deluxe Junior Suite",
            "24-hour all-inclusive",
            "Adults only, 18 and over",
            "Beachfront location on Runaway Bay",
            "Live music",
        ],
        terms_copy=("This is Bahia Principe's non-refundable rate; a free-cancellation rate was $3,757. "
                    "Book by January 4, 2027."),
        tax_note="Taxes are included.",
        check=("DESTINATION: Sanity has no Ocho Rios destination document, draft or published; the slug "
               "comes from the resort catalog. Only the non-refundable rate is 20% or more off."),
        hero="beach", adults_only=True, **BAHIA,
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
