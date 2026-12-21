"""Create 10 Caribbean / Mexico all-inclusive deal DRAFTS in Sanity.

Travel window: Jan-Apr 2027. All CTAs route through Stay22 using the same
account / helper as src/lib/monetization/stay22.ts (expedia endpoint, no
expediaId -> hotelname + address fallback). Drafts only -- document ids are
prefixed `drafts.` and written with `createOrReplace`, so editors can tweak
copy and publish from Sanity Studio.

Reference: scripts/add-grand-solmar-deal.py (same shape, same auth).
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


# Hero images: generic beachy stock from Unsplash (free, hot-linkable).
# Editors should replace with licensed resort imagery before publishing.
HERO = {
    "beach": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1600&h=900&fit=crop",
    "pool": "https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1600&h=900&fit=crop",
    "palms": "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=1600&h=900&fit=crop",
    "caribbean": "https://images.unsplash.com/photo-1504805572947-34fad45aed93?w=1600&h=900&fit=crop",
    "cabo": "https://images.unsplash.com/photo-1512100356356-de1b84283e18?w=1600&h=900&fit=crop",
    "aruba": "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=1600&h=900&fit=crop",
    "jamaica": "https://images.unsplash.com/photo-1623711239408-9cd3ea5fd94a?w=1600&h=900&fit=crop",
}

# 7-night stays, 2 adults, representative dates inside Jan-Apr 2027 window.
CHECKIN = "2027-02-13"
CHECKOUT = "2027-02-20"


def deal(
    *,
    slug: str,
    resort_slug: str,  # matches catalog.generated.json id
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
        # Draft id: Sanity treats docs with `drafts.` prefix as unpublished.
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
    # 1. Sandals Montego Bay - couples, Jamaica
    deal(
        slug="sandals-montego-bay-7-nights-jan-apr-2027",
        resort_slug="sandals-jamaica-montego-bay-couples-only",
        title="Sandals Montego Bay: 7 Luxury All-Inclusive Nights for Two From $2,799 pp",
        resort_name="Sandals Montego Bay",
        address="Kent Avenue, Montego Bay, Jamaica",
        destination="Montego Bay",
        destination_slug="jamaica-montego-bay",
        country="Jamaica",
        region="Jamaica",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven luxury-included nights for two at Sandals' flagship Montego Bay property, "
            "steps off Jamaica's only private white-sand beach reserved for couples. From "
            "$2,799 per person with 55% off plus an Instant Booking Bonus."
        ),
        full_desc=(
            "Sandals Montego Bay is the original Sandals resort - an adults-only, couples-only "
            "retreat on Jamaica's only private beach reserved just for guests. The 7-night "
            "Luxury Included package covers every meal at 10 restaurants (including the "
            "overwater Latitudes), unlimited premium spirits at 9 bars (Beach Bar, Cricketers "
            "Pub, overwater bar), land and water sports (scuba included for certified divers), "
            "butler service in top room categories, round-trip airport transfers from MBJ, and "
            "all gratuities, Wi-Fi, and taxes. Sample pricing reflects Sandals' public 'Save up "
            "to 55%' promotion plus up to $1,000 Instant Booking Bonus for Jan-Apr 2027 travel."
        ),
        highlights=[
            "7 nights for 2 in a Luxury Included ocean-view room",
            "Unlimited gourmet dining at 10 restaurants + 24-hour room service",
            "Unlimited premium spirits and specialty cocktails at 9 bars",
            "PADI-certified scuba diving included for certified divers",
            "Round-trip airport transfers, all taxes, tips, and Wi-Fi",
        ],
        editorial_notes=(
            "Sandals runs this promotion as its standard 'Save Up To 55%' structure "
            "year-round; the Instant Booking Bonus stacks on top for stays Jan-Apr. "
            "Price shown is a median of recent published rates for a Luxury Caribbean Beachfront "
            "room; higher categories (Rondoval, Over-the-Water) carry a premium."
        ),
        source_url="https://www.sandals.com/montego-bay/",
        price_total=2799,
        original_price=5099,
        per_person=True,
        hero=HERO["jamaica"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
        disclaimer_extra="Sandals is couples-only; both guests must be 18+.",
    ),

    # 2. Hyatt Ziva Cancun - family, Mexico
    deal(
        slug="hyatt-ziva-cancun-family-7-nights-jan-apr-2027",
        resort_slug="hyatt-ziva-cancun",
        title="Hyatt Ziva Cancun: 7 Family All-Inclusive Nights From $3,199 Total",
        resort_name="Hyatt Ziva Cancun",
        address="Boulevard Kukulcan Mz 51 Lote 7, Punta Cancun, Cancun, Mexico",
        destination="Cancun",
        destination_slug="cancun",
        country="Mexico",
        region="Quintana Roo",
        category="Family Vacation Deals",
        category_slug="family",
        short_desc=(
            "Seven family all-inclusive nights at Hyatt Ziva Cancun, the peninsula resort "
            "with three sides of beach, a kids' water park, and teen club. From $3,199 total "
            "for two adults with Explore the World 20% off."
        ),
        full_desc=(
            "Hyatt Ziva Cancun sits on its own peninsula at Punta Cancun with ocean on three "
            "sides - something no other Cancun hotel offers. The 7-night all-inclusive covers "
            "all meals at 15+ restaurants and bars (Tradewinds buffet, El Mercado market, "
            "Habaneros sushi and teppanyaki, Casa Mio Italian, Choza steakhouse), unlimited "
            "top-shelf spirits, KidZ Club (ages 4-12) with its own pool and water slides, "
            "teen lounge with gaming, and all land sports, non-motorized watersports, and "
            "nightly entertainment. Family-sized rooms sleep up to five with bunk beds."
        ),
        highlights=[
            "7 nights for a family of 4 in a Caribbean Family Oceanview Room (bunks)",
            "15+ restaurants and bars, all meals and premium drinks included",
            "KidZ Club with slides, splash pad, and supervised programming (ages 4-12)",
            "Teen lounge, three oceanfront pools, and daily beach activities",
            "Non-motorized watersports (kayaks, paddleboards, snorkel gear)",
        ],
        editorial_notes=(
            "Hyatt All-Inclusive's 'Explore the World' offer runs 20% off through 2027 when "
            "booked by the end of February. Price is based on 2 adults + 2 children (ages 6, "
            "10) in a single family oceanview room; airfare into CUN not included."
        ),
        source_url="https://www.hyatt.com/hyatt-all-inclusive/cunzc-hyatt-ziva-cancun",
        price_total=3199,
        original_price=3999,
        per_person=False,
        hero=HERO["beach"],
        adults_only=False,
        family_friendly=True,
        luxury=False,
    ),

    # 3. Hyatt Zilara Cap Cana - adults, Punta Cana
    deal(
        slug="hyatt-zilara-cap-cana-7-nights-jan-apr-2027",
        resort_slug="hyatt-zilara-cap-cana",
        title="Hyatt Zilara Cap Cana: 7 Adults-Only Nights in Punta Cana From $1,899 pp",
        resort_name="Hyatt Zilara Cap Cana",
        address="Boulevard Zona Hotelera, Juanillo, Cap Cana, Dominican Republic",
        destination="Punta Cana",
        destination_slug="punta-cana",
        country="Dominican Republic",
        region="La Altagracia",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only all-inclusive nights at Hyatt Zilara Cap Cana, the quieter "
            "end of the Punta Cana coast on Juanillo Beach. From $1,899 per person with "
            "20% off via Explore the World."
        ),
        full_desc=(
            "Hyatt Zilara Cap Cana shares a beach with Hyatt Ziva but keeps its own "
            "adults-only pools, restaurants, and lobby, so you get the quiet without losing "
            "access to the full campus. The 7-night package covers 10+ restaurants (including "
            "sushi at Miura and oceanfront dinner at Calma), unlimited premium spirits at 7 "
            "bars, 24-hour room service, non-motorized watersports on Juanillo Beach (often "
            "ranked DR's top beach), and daily yoga, pilates, and spin classes."
        ),
        highlights=[
            "7 nights for 2 in a Swim-Up Oceanfront Junior Suite",
            "10+ restaurants, 7 bars, all meals and top-shelf spirits included",
            "Juanillo Beach - calm swimmable turquoise water, no seaweed issues",
            "Adults-only pools, serenity garden, and nightclub",
            "Access to the Ziva campus for dining variety and expanded entertainment",
        ],
        editorial_notes=(
            "Juanillo Beach in Cap Cana is consistently ranked ahead of the Bavaro strip for "
            "water clarity and sargassum control. Pair with a Punta Cana (PUJ) flight - the "
            "resort is about 20 minutes south of the airport."
        ),
        source_url="https://www.hyatt.com/hyatt-zilara/pujzl-hyatt-zilara-cap-cana",
        price_total=1899,
        original_price=2499,
        per_person=True,
        hero=HERO["caribbean"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
    ),

    # 4. Riu Palace Antillas - adults, Aruba
    deal(
        slug="riu-palace-antillas-aruba-7-nights-jan-apr-2027",
        resort_slug="riu-palace-antillas",
        title="Riu Palace Antillas Aruba: 7 Adults-Only Palm Beach Nights From $1,649 pp",
        resort_name="Riu Palace Antillas",
        address="J.E. Irausquin Boulevard 81, Palm Beach, Aruba",
        destination="Aruba",
        destination_slug="aruba",
        country="Aruba",
        region="Palm Beach",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "A rare all-inclusive on Aruba's low-crowd Palm Beach strip: seven adults-only "
            "nights at Riu Palace Antillas from $1,649 per person with 20% early-booking "
            "savings."
        ),
        full_desc=(
            "Aruba is one of the few top Caribbean islands with almost no all-inclusive "
            "inventory - Riu Palace Antillas is the exception, and the 482-room adults-only "
            "property sits directly on Palm Beach (ranked among the Caribbean's calmest "
            "swimmable beaches). The 24-hour all-inclusive covers 5 restaurants, swim-up pool "
            "bar, premium drinks, and nightly entertainment. Across the walkway at Riu Palace "
            "Aruba you can borrow restaurants, pools, and the water sports hut."
        ),
        highlights=[
            "7 nights for 2 in an Oceanview Junior Suite",
            "24-hour all-inclusive: 5 restaurants, swim-up pool bar, premium liquor",
            "Palm Beach - no currents, no seaweed, trade winds keep temps moderate",
            "Shared restaurant/bar privileges with Riu Palace Aruba next door",
            "Aruba sits outside the hurricane belt - weather is reliably perfect",
        ],
        editorial_notes=(
            "Aruba's lack of all-inclusive supply makes this one of the better values in the "
            "southern Caribbean for Jan-Apr; the dry trade-wind climate and reliable turquoise "
            "water justify the premium over DR / Jamaica. AUA airport is a 10-minute transfer."
        ),
        source_url="https://www.riu.com/en/hotel/aruba/palmbeach/hotel-riu-palace-antillas",
        price_total=1649,
        original_price=2099,
        per_person=True,
        hero=HERO["aruba"],
        adults_only=True,
        family_friendly=False,
        luxury=False,
    ),

    # 5. Le Blanc Los Cabos - luxury adults, Cabo
    deal(
        slug="le-blanc-los-cabos-luxury-7-nights-jan-apr-2027",
        resort_slug="le-blanc-spa-resort-los-cabos-adults-only-all-inclusive",
        title="Le Blanc Spa Resort Los Cabos: 7 Luxury Adults-Only Nights From $3,599 pp",
        resort_name="Le Blanc Spa Resort Los Cabos",
        address="Carretera Transpeninsular Km 10, Cabo San Lucas, Mexico",
        destination="Cabo San Lucas",
        destination_slug="cabo-san-lucas",
        country="Mexico",
        region="Baja California Sur",
        category="Luxury Vacation Deals",
        category_slug="luxury",
        short_desc=(
            "The best-regarded luxury all-inclusive in Los Cabos: seven adults-only nights at "
            "Le Blanc with butler service, Le Blanc Spa, and $1,500 resort credit. From $3,599 "
            "per person."
        ),
        full_desc=(
            "Le Blanc Spa Resort Los Cabos is the top-rated all-inclusive in Baja and consistently "
            "ranks on luxury travel magazines' top-ten Mexico lists. The 7-night Platinum "
            "package covers butler service for every room, 7 a la carte restaurants (Lumiere "
            "French tasting menu, Blanc International fusion, Sakura kaiseki), top-shelf and "
            "premium spirits (Dom Perignon, Grey Goose, Herradura Reserva), 24-hour in-suite "
            "dining, private daybeds on the beach, nightly turndown, and a $1,500 resort "
            "credit (good at the spa, excursions, in-room dining upgrades)."
        ),
        highlights=[
            "7 nights for 2 in a Royale Honeymoon Oceanview Suite with butler service",
            "Top-shelf liquor including Dom Perignon, Grey Goose, Herradura Reserva",
            "7 a la carte restaurants, no reservations required, 24-hour room service",
            "$1,500 resort credit for spa, excursions, or in-room dining",
            "Le Blanc Spa with hydrotherapy ritual, rainforest showers, ice rooms",
        ],
        editorial_notes=(
            "Le Blanc is positioned above Grand Velas on Baja's luxury AI ladder for service "
            "but a shade behind on food. The resort fronts Medano Beach which is NOT swimmable "
            "- undertow is strong - but all pools face the Sea of Cortes so guests rarely "
            "notice. Pair with SJD airport (not LTO)."
        ),
        source_url="https://www.leblancsparesorts.com/los-cabos",
        price_total=3599,
        original_price=4799,
        per_person=True,
        hero=HERO["cabo"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
    ),

    # 6. Secrets The Vine Cancun - adults
    deal(
        slug="secrets-the-vine-cancun-7-nights-jan-apr-2027",
        resort_slug="secrets-the-vine-cancun",
        title="Secrets The Vine Cancun: 7 Adults-Only Wine-Themed Nights From $1,999 pp",
        resort_name="Secrets The Vine Cancun",
        address="Boulevard Kukulcan Km 14.5, Zona Hotelera, Cancun, Mexico",
        destination="Cancun",
        destination_slug="cancun",
        country="Mexico",
        region="Quintana Roo",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only all-inclusive nights at Secrets The Vine, the wine-focused "
            "Hyatt Inclusive Collection property on Cancun's turquoise Playa Marlin. "
            "From $1,999 per person with Endless Privileges 30% off."
        ),
        full_desc=(
            "Secrets The Vine Cancun rebuilt itself around a wine program after joining Hyatt's "
            "Inclusive Collection - there is a full oenology center, a sommelier-led wine cellar "
            "dinner at Bordeaux, and over 160 bottles on the Unlimited-Luxury pour list. The "
            "7-night package covers all meals at 8 restaurants, 7 bars, 24-hour in-suite "
            "dining, premium drinks, non-motorized watersports, and a $200 spa credit."
        ),
        highlights=[
            "7 adults-only nights in an Ocean View Suite, premium category",
            "8 restaurants and 7 bars with top-shelf spirits included",
            "Wine cellar dining experience at Bordeaux with wine pairings",
            "Playa Marlin - Cancun's calmest swimmable stretch of beach",
            "$200 spa credit at the Secrets Spa by Pevonia",
        ],
        editorial_notes=(
            "Secrets The Vine sits on the quieter central stretch of the Hotel Zone - closer "
            "to La Isla mall and the bus into downtown than the Punta Cancun bar strip. "
            "Endless Privileges 30%-off promotion runs through Feb 28, 2027 booking."
        ),
        source_url="https://www.hyatt.com/secrets/cunve-secrets-the-vine-cancun",
        price_total=1999,
        original_price=2899,
        per_person=True,
        hero=HERO["pool"],
        adults_only=True,
        family_friendly=False,
        luxury=False,
    ),

    # 7. Excellence Punta Cana - adults luxury
    deal(
        slug="excellence-punta-cana-7-nights-jan-apr-2027",
        resort_slug="excellence-punta-cana",
        title="Excellence Punta Cana: 7 Adults-Only Uvero Alto Nights From $2,199 pp",
        resort_name="Excellence Punta Cana",
        address="Playa Uvero Alto, Punta Cana, Dominican Republic",
        destination="Punta Cana",
        destination_slug="punta-cana",
        country="Dominican Republic",
        region="La Altagracia",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only all-inclusive nights at Excellence Punta Cana on empty Uvero "
            "Alto beach. From $2,199 per person with 25% off plus $1,000 resort coupon."
        ),
        full_desc=(
            "Excellence Punta Cana sits 45 minutes north of the Bavaro crowds on nearly empty "
            "Uvero Alto beach. The adults-only, couples-focused resort runs 10 restaurants "
            "(including the off-menu wine room at Agave and Chez Isabelle French), 11 bars, "
            "24-hour in-room dining, premium liquor, nightly live music, and non-motorized "
            "watersports. Honeymoon package extras include a private beach dinner, sparkling "
            "wine on arrival, and late check-out."
        ),
        highlights=[
            "7 nights in an Excellence Club Junior Suite with private concierge",
            "10 restaurants and 11 bars, 24-hour room service, top-shelf liquor",
            "Uvero Alto beach is nearly empty compared to Bavaro/Cap Cana",
            "$1,000 resort coupon valid on spa, excursions, dining upgrades",
            "Nightly live music, salsa lessons, and non-motorized watersports",
        ],
        editorial_notes=(
            "Uvero Alto is the quiet-beach alternative to Punta Cana's crowded strips. Transfer "
            "from PUJ is longer (~70 min) but the beach justifies it for couples who want "
            "privacy. Excellence's 25%-off Luxury All-Inclusive rate is the standard "
            "early-booking tier."
        ),
        source_url="https://www.excellenceresorts.com/en/excellence-punta-cana/",
        price_total=2199,
        original_price=3099,
        per_person=True,
        hero=HERO["palms"],
        adults_only=True,
        family_friendly=False,
        luxury=True,
    ),

    # 8. Dreams Royal Beach Punta Cana - family
    deal(
        slug="dreams-royal-beach-punta-cana-7-nights-jan-apr-2027",
        resort_slug="dreams-royal-beach-punta-cana",
        title="Dreams Royal Beach Punta Cana: 7 Family All-Inclusive Nights From $2,999 Total",
        resort_name="Dreams Royal Beach Punta Cana",
        address="Playa Bavaro, Punta Cana, Dominican Republic",
        destination="Punta Cana",
        destination_slug="punta-cana",
        country="Dominican Republic",
        region="La Altagracia",
        category="Family Vacation Deals",
        category_slug="family",
        short_desc=(
            "Seven family all-inclusive nights at Dreams Royal Beach on Bavaro, with the new "
            "Dreams Explorer's Club and water park. From $2,999 total for two adults with "
            "Endless Privileges 30% off."
        ),
        full_desc=(
            "Dreams Royal Beach sits on the center of Bavaro beach with a protected swimming "
            "area the family-focused brand is known for. The 7-night family all-inclusive "
            "covers 10 restaurants (including Oceana seafood over the water), the Explorer's "
            "Club kids program (ages 3-12), the Core Zone teen club, water park, all meals, "
            "premium spirits for parents, and nanny/babysitting at an extra fee. Family "
            "suites sleep up to 5 with bunk beds."
        ),
        highlights=[
            "7 nights for a family of 4 in a Family Jr Suite Tropical View",
            "Explorer's Club (ages 3-12), Core Zone teen club, water park",
            "10 restaurants, 7 bars, top-shelf spirits, 24-hour room service",
            "Protected swimming area on central Bavaro beach",
            "Nightly entertainment and kids' shows, no reservations required at dining",
        ],
        editorial_notes=(
            "Dreams Royal Beach is a safer family pick than the Bavaro mega-resorts - smaller "
            "footprint means parents can locate kids at the pool / club quickly. Pair with "
            "PUJ; transfer is 20 minutes."
        ),
        source_url="https://www.hyatt.com/dreams-resorts-and-spas/pujmp-dreams-royal-beach-punta-cana",
        price_total=2999,
        original_price=4099,
        per_person=False,
        hero=HERO["caribbean"],
        adults_only=False,
        family_friendly=True,
        luxury=False,
    ),

    # 9. Iberostar Selection Rose Hall Suites - family MoBay
    deal(
        slug="iberostar-selection-rose-hall-suites-7-nights-jan-apr-2027",
        resort_slug="iberostar-selection-rose-hall-suites",
        title="Iberostar Selection Rose Hall Suites: 7 Family All-Inclusive Nights From $2,699 Total",
        resort_name="Iberostar Selection Rose Hall Suites",
        address="Rose Hall Main Road, Montego Bay, Jamaica",
        destination="Montego Bay",
        destination_slug="jamaica-montego-bay",
        country="Jamaica",
        region="Jamaica",
        category="Family Vacation Deals",
        category_slug="family",
        short_desc=(
            "Seven family all-inclusive nights in all-suite rooms at Iberostar Rose Hall, "
            "with the Star Camp kids program and 18-hole golf next door. From $2,699 total "
            "for two adults with Early Booking 15% off."
        ),
        full_desc=(
            "Iberostar Selection Rose Hall Suites is the family tier of Iberostar's three-"
            "resort Rose Hall campus (Waves, Selection Suites, Grand). Every room is a suite "
            "- the entry Star Prestige Jr Suite sleeps 4 - and families get access to Star "
            "Camp (ages 4-12), teen club, and the Cirque-style shows at night. The 7-night "
            "AI covers 6 restaurants, 9 bars, premium drinks, and privileges at the two "
            "sister resorts (12 restaurants total). Cinnamon Hill golf is next door."
        ),
        highlights=[
            "7 family nights in a Star Prestige Jr Suite (sleeps 4)",
            "Star Camp kids program (ages 4-12), teen club, nightly shows",
            "6 restaurants plus privileges at Iberostar Waves and Grand",
            "Cinnamon Hill 18-hole championship golf course next door",
            "On-site water park, dolphin lagoon (optional add-on at Dolphin Cove)",
        ],
        editorial_notes=(
            "Rose Hall is a family-first strip and Iberostar's campus structure means kids can "
            "bike between pools and restaurants. Pair with MBJ; transfer is ~20 min east of "
            "Montego Bay town."
        ),
        source_url="https://www.iberostar.com/en/hotels/montego-bay/iberostar-selection-rose-hall-suites/",
        price_total=2699,
        original_price=3499,
        per_person=False,
        hero=HERO["jamaica"],
        adults_only=False,
        family_friendly=True,
        luxury=False,
    ),

    # 10. Sandals Negril - adults, Jamaica
    deal(
        slug="sandals-negril-7-nights-jan-apr-2027",
        resort_slug="sandals-jamaica-negril-couples-only",
        title="Sandals Negril: 7 Adults-Only Seven Mile Beach Nights for Two From $2,599 pp",
        resort_name="Sandals Negril Beach Resort and Spa",
        address="Norman Manley Boulevard, Negril, Jamaica",
        destination="Negril",
        destination_slug="jamaica-negril",
        country="Jamaica",
        region="Jamaica",
        category="Adults-Only Resorts",
        category_slug="adults-only",
        short_desc=(
            "Seven adults-only, luxury-included nights at Sandals Negril on Jamaica's "
            "famed Seven Mile Beach. From $2,599 per person with up to 55% off plus "
            "Instant Booking Bonus."
        ),
        full_desc=(
            "Sandals Negril sits on the widest stretch of Seven Mile Beach - no shoe-sole "
            "pebbles, no rock shelf, just powder sand running a kilometer in each direction. "
            "The 7-night Luxury Included package covers all meals at 6 restaurants (Kimonos "
            "teppanyaki, Soy sushi, Bluefields seafood), premium spirits at 6 bars, round-trip "
            "airport transfers from MBJ (90 min west), all watersports including scuba, and "
            "all gratuities. Over-the-water Rondoval rooms are a trademark Sandals Negril "
            "signature."
        ),
        highlights=[
            "7 nights for 2 in a Beachfront Grande Luxe Walkout room",
            "Seven Mile Beach - Jamaica's benchmark swimmable powder-sand beach",
            "6 restaurants, 6 bars, premium spirits, 24-hour room service",
            "PADI scuba included for certified divers; snorkel trips daily",
            "Round-trip MBJ transfers, all taxes, tips, and Wi-Fi included",
        ],
        editorial_notes=(
            "Negril is sleepier and cheaper than Montego Bay, with sunset cliff diving at "
            "nearby Rick's Cafe. Transfer from MBJ is 90 minutes - set expectations. Sandals' "
            "55%-off plus Instant Booking Bonus stacks for Jan-Apr travel."
        ),
        source_url="https://www.sandals.com/negril/",
        price_total=2599,
        original_price=4699,
        per_person=True,
        hero=HERO["beach"],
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
