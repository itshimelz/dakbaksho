import { db } from './index';
import { cities, countries, gpoOffices, postalPrompts } from './schema';
import { CITIES } from '../lib/constants/cities';
import { getAllRandomNotes } from '../lib/constants/random-notes';

async function seed() {
  console.log(`Seeding Dakbaksho countries, ${CITIES.length} postal stations, and GPO/upazila offices...`);

  const countryRows = [
    { countryCode: 'BD', name: 'Bangladesh', historicalName: 'Eastern Bengal', currencyLabel: 'Annas & Pies', landmassGroup: 'eurasia_south' },
    { countryCode: 'IN', name: 'India', historicalName: 'British India', currencyLabel: 'Annas & Pies', landmassGroup: 'eurasia_south' },
    { countryCode: 'GB', name: 'United Kingdom', historicalName: 'Great Britain', currencyLabel: 'Pence', landmassGroup: 'british_isles' },
    { countryCode: 'US', name: 'United States', historicalName: 'United States', currencyLabel: 'Cents', landmassGroup: 'north_america' },
    { countryCode: 'FR', name: 'France', historicalName: 'French Republic', currencyLabel: 'Centimes', landmassGroup: 'eurasia_south' },
    { countryCode: 'AT', name: 'Austria', historicalName: 'Austro-Hungarian Empire', currencyLabel: 'Kreuzer', landmassGroup: 'eurasia_south' },
    { countryCode: 'IT', name: 'Italy', historicalName: 'Kingdom of Italy', currencyLabel: 'Centesimi', landmassGroup: 'eurasia_south' },
    { countryCode: 'TR', name: 'Turkey', historicalName: 'Ottoman Empire', currencyLabel: 'Piastres', landmassGroup: 'eurasia_south' },
    { countryCode: 'EG', name: 'Egypt', historicalName: 'Khedivate of Egypt', currencyLabel: 'Piastres', landmassGroup: 'eurasia_south' },
    { countryCode: 'SG', name: 'Singapore', historicalName: 'Straits Settlements', currencyLabel: 'Cents', landmassGroup: 'eurasia_south' },
    { countryCode: 'JP', name: 'Japan', historicalName: 'Empire of Japan', currencyLabel: 'Sen', landmassGroup: 'east_asia_islands' },
    { countryCode: 'AU', name: 'Australia', historicalName: 'New South Wales', currencyLabel: 'Pence', landmassGroup: 'australia' },
  ];

  for (const row of countryRows) {
    await db.insert(countries).values(row).onConflictDoNothing();
  }

  const inferCountry = (region: string): string => {
    if (region.includes('Div.')) return 'BD';
    if (region.includes('India')) return 'IN';
    if (region.includes('United Kingdom')) return 'GB';
    if (region.includes('United States')) return 'US';
    if (region.includes('France')) return 'FR';
    if (region.includes('Austria')) return 'AT';
    if (region.includes('Italy')) return 'IT';
    if (region.includes('Turkey') || region.includes('Ottoman')) return 'TR';
    if (region.includes('Egypt')) return 'EG';
    if (region.includes('Singapore')) return 'SG';
    if (region.includes('Japan')) return 'JP';
    if (region.includes('Australia')) return 'AU';
    return 'BD';
  };

  for (const c of CITIES) {
    const cc = inferCountry(c.region);
    const isUpazila = c.tier === 'upazila';
    const [insertedCity] = await db
      .insert(cities)
      .values({
        slug: c.id,
        countryCode: cc,
        regionName: c.district ? `${c.district}, ${c.region}` : c.region,
        name: c.name,
        primaryPostCode: c.postCode,
        lat: c.lat,
        lng: c.lng,
        isMajorHub: Boolean(c.hub),
        lodTier: c.hub ? 1 : isUpazila ? 6 : 4,
      })
      .onConflictDoNothing()
      .returning();

    if (insertedCity) {
      await db
        .insert(gpoOffices)
        .values({
          cityId: insertedCity.cityId,
          gpoCode: `${cc}-${c.id.toUpperCase()}-${c.postCode}`,
          officeName: `${c.name.split(' (')[0]} ${isUpazila ? 'Upazila Post Office' : 'General Post Office'}`,
          postalCode: c.postCode,
          officeTier: c.hub ? 'NATIONAL_GPO' : isUpazila ? 'UPAZILA_PO' : 'DISTRICT_PO',
          lat: c.lat,
          lng: c.lng,
          supportsSteamer: Boolean(c.hub),
          supportsRailway: !isUpazila,
        })
        .onConflictDoNothing();
    }
  }

  const prompts = getAllRandomNotes();
  for (const item of prompts) {
    await db
      .insert(postalPrompts)
      .values({
        slug: item.id,
        lang: item.lang,
        kind: item.kind,
        mood: item.mood,
        body: item.body,
        isActive: true,
      })
      .onConflictDoNothing();
  }

  console.log(`Seed complete (${CITIES.length} postal stations & offices, ${prompts.length} prompts).`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
