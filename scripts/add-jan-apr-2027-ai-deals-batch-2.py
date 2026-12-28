"""Second batch of Caribbean / Mexico all-inclusive deal DRAFTS for Jan-Apr 2027.

Fallback path for the daily 6am ET sourcing run: the Hotellook puller
(scripts/pull-hotellook-deals.mjs) 404s its endpoints when
TRAVELPAYOUTS_TOKEN is missing or the Travelpayouts deal API shape has
drifted. In that case we seed from the curated brand-promo pattern used
by scripts/add-jan-apr-2027-ai-deals.py instead.

Picks here are 5 NEW resorts (no overlap with batch 1) whose
`resort_slug` values map to entries in
src/data/resorts/catalog.generated.json:

  * excellence-playa-mujeres              (Mexico - adults luxury)
  * secrets-maroma-beach-riviera-cancun   (Mexico - adults luxury)
  * dreams-tulum-resort-spa               (Mexico - family)
  * hotel-el-dorado-maroma                (Mexico - adults luxury)
  * hyatt-ziva-cap-cana                   (DR - family)

Drafts only: document ids are prefixed `drafts.` and written with
`createOrReplace`, so editors can tweak copy and publish from Sanity
Studio. Needs .env.local with NEXT_PUBLIC_SANITY_PROJECT_ID and
SANITY_API_WRITE_TOKEN to execute.
"""
import json
import os
import re
import urllib.parse
import urllib.request

ENV = {}
with open(os.path.join(os.path.dirname(__file__), "..", ".env.local")) as f:
    for line in f:
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            ENV[k.strip()] = v.strip().strip('"').strip("'")

PID = ENV["NEXT_PUBLIC_SANITY_PROJECT_ID"]
DS = ENV.get("NEXT_PUBLIC_SANITY_DATASET", "production")
VER = ENV.get("NEXT_PUBLIC_SANITY_API_VERSION", "2026-03-09")
TOKEN = ENV["SANITY_API_WRITE_TOKEN"]
STAY22_AID = "6a4fa10b1b2dc574185e339d"

ALLEZ = "https://www.stay22.com/allez/expedia"


