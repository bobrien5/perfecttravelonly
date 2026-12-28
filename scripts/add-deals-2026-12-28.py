"""Daily Caribbean / Mexico all-inclusive deal DRAFTS - 2026-12-28 batch.

The Hotellook puller returned HTTP 404 for all 17 destinations (token set), so
this batch comes from the booking engines of The Excellence Collection and
Palladium Hotel Group. Every price was loaded at least twice on 2026-12-28 for
2 adults, February 13-20, 2027 (7 nights), all inclusive, USD:
    price          = stay total for the cheapest room, rounded to the dollar
    original_price = the brand's own pre-discount price for the same room and rate

Create only: ids are `drafts.*`, the `create` mutation fails if the id exists,
and the run aborts if any slug, resort or resort name already has a deal.

Usage: python3 scripts/add-deals-2026-12-28.py [--dry-run]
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

STAY = {
    "checkin": "2027-02-13", "checkout": "2027-02-20", "dates": "February 13-20, 2027",
    "travel_dates": "February 13-20, 2027",
    # Neither brand states a booking deadline for these rates, so the deal
    # expires at the check-in date of the stay that was priced.
    "booking_window": "Subject to availability",
    "expires_at": "2027-02-13",
}
EXCELLENCE = {
    **STAY,
    "offer_note": (
        "The discount is the public rate shown to everyone on the booking page. No booking deadline is "
        "stated for it. The resort's early-bird offer page (book by December 31, 2026) covers stays "
        "from August 1, 2027 only, so it does NOT apply here. The lower Excellence Collection Rewards "
        "member price was not used."
    ),
    "terms_copy": (
        "The resort's site showed free cancellation until February 12, 2027 and payment 30 days before "
        "the stay, with airport transfers included for stays of 3 nights or more."
    ),
    "tax_note": "Taxes and fees are included.",
}
PALLADIUM = {
    **STAY,
    "brand": "Palladium", "site": "palladiumhotelgroup.com",
    "offer_note": (
        "The discount is the public rate shown to everyone on the booking page. No booking deadline or "
        "offer terms are stated for it. The lower Palladium Rewards member price was not used."
    ),
}


def excellence_url(site, code):
    return f"https://booking.{site}/en/bookcore/availability/{code}/2027-02-13/2027-02-20/2/0/"


def palladium_url(code):
    return (f"https://bookings.palladiumhotelgroup.com/bookcore/availability/{code}/2027-02-13/"
            f"2027-02-20/2/0/?rrc=1&adults=2&ninos=0")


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
         checkout, dates, travel_dates, booking_window, expires_at, offer_note, terms_copy,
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
            f"to the nearest dollar, as quoted on {site} on December 28, 2026. {tax_note} The "
            f"comparison price is {brand}'s own pre-discount price for the same room and dates. Rates "
            f"change by date and availability, and the price and cancellation terms on our booking "
            f"partner's site may differ. Flights are not included. Confirm the final price and "
            f"cancellation terms before booking."
        ),
        "editorialNotes": (
            f"PRICE BASIS: total for 2 adults, 7 nights, {checkin} to {checkout}. {tax_note} "
            f"SOURCES, all loaded 2026-12-28; price loaded at least twice, same figures each time. "
            f"(1) Price: {quote_url} showed {room}, all inclusive: {quoted}. {pct}% is calculated "
            f"from those totals. (2) Offer: {offer_note} (3) Resort facts: {facts_url}. "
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
        resort_slug="finest-punta-cana",
        slug="finest-punta-cana-7-nights-feb-2027",
        name="Finest Punta Cana",
        room="Junior Suite Garden or Pool View",
        address="Punta Cana 23000, Dominican Republic",
        destination="Punta Cana", destination_slug="punta-cana", country="Dominican Republic",
        region="Punta Cana",
        price=5881, original=11097,
        quoted="US$ 5,881 against US$ 11,097 'price without discount', labeled -47%",
        quote_url=excellence_url("finestresorts.com", "finestpuntacana"),
        facts_url="https://www.finestresorts.com/punta-cana/finest-punta-cana/",
        about=("A modern all-inclusive beach resort in Punta Cana for both families and adults, with a "
               "large main pool and a separate adults-only Excellence Club section."),
        highlights=[
            "7 nights for two in a Junior Suite with a private terrace and in-suite jacuzzi",
            "All-inclusive meal plan",
            "24-hour room service",
            "Airport transfers when booked direct with the resort (3-night minimum)",
            "Beachfront setting with a large main pool",
        ],
        check=("TRANSFERS: listed on the resort's direct rate; confirm whether an Expedia booking gets them."),
        hero="caribbean", brand="Finest Resorts", site="finestresorts.com", **EXCELLENCE,
    ),
    deal(
        resort_slug="excellence-oyster-bay",
        slug="excellence-oyster-bay-7-nights-feb-2027",
        name="Excellence Oyster Bay",
        room="Junior Suite",
        address="Montego Bay, Jamaica",
        destination="Montego Bay", destination_slug="jamaica-montego-bay", country="Jamaica",
        region="Jamaica",
        price=7233, original=12055,
        quoted="US$ 7,233 against US$ 12,055 'price without discount', labeled -40%",
        quote_url=excellence_url("excellenceresorts.com", "excellenceoyster"),
        facts_url="https://www.excellenceresorts.com/montego-bay/excellence-oyster-bay/",
        about=("An adults-only all-inclusive resort on a private peninsula about 30 minutes from Montego "
               "Bay's international airport, surrounded by the sea and mangrove lagoons."),
        highlights=[
            "7 nights for two in a Junior Suite with a private terrace and in-suite jacuzzi",
            "All-inclusive meal plan",
            "Adults only",
            "24-hour room service",
            "Airport transfers when booked direct with the resort (3-night minimum)",
        ],
        check=("TRANSFERS: listed on the resort's direct rate; confirm whether an Expedia booking gets "
               "them. LOCATION: the resort says Montego Bay, our catalog lists the area as Falmouth."),
        hero="beach", adults_only=True, brand="Excellence Resorts", site="excellenceresorts.com",
        **EXCELLENCE,
    ),
    deal(
        resort_slug="grand-palladium-select-costa-mujeres",
        slug="grand-palladium-select-costa-mujeres-7-nights-feb-2027",
        name="Grand Palladium Select Costa Mujeres",
        room="Junior Suite",
        address="Vialidad Paseo Mujeres, 77400 Cancun, Mexico",
        destination="Cancún", destination_slug="cancun", country="Mexico", region="Costa Mujeres",
        price=4107, original=6319,
        quoted=("'Best Rate - Non-Refundable' at US$ 4,107.38 against US$ 6,319.04, labeled -35%. The "
                "'Flexible Rate - Pay Now', free cancellation until 02/02/2027, was US$ 4,471.83 "
                "against US$ 6,879.74 (-35%)"),
        quote_url=palladium_url("costamujeres"),
        facts_url="https://www.palladiumhotelgroup.com/en/hotels/mexico/costamujerescancun/grand-palladium-select-costa-mujeres",
        about=("A family all-inclusive resort in Costa Mujeres, about 30 minutes from Cancún "
               "International Airport, with direct access to a white-sand beach and more than 20 "
               "restaurants and bars."),
        highlights=[
            "7 nights for two in a Junior Suite with a furnished terrace",
            "All-inclusive meal plan",
            "More than 20 restaurants and bars",
            "Kids' club, family pools and nightly entertainment",
            "One free hour per day per room at the Rafa Nadal Tennis Center",
        ],
        terms_copy=("This is Palladium's non-refundable rate, charged in full when you book and with one "
                    "change allowed. A rate with free cancellation until February 2, 2027 was $4,472."),
        tax_note=("Taxes are included except a local environmental fee of 33.94 MXN per person per "
                  "night, paid at the resort."),
        check=("AVAILABILITY: the site said 'LAST ROOM!' on this rate, so recheck it first."),
        hero="pool", **PALLADIUM,
    ),
    deal(
        resort_slug="grand-palladium-jamaica-resort-and-spa",
        slug="grand-palladium-jamaica-7-nights-feb-2027",
        name="Grand Palladium Jamaica Resort & Spa",
        room="Junior Suite",
        address="Point Lucea, Hanover, Jamaica",
        destination="Montego Bay", destination_slug="jamaica-montego-bay", country="Jamaica",
        region="Jamaica",
        price=3355, original=5161,
        quoted=("'Best Rate - Non-Refundable' at US$ 3,354.90 against US$ 5,161.38, labeled -35%. The "
                "'Flexible Rate - Pay Now', free cancellation until 02/02/2027, was US$ 3,492.85 "
                "against US$ 5,373.62 (-35%)"),
        quote_url=palladium_url("gpjamaica"),
        facts_url="https://www.palladiumhotelgroup.com/en/hotels/jamaica/jamaicamontegobay/grand-palladium-jamaica-resort-spa",
        about=("An oceanfront family all-inclusive resort in Point Lucea, about 40 minutes from the "
               "airport, with direct access to a white-sand beach, water parks and one of Jamaica's "
               "largest pools."),
        highlights=[
            "7 nights for two in a Junior Suite with a private furnished terrace",
            "All-inclusive meal plan",
            "Kids' clubs and children's activities",
            "Swimming pools and water parks",
            "Access to facilities at both hotels in the resort",
        ],
        terms_copy=("This is Palladium's non-refundable rate, charged in full when you book and with one "
                    "change allowed. A rate with free cancellation until February 2, 2027 was $3,493."),
        tax_note="Taxes are included except a local room tax (GART) of $4 per room per night, paid at the resort.",
        check="LOCATION: the resort is in Lucea, Hanover, about 40 minutes from the airport, not in Montego Bay itself.",
        hero="palms", **PALLADIUM,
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
    existing = query('*[_type == "deal"]{_id, title, "slug": slug.current, resortSlug, tags}')
    problems = []
    for d in DEALS:
        rs, slug = d["resortSlug"], d["slug"]["current"]
        name = d["title"].split(":")[0].lower()
        if rs not in active:
            problems.append(f"{rs}: not an active catalog resort")
        problems += [
            f"{rs}: already covered by {e['_id']}" for e in existing
            if e.get("slug") == slug or e.get("resortSlug") == rs or f"resort:{rs}" in (e.get("tags") or [])
            or name in (e.get("title") or "").lower()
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
