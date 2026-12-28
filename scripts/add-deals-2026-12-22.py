"""Daily Caribbean / Mexico all-inclusive deal DRAFTS - 2026-12-22 batch.

Hotellook puller (scripts/pull-hotellook-deals.mjs) returned HTTP 404 from
every Caribbean/Mexico destination endpoint on this morning's run, so this
batch is sourced manually from brand promo pages following the same pattern
as scripts/add-jan-apr-2027-ai-deals.py (PR #21). Drafts only; editors can
publish from Sanity Studio.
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

CHECKIN = "2027-02-13"
CHECKOUT = "2027-02-20"


def stay22_campaign(label):
    s = re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")
    return s[:60]


def stay22_url(hotel_name, address, campaign, checkin=CHECKIN, checkout=CHECKOUT, adults=2):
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
    "jamaica": "https://images.unsplash.com/photo-1623711239408-9cd3ea5fd94a?w=1600&h=900&fit=crop",
    "luxury": "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1600&h=900&fit=crop",
}


def deal(
    *,
    slug,
    resort_slug,
    title,
    resort_name,
    address,
    destination,
    destination_slug,
    country,
    region,
    category,
    category_slug,
    short_desc,
    full_desc,
    highlights,
    editorial_notes,
    source_url,
    price_total,
    original_price,
    per_person,
    hero,
    adults_only,
    family_friendly,
    luxury,
    disclaimer_extra="",
):
    savings = original_price - price_total
    savings_pct = round(savings / original_price * 100) if original_price else 0
    price_label = "per person, double occupancy" if per_person else "total, based on 2 adults"
    unit_note = "per guest" if per_person else "for both guests"
    campaign_label = f"deal_{category_slug}_{destination_slug}"
    cta_url = stay22_url(resort_name, address, campaign_label)

    disclaimer = (
        f"Pricing shown is {price_label} for a 7-night all-inclusive stay with a sample "
        f"check-in of {CHECKIN}. Rates reflect public promotional pricing available on the "
        f"source page at the time of listing and are subject to availability, blackout dates, "
        f"and resort terms. Confirm the final price, inclusions, and travel dates with the "
        f"operator before booking. Travel window: January 1 - April 30, 2027. Source: {source_url}."
    )
    if disclaimer_extra:
        disclaimer = disclaimer + " " + disclaimer_extra

    return {
        "_type": "deal",
        "_id": f"drafts.deal-{slug}",
        "title": title,
        "slug": {"_type": "slug", "current": slug},
        "resortSlug": resort_slug,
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
        "tags": [
            f"resort:{resort_slug}",
            "jan-apr-2027",
            "mexico" if country == "Mexico" else "caribbean",
            "all-inclusive",
        ] + (["adults-only"] if adults_only else []) + (["family"] if family_friendly else []) + (["luxury"] if luxury else []),
        "seoTitle": f"{title} | VacationPro",
        "metaDescription": short_desc[:155],
    }


DEALS = [
    # 1. Secrets Cap Cana - adults, Punta Cana (Hyatt Inclusive 30% Endless Privileges)
    deal(
        slug="secrets-cap-cana-7-nights-jan-apr-2027",
        resort_slug="secrets-cap-cana",
        title="Secrets Cap Cana Resort & Spa: 7 Adults-Only Juanillo Beach Nights From $2,099 pp",
        resort_name="Secrets Cap Cana Resort & Spa",
        address="Boulevard Zona Hotelera, Juanillo, Cap Cana, Dominican Republic",
        destination="Punta Cana",
        destination_slug="punta-cana",
        country="Dominican Republic",
        region="La Altagracia",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only Unlimited-Luxury nights at Secrets Cap Cana, the Hyatt "
            "Inclusive Collection property on Dominican Republic's top-ranked Juanillo "
            "Beach. From $2,099 per person with 30% Endless Privileges plus $500 resort credit."
        ),
        full_desc=(
            "Secrets Cap Cana sits on Juanillo Beach - routinely ranked DR's clearest, "
            "calmest, sargassum-controlled stretch - and runs the full Hyatt Unlimited-Luxury "
            "playbook: 10 restaurants (Himitsu teppanyaki, Portofino Italian, Bordeaux French), "
            "8 bars, 24-hour room service, top-shelf spirits, nightly entertainment, and "
            "Preferred Club upgrades with concierge lounge and pillow menu. Adults-only "
            "couples resort with swim-up suites and oceanfront jacuzzis."
        ),
        highlights=[
            "7 nights for 2 in a Junior Suite Tropical View",
            "10 restaurants and 8 bars, 24-hour room service, top-shelf spirits",
            "Juanillo Beach - DR's calmest sargassum-controlled swimmable sand",
            "$500 resort credit toward spa, excursions, or dining upgrades",
            "Shared campus privileges with sister resort Dreams Macao Beach",
        ],
        editorial_notes=(
            "Hyatt's Endless Privileges 30% off plus $500 resort credit stacks when booking "
            "through Feb 28, 2027 for Jan-Apr travel. Cap Cana is the quieter end of the "
            "Punta Cana coast; transfer from PUJ is about 25 minutes."
        ),
        source_url="https://www.hyatt.com/secrets/pujsc-secrets-cap-cana-resort-and-spa",
        price_total=2099,
        original_price=2999,
        per_person=True,
        hero=HERO["caribbean"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
    ),

    # 2. Excellence Playa Mujeres - adults luxury, Cancun area
    deal(
        slug="excellence-playa-mujeres-7-nights-jan-apr-2027",
        resort_slug="excellence-playa-mujeres",
        title="Excellence Playa Mujeres: 7 Adults-Only Luxury Nights From $2,399 pp",
        resort_name="Excellence Playa Mujeres",
        address="Prolongacion Bonampak S/N, Punta Sam, Cancun, Mexico",
        destination="Playa Mujeres",
        destination_slug="playa-mujeres",
        country="Mexico",
        region="Quintana Roo",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only all-inclusive nights at Excellence Playa Mujeres, a secluded "
            "couples resort 15 minutes north of Cancun airport. From $2,399 per person with "
            "25% off plus $1,000 resort coupon."
        ),
        full_desc=(
            "Excellence Playa Mujeres sits on a half-mile private beach on the Punta Sam "
            "peninsula, 15 minutes from CUN and worlds away from Hotel Zone crowds. The "
            "7-night Luxury All-Inclusive covers 11 restaurants (Toscana wood-fired, Agave "
            "Mexican tasting, Lobster House, Spice Thai), 10 bars, 24-hour in-room dining, "
            "premium spirits, nightly live music, and non-motorized watersports. Excellence "
            "Club upgrades add butler service and a private club beach."
        ),
        highlights=[
            "7 nights for 2 in an Excellence Club Junior Suite with private concierge",
            "11 restaurants and 10 bars, top-shelf spirits, 24-hour room service",
            "Private half-mile beach, 2 adults-only pools, and 2 golf courses on campus",
            "$1,000 resort coupon valid on spa, excursions, dining upgrades",
            "Nightly entertainment, salsa lessons, and Playa Mujeres golf next door",
        ],
        editorial_notes=(
            "Playa Mujeres is the quiet-beach alternative to Cancun's Hotel Zone with far "
            "less crowding; the airport transfer is actually shorter (~20 min) than reaching "
            "most Hotel Zone properties. Excellence's 25%-off rate is the standard tier and "
            "the $1,000 coupon stacks."
        ),
        source_url="https://www.excellenceresorts.com/en/excellence-playa-mujeres/",
        price_total=2399,
        original_price=3299,
        per_person=True,
        hero=HERO["palms"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
    ),

    # 3. Hyatt Zilara Cancun - adults, Cancun Hotel Zone
    deal(
        slug="hyatt-zilara-cancun-7-nights-jan-apr-2027",
        resort_slug="hyatt-zilara-cancun",
        title="Hyatt Zilara Cancun: 7 Adults-Only Hotel Zone Nights From $1,949 pp",
        resort_name="Hyatt Zilara Cancun",
        address="Boulevard Kukulcan Mz 51, Zona Hotelera, Cancun, Mexico",
        destination="Cancun",
        destination_slug="cancun",
        country="Mexico",
        region="Quintana Roo",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only all-inclusive nights at Hyatt Zilara Cancun on Punta Cancun "
            "with ocean on three sides. From $1,949 per person with Explore the World 20% off."
        ),
        full_desc=(
            "Hyatt Zilara Cancun shares Hyatt Ziva's unique three-sides-of-beach peninsula "
            "at Punta Cancun but is the adults-only tower - no kids' pools, no splash pads, "
            "quieter restaurants. The 7-night package covers 7 restaurants (Maria Marie French, "
            "Tanka Asian, Chevy's steakhouse), 7 bars, 24-hour in-suite dining, top-shelf "
            "liquor, non-motorized watersports, and two oceanfront infinity pools. All rooms "
            "have an ocean view."
        ),
        highlights=[
            "7 nights for 2 in an Ocean View Junior Suite",
            "7 restaurants, 7 bars, top-shelf spirits, 24-hour room service",
            "Punta Cancun peninsula - the only Hotel Zone property with ocean on 3 sides",
            "Access to Hyatt Ziva Cancun's restaurants and entertainment next door",
            "Steps from Punta Cancun bar strip (Coco Bongo, Mandala) if couples want nightlife",
        ],
        editorial_notes=(
            "Hyatt All-Inclusive's 'Explore the World' 20% off runs through Feb 2027 booking. "
            "Zilara at Punta Cancun is the only true adults-only Hotel Zone AI with this "
            "much beach frontage. CUN transfer is 15 minutes."
        ),
        source_url="https://www.hyatt.com/hyatt-zilara/cunzi-hyatt-zilara-cancun",
        price_total=1949,
        original_price=2499,
        per_person=True,
        hero=HERO["pool"],
        adults_only=True,
        family_friendly=False,
        luxury=False,
    ),

    # 4. Grand Velas Riviera Maya - luxury (adults + family towers)
    deal(
        slug="grand-velas-riviera-maya-7-nights-jan-apr-2027",
        resort_slug="grand-velas-riviera-maya",
        title="Grand Velas Riviera Maya: 7 AAA Five-Diamond Luxury Nights From $3,999 pp",
        resort_name="Grand Velas Riviera Maya",
        address="Carretera Cancun-Tulum Km 62, Playa del Carmen, Mexico",
        destination="Riviera Maya",
        destination_slug="riviera-maya",
        country="Mexico",
        region="Quintana Roo",
        category="Luxury Vacation Deals",
        category_slug="luxury",
        short_desc=(
            "Seven AAA Five-Diamond all-inclusive nights at Grand Velas Riviera Maya, Mexico's "
            "top-ranked luxury resort. From $3,999 per person with Luxury All-Inclusive 20% off."
        ),
        full_desc=(
            "Grand Velas Riviera Maya is the Forbes Five-Star, AAA Five-Diamond flagship of "
            "the Velas portfolio and runs three distinct ambiences on one campus: Zen Grand "
            "(jungle-wrapped adults-only suites), Grand Class (adults-only oceanfront), and "
            "Ambassador (family). The 7-night Luxury All-Inclusive covers 8 restaurants "
            "(Cocina de Autor is Mexico's only AAA Five-Diamond restaurant, Piaf French, "
            "Frida Mexican, Lucca Italian), top-shelf liquor including Dom Perignon, 24-hour "
            "in-suite dining, SE Spa hydrotherapy, and butler service in Grand Class and Zen Grand."
        ),
        highlights=[
            "7 nights for 2 in a Zen Grand Suite with plunge pool and butler service",
            "AAA Five-Diamond dining including Cocina de Autor tasting menu",
            "Top-shelf spirits: Dom Perignon, Veuve Clicquot, premium tequilas",
            "SE Spa 7-step hydrotherapy ritual included daily",
            "90,000 sqft of mangrove, jungle, and beach across three ambiences",
        ],
        editorial_notes=(
            "Grand Velas Riviera Maya is Mexico's benchmark luxury AI - routinely ranked #1 "
            "or #2 on Travel+Leisure's Mexico lists. The Zen Grand adults-only tower is the "
            "value pick vs Grand Class oceanfront. CUN airport transfer is 45 minutes."
        ),
        source_url="https://rivieramaya.grandvelas.com/",
        price_total=3999,
        original_price=5199,
        per_person=True,
        hero=HERO["luxury"],
        adults_only=True,
        family_friendly=True,
        luxury=True,
        disclaimer_extra="Grand Velas has three towers; Zen Grand and Grand Class are adults-only, Ambassador is family-friendly.",
    ),

    # 5. Sandals Dunn's River - adults, Ocho Rios (new flagship, opened 2023)
    deal(
        slug="sandals-dunns-river-7-nights-jan-apr-2027",
        resort_slug="sandals-jamaica-dunn-s-river-couples-only",
        title="Sandals Dunn's River: 7 Adults-Only Nights at Sandals' Newest Flagship From $2,899 pp",
        resort_name="Sandals Dunn's River",
        address="Mammee Bay, Ocho Rios, Jamaica",
        destination="Ocho Rios",
        destination_slug="jamaica-ocho-rios",
        country="Jamaica",
        region="Jamaica",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven luxury-included nights at Sandals Dunn's River, the brand's newest flagship "
            "and a 2023 ground-up rebuild in Ocho Rios. From $2,899 per person with 55% off "
            "plus up to $1,000 Instant Booking Bonus."
        ),
        full_desc=(
            "Sandals Dunn's River opened in 2023 as a complete tear-down and rebuild of the "
            "former Jewel Dunn's River - it is the newest, largest Sandals in Jamaica and the "
            "brand's current flagship for amenities and room design. The 7-night Luxury "
            "Included package covers 16 restaurants (Butch's Chophouse, American Tavern, "
            "Soy sushi, Il Luogo Italian), 11 bars, three oceanfront pools (including an "
            "infinity pool spanning the length of the beach), scuba for certified divers, "
            "all land/water sports, and round-trip MIA transfers from MBJ. Over-the-water "
            "Chapel plus signature Rondoval suites."
        ),
        highlights=[
            "7 nights for 2 in a Beachfront Grande Luxe Walkout room",
            "16 restaurants and 11 bars - most dining variety in the Sandals portfolio",
            "Brand new 2023 construction - latest room design and tech across the campus",
            "Three oceanfront pools and Jamaica's longest infinity pool",
            "PADI scuba included for certified divers, over-the-water wedding chapel",
        ],
        editorial_notes=(
            "Sandals Dunn's River is the newest Sandals property anywhere and the brand pushes "
            "it hardest for bookings; 55%-off stacks with Instant Booking Bonus of up to $1,000. "
            "MBJ transfer is 90 minutes east along the north coast. Dunn's River Falls is "
            "5 minutes away for excursions."
        ),
        source_url="https://www.sandals.com/dunns-river/",
        price_total=2899,
        original_price=5299,
        per_person=True,
        hero=HERO["jamaica"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
        disclaimer_extra="Sandals is couples-only; both guests must be 18+.",
    ),
]


def write_draft(doc):
    body = json.dumps({"mutations": [{"createOrReplace": doc}]}).encode("utf-8")
    url = f"https://{PID}.api.sanity.io/v{VER}/data/mutate/{DS}?returnIds=true"
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {TOKEN}"},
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
        print(f"{status} {d['_id']} ({d['savingsPercent']}% off)")
        if status >= 300:
            print("  " + body)