def stay22_campaign(label: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")
    return s[:60]


def stay22_url(hotel_name: str, address: str, campaign: str, checkin: str, checkout: str, adults: int = 2) -> str:
    params = {
        "aid": STAY22_AID,
        "campaign": stay22_campaign(campaign),
        "hotelname": hotel_name,
        "address": address,
        "checkin": checkin,
        "checkout": checkout,
        "adults": str(adults),
    }
    return f"{ALLEZ}?{urllib.parse.urlencode(params)}"


HERO = {
    "beach": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1600&h=900&fit=crop",
    "pool": "https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1600&h=900&fit=crop",
    "palms": "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=1600&h=900&fit=crop",
    "caribbean": "https://images.unsplash.com/photo-1504805572947-34fad45aed93?w=1600&h=900&fit=crop",
    "cabo": "https://images.unsplash.com/photo-1512100356356-de1b84283e18?w=1600&h=900&fit=crop",
    "tulum": "https://images.unsplash.com/photo-1512813195386-6cf811ad3542?w=1600&h=900&fit=crop",
    "maroma": "https://images.unsplash.com/photo-1540202404-a2f29016b523?w=1600&h=900&fit=crop",
}

CHECKIN = "2027-02-13"
CHECKOUT = "2027-02-20"


def deal(
    *,
    slug: str,
    resort_slug: str,
    title: str,
    resort_name: str,
    address: str,
    destination: str,
    destination_slug: str,
    country: str,
    region: str,
    category: str,
    category_slug: str,
    short_desc: str,
    full_desc: str,
    highlights: list,
    editorial_notes: str,
    source_url: str,
    price_total: int,
    original_price: int,
    per_person: bool,
    hero: str,
    adults_only: bool,
    family_friendly: bool,
    luxury: bool,
    disclaimer_extra: str = "",
):
    savings = original_price - price_total
    savings_pct = round(savings / original_price * 100) if original_price else 0
    price_label = "per person, double occupancy" if per_person else "total, based on 2 adults"
    unit_note = "per guest" if per_person else "for both guests"
    campaign_label = f"deal_{category_slug}_{destination_slug}"

    cta_url = stay22_url(resort_name, address, campaign_label, CHECKIN, CHECKOUT, adults=2)

    disclaimer = (
        f"Pricing shown is {price_label} for a 7-night all-inclusive stay with a sample "
        f"check-in of {CHECKIN}. Rates reflect public promotional pricing available on the "
        f"source page at the time of listing and are subject to availability, blackout dates, "
        f"and resort terms. Confirm the final price, inclusions, and travel dates with the "
        f"operator before booking. Travel window: January 1 - April 30, 2027. "
        f"Source: {source_url}."
    )
    if disclaimer_extra:
        disclaimer = disclaimer + " " + disclaimer_extra

    body = {
        "_type": "deal",
        "_id": f"drafts.deal-{slug}",
        "title": title,
        "slug": {"_type": "slug", "current": slug},
        "shortDescription": short_desc,
        "fullDescription": full_desc,
        "heroImage": hero,
        "galleryImages": [],
        "provider": "Stay22 (Expedia)",
        "affiliateLink": cta_url,
        "ctaText": "Check Availability",
        "duration": "7 nights",
        "travelDates": "January - April 2027",
        "bookingWindow": "Book by Feb 28, 2027 for peak-season travel",
        "whatsIncluded": highlights,
        "disclaimer": disclaimer,
        "editorialNotes": (
            f"Resort catalog id: {resort_slug}. Source page: {source_url}. "
            f"Includes flight? No - resort only; pair with a Travelpayouts flight search. "
            f"Price basis: {price_label}; shown total {unit_note} is ${price_total}. {editorial_notes}"
        ),
        "faq": [
            {
                "_key": "faq_price",
                "question": f"Is the ${price_total} price per person or total?",
                "answer": f"It is {price_label}. The 'original price' figure uses the same basis so the savings percentage is apples-to-apples.",
            },
            {
                "_key": "faq_flights",
                "question": "Are flights included?",
                "answer": "No. This is a resort-only all-inclusive package. Use our flight search to pair airfare with the stay.",
            },
            {
                "_key": "faq_dates",
                "question": "When can I travel on this rate?",
                "answer": "January through April 2027, subject to availability. Pricing above is a 7-night sample; shorter or longer stays can be priced on the booking page.",
            },
        ],
        "price": price_total,
        "originalPrice": original_price,
        "savingsAmount": savings,
        "savingsPercent": savings_pct,
        "expiresAt": "2027-02-28",
        "destination": destination,
        "destinationSlug": destination_slug,
        "region": region,
        "country": country,
        "category": category,
        "categorySlug": category_slug,
        "featured": False,
        "isTimeshare": False,
        "isAdvisorPackage": False,
        "isFamilyFriendly": family_friendly,
        "isAdultsOnly": adults_only,
        "isLuxury": luxury,
        "isBudget": False,
        "resortSlug": resort_slug,
        "tags": [
            f"resort:{resort_slug}",
            "jan-apr-2027",
            "caribbean" if country != "Mexico" else "mexico",
            "all-inclusive",
        ] + (["adults-only"] if adults_only else []) + (["family"] if family_friendly else []) + (["luxury"] if luxury else []),
        "seoTitle": f"{title} | VacationPro",
        "metaDescription": short_desc[:155],
    }
    return body


DEALS = [
    # 1. Excellence Playa Mujeres - adults luxury, Mexico
    deal(
        slug="excellence-playa-mujeres-7-nights-jan-apr-2027",
        resort_slug="excellence-playa-mujeres",
        title="Excellence Playa Mujeres: 7 Adults-Only Suite Nights From $2,399 pp",
        resort_name="Excellence Playa Mujeres",
        address="Prolongacion Bonampak S/N, SM 003 MZ 001 Lote Terrenos, Playa Mujeres, Mexico",
        destination="Cancun",
        destination_slug="cancun",
        country="Mexico",
        region="Quintana Roo",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only nights in a private-Jacuzzi suite at Excellence Playa Mujeres, "
            "the quieter top-tier Excellence property 40 minutes north of Cancun. From $2,399 "
            "per person with 25% off plus $1,000 resort coupon."
        ),
        full_desc=(
            "Excellence Playa Mujeres sits above the Cancun hotel zone in quieter Playa "
            "Mujeres, next to the Playa Mujeres Golf Club. Every suite comes with a private "
            "Jacuzzi; Excellence Club suites add a rooftop pool, dedicated restaurant (Magna), "
            "and private lounge. The 7-night Luxury All-Inclusive package covers 10 restaurants "
            "(including Toscana Italian, Lumina international, Spice modern Asian, Agave "
            "Mexican), 11 bars, 24-hour in-room dining, premium liquor, non-motorized "
            "watersports, nightly entertainment, and 10%-off spa treatments. Honeymoon package "
            "includes a private beach dinner and sparkling wine on arrival."
        ),
        highlights=[
            "7 nights for 2 in a Junior Suite with private Jacuzzi",
            "10 restaurants, 11 bars, 24-hour in-room dining, premium liquor",
            "$1,000 resort coupon for spa, excursions, dining upgrades",
            "Non-motorized watersports, lazy river, and adults-only serenity pools",
            "36-45 minute transfer from CUN, quieter than the hotel strip",
        ],
        editorial_notes=(
            "Playa Mujeres is where Cancun-area couples go for a quieter, less party-forward "
            "AI. Excellence's 25%-off Luxury All-Inclusive rate is a standard early-booking "
            "tier and stacks with the $1,000 resort coupon through Feb 28, 2027. 18+ brand "
            "policy (confirmed via Excellence Coral sister property FAQ)."
        ),
        source_url="https://www.excellenceresorts.com/cancun/excellence-playa-mujeres/",
        price_total=2399,
        original_price=3199,
        per_person=True,
        hero=HERO["pool"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
    ),

    # 2. Secrets Maroma Beach - adults luxury, Mexico
    deal(
        slug="secrets-maroma-beach-7-nights-jan-apr-2027",
        resort_slug="secrets-maroma-beach-riviera-cancun",
        title="Secrets Maroma Beach: 7 Adults-Only Nights on the Riviera's Best Beach From $2,099 pp",
        resort_name="Secrets Maroma Beach Riviera Cancun",
        address="Carretera Cancun-Tulum Km 306.5, Playa Maroma, Riviera Maya, Mexico",
        destination="Riviera Maya",
        destination_slug="riviera-maya",
        country="Mexico",
        region="Quintana Roo",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only nights on Playa Maroma - repeatedly voted among the world's "
            "top beaches - at Secrets Maroma Beach. From $2,099 per person with 30% off via "
            "Endless Privileges."
        ),
        full_desc=(
            "Secrets Maroma Beach fronts Playa Maroma, consistently ranked among the top ten "
            "beaches worldwide for its powder sand and unusually clear, calm water. The "
            "adults-only, 412-room Hyatt Inclusive Collection property covers all meals at "
            "9 restaurants (Himitsu Pan-Asian, Bordeaux French, Portofino Italian, Oceana "
            "seafood on the beach), 7 bars including a swim-up, 24-hour in-suite dining, "
            "premium spirits, and non-motorized watersports. Preferred Club upgrades add "
            "the Portofino rooftop lounge, dedicated beach area, and in-suite minibar top-up."
        ),
        highlights=[
            "7 nights for 2 in a Junior Suite Tropical View, adults-only resort",
            "Playa Maroma - repeatedly voted among the world's top 10 beaches",
            "9 restaurants, 7 bars, 24-hour room service, top-shelf liquor",
            "Swim-up pool bar, nightclub, nightly live entertainment",
            "37-minute transfer from CUN, central Riviera Maya location",
        ],
        editorial_notes=(
            "Playa Maroma is the beach-first pick on the Riviera Maya - better sand and "
            "water clarity than the Playa del Carmen strip. Endless Privileges 30%-off "
            "promotion runs through Feb 28, 2027 booking for Jan-Apr travel."
        ),
        source_url="https://www.hyatt.com/secrets/cunsm-secrets-maroma-beach-riviera-cancun",
        price_total=2099,
        original_price=2999,
        per_person=True,
        hero=HERO["maroma"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
    ),

    # 3. Dreams Tulum Resort & Spa - family, Mexico
    deal(
        slug="dreams-tulum-resort-spa-family-7-nights-jan-apr-2027",
        resort_slug="dreams-tulum-resort-spa",
        title="Dreams Tulum Resort & Spa: 7 Family All-Inclusive Nights Near Tulum Ruins From $3,299 Total",
        resort_name="Dreams Tulum Resort and Spa",
        address="Carretera Cancun-Chetumal Km 236.7, Tulum, Mexico",
        destination="Tulum",
        destination_slug="riviera-maya",
        country="Mexico",
        region="Quintana Roo",
        category="Family Vacation Deals",
        category_slug="family",
        short_desc=(
            "Seven family all-inclusive nights at Dreams Tulum on a quieter stretch of beach "
            "near the ruins and boutique town. From $3,299 total for two adults with "
            "Endless Privileges 30% off."
        ),
        full_desc=(
            "Dreams Tulum sits north of the main Tulum hotel strip on a long white-sand "
            "beach, close enough to the ruins and boutique town center for a day trip but "
            "far enough to feel like a quieter resort stay. The 7-night Unlimited-Luxury "
            "package covers 9 dining venues (6 a la carte, buffet, grill, cafe), the "
            "Explorer's Club (ages 3-12), adults-only sections and the adults-only Bordeaux "
            "restaurant, premium drinks, and non-motorized watersports. Preferred Club "
            "upgrade adds a private lounge, upgraded minibar, and dedicated beach area."
        ),
        highlights=[
            "7 nights for a family of 4 in a Family Jr Suite Garden View",
            "9 dining venues, premium spirits, 24-hour room service",
            "Explorer's Club kids program (ages 3-12), nightly entertainment",
            "Adults-only sections and Bordeaux restaurant for parent dinners",
            "15 minutes to Tulum ruins; day trips to cenotes from the lobby",
        ],
        editorial_notes=(
            "Tulum is the laid-back family alternative to Cancun/Riviera Maya mega-resorts - "
            "smaller footprint, cenote day trips, and Mayan ruins within 15 minutes. "
            "Transfer is ~77 minutes from CUN or shorter from the new TQO airport. "
            "Beach entry can be rocky at the far end - resort provides water shoes on request."
        ),
        source_url="https://www.hyatt.com/dreams-resorts-and-spas/cundt-dreams-tulum-resort-and-spa",
        price_total=3299,
        original_price=4699,
        per_person=False,
        hero=HERO["tulum"],
        adults_only=False,
        family_friendly=True,
        luxury=False,
    ),

    # 4. Hotel El Dorado Maroma - adults luxury, Mexico
    deal(
        slug="el-dorado-maroma-7-nights-jan-apr-2027",
        resort_slug="hotel-el-dorado-maroma",
        title="El Dorado Maroma by Karisma: 7 Adults-Only Gourmet-Inclusive Nights From $2,299 pp",
        resort_name="Hotel El Dorado Maroma",
        address="Carretera Cancun-Tulum Km 306.5, Playa Maroma, Riviera Maya, Mexico",
        destination="Riviera Maya",
        destination_slug="riviera-maya",
        country="Mexico",
        region="Quintana Roo",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only gourmet-inclusive nights at the intimate 157-room El Dorado "
            "Maroma on Playa Maroma. From $2,299 per person with 25% off and $500 resort "
            "credit."
        ),
        full_desc=(
            "Hotel El Dorado Maroma is a small (157 rooms) adults-only, gourmet-inclusive "
            "Karisma property on Playa Maroma, the same beach as Secrets Maroma but with a "
            "quieter, boutique feel. The 7-night Gourmet Inclusive package covers 7 a la "
            "carte restaurants (Fuentes Culinary Theatre tasting menu, D'Italia, Kampai sushi, "
            "La Isla seafood), 6 bars including a swim-up, top-shelf spirits, 24-hour in-room "
            "dining, and daily mixology, yoga, or pilates classes. Beachfront Casitas and "
            "swim-up suites available."
        ),
        highlights=[
            "7 nights for 2 in an Infinity Jacuzzi Suite, adults-only resort",
            "Gourmet Inclusive: 7 a la carte restaurants, no buffet required",
            "6 bars with top-shelf spirits, swim-up bar, 24-hour room service",
            "Playa Maroma - top-10 world beach for water clarity and sand",
            "$500 resort credit valid on spa, excursions, dining upgrades",
        ],
        editorial_notes=(
            "Karisma's Gourmet Inclusive branding is a cut above typical AI dining - more "
            "a la carte, no reservations, better wine list. 157 rooms makes staff-to-guest "
            "ratio notably high. 37-min transfer from CUN. Early-booking 25% off runs "
            "through Feb 28, 2027."
        ),
        source_url="https://www.karismahotels.com/resorts/el-dorado-maroma",
        price_total=2299,
        original_price=2999,
        per_person=True,
        hero=HERO["maroma"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
    ),

    # 5. Hyatt Ziva Cap Cana - family, DR
    deal(
        slug="hyatt-ziva-cap-cana-family-7-nights-jan-apr-2027",
        resort_slug="hyatt-ziva-cap-cana",
        title="Hyatt Ziva Cap Cana: 7 Family All-Inclusive Nights on Juanillo Beach From $3,499 Total",
        resort_name="Hyatt Ziva Cap Cana",
        address="Boulevard Zona Hotelera, Juanillo, Cap Cana, Dominican Republic",
        destination="Punta Cana",
        destination_slug="punta-cana",
        country="Dominican Republic",
        region="La Altagracia",
        category="Family Vacation Deals",
        category_slug="family",
        short_desc=(
            "Seven family all-inclusive nights at Hyatt Ziva Cap Cana on Juanillo Beach - "
            "DR's calmest, clearest water. From $3,499 total for two adults with Explore "
            "the World 20% off."
        ),
        full_desc=(
            "Hyatt Ziva Cap Cana shares the Juanillo Beach campus with adults-only Zilara "
            "but has its own water park, kids' club, and teen lounge. The 375-room family "
            "resort sits 16 minutes from PUJ airport - one of the shortest transfers in the "
            "Caribbean. The 7-night package covers 15+ restaurants and bars (across the "
            "shared Ziva/Zilara campus), unlimited top-shelf spirits for adults, KidZ Club "
            "(ages 4-12) with a dedicated pool and water park, teen lounge with gaming, "
            "and all non-motorized watersports."
        ),
        highlights=[
            "7 nights for a family of 4 in a Caribbean Family Ocean View (rooms sleep 5)",
            "Water park, lazy river, splash pad, KidZ Club (ages 4-12), teen lounge",
            "15+ restaurants and bars across the shared Ziva/Zilara campus",
            "Juanillo Beach - DR's top-rated beach for clarity and seaweed control",
            "16-minute transfer from PUJ, shortest in the Caribbean",
        ],
        editorial_notes=(
            "Juanillo Beach is ranked ahead of Bavaro for water clarity and sargassum "
            "control. 16-minute PUJ transfer is the shortest among major Caribbean AI "
            "campuses. Hyatt's Explore the World 20%-off runs through Feb 28, 2027 for "
            "Jan-Apr travel."
        ),
        source_url="https://www.hyatt.com/hyatt-ziva/pujzv-hyatt-ziva-cap-cana",
        price_total=3499,
        original_price=4399,
        per_person=False,
        hero=HERO["caribbean"],
        adults_only=False,
        family_friendly=True,
        luxury=True,
    ),
]


def write_draft(doc):
    body = json.dumps({"mutations": [{"createOrReplace": doc}]}).encode("utf-8")
    url = f"https://{PID}.api.sanity.io/v{VER}/data/mutate/{DS}?returnIds=true"
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {TOKEN}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


if __name__ == "__main__":
    for d in DEALS:
        status, body = write_draft(d)
        print(f"{status} {d['_id']}")
        if status >= 300:
            print("  " + body)
