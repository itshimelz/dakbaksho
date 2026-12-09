export type LandmassGroup =
  | 'eurasia_south'
  | 'east_asia_islands'
  | 'british_isles'
  | 'north_america'
  | 'australia'
  | 'maritime_se_asia'
  | 'japan_island'
  | 'africa_mena'
  | 'europe_continent';

export interface PostalCity {
  id: string;
  name: string;
  region: string;
  country?: string;
  postCode: string;
  lat: number;
  lng: number;
  landmass: LandmassGroup;
  hub?: boolean;
}

export const CITIES: readonly PostalCity[] = [
  // --- ALL 64 DISTRICTS OF BANGLADESH (Tool-Verified Coordinates & GPO Post Codes) ---
        { id: 'dhaka', name: 'Dhaka (Dacca)', region: 'Dhaka Div.', postCode: '1000', lat: 23.8103, lng: 90.4125, landmass: 'eurasia_south', hub: true },
        { id: 'faridpur', name: 'Faridpur', region: 'Dhaka Div.', postCode: '7800', lat: 23.5424, lng: 89.6309, landmass: 'eurasia_south' },
        { id: 'gazipur', name: 'Gazipur', region: 'Dhaka Div.', postCode: '1700', lat: 24.0958, lng: 90.4125, landmass: 'eurasia_south' },
        { id: 'gopalganj', name: 'Gopalganj', region: 'Dhaka Div.', postCode: '8100', lat: 23.2000, lng: 89.8000, landmass: 'eurasia_south' },
        { id: 'kishoreganj', name: 'Kishoreganj', region: 'Dhaka Div.', postCode: '2300', lat: 24.4260, lng: 90.9821, landmass: 'eurasia_south' },
        { id: 'madaripur', name: 'Madaripur', region: 'Dhaka Div.', postCode: '7900', lat: 23.2393, lng: 90.1870, landmass: 'eurasia_south' },
        { id: 'manikganj', name: 'Manikganj', region: 'Dhaka Div.', postCode: '1800', lat: 23.8617, lng: 90.0003, landmass: 'eurasia_south' },
        { id: 'munshiganj', name: 'Munshiganj', region: 'Dhaka Div.', postCode: '1500', lat: 23.4981, lng: 90.4127, landmass: 'eurasia_south' },
        { id: 'narayanganj', name: 'Narayanganj', region: 'Dhaka Div.', postCode: '1400', lat: 23.6226, lng: 90.4998, landmass: 'eurasia_south' },
        { id: 'narsingdi', name: 'Narsingdi', region: 'Dhaka Div.', postCode: '1600', lat: 24.1344, lng: 90.7860, landmass: 'eurasia_south' },
        { id: 'rajbari', name: 'Rajbari', region: 'Dhaka Div.', postCode: '7700', lat: 23.7151, lng: 89.5875, landmass: 'eurasia_south' },
        { id: 'shariatpur', name: 'Shariatpur', region: 'Dhaka Div.', postCode: '8000', lat: 23.2423, lng: 90.4348, landmass: 'eurasia_south' },
        { id: 'tangail', name: 'Tangail', region: 'Dhaka Div.', postCode: '1900', lat: 24.2450, lng: 89.9113, landmass: 'eurasia_south' },

        { id: 'chittagong', name: 'Chattogram (Chittagong)', region: 'Chattogram Div.', postCode: '4000', lat: 22.3475, lng: 91.8123, landmass: 'eurasia_south', hub: true },
        { id: 'bandarban', name: 'Bandarban', region: 'Chattogram Div.', postCode: '4600', lat: 21.8311, lng: 92.3686, landmass: 'eurasia_south' },
        { id: 'brahmanbaria', name: 'Brahmanbaria', region: 'Chattogram Div.', postCode: '3400', lat: 23.9608, lng: 91.1115, landmass: 'eurasia_south' },
        { id: 'chandpur', name: 'Chandpur', region: 'Chattogram Div.', postCode: '3600', lat: 23.2513, lng: 90.8518, landmass: 'eurasia_south' },
        { id: 'cumilla', name: 'Cumilla (Comilla)', region: 'Chattogram Div.', postCode: '3500', lat: 23.4619, lng: 91.1869, landmass: 'eurasia_south' },
        { id: 'coxs_bazar', name: "Cox's Bazar", region: 'Chattogram Div.', postCode: '4700', lat: 21.4395, lng: 92.0077, landmass: 'eurasia_south' },
        { id: 'feni', name: 'Feni', region: 'Chattogram Div.', postCode: '3900', lat: 23.0159, lng: 91.3976, landmass: 'eurasia_south' },
        { id: 'khagrachari', name: 'Khagrachari', region: 'Chattogram Div.', postCode: '4400', lat: 23.1322, lng: 91.9490, landmass: 'eurasia_south' },
        { id: 'lakshmipur', name: 'Lakshmipur', region: 'Chattogram Div.', postCode: '3700', lat: 22.9447, lng: 90.8282, landmass: 'eurasia_south' },
        { id: 'noakhali', name: 'Noakhali', region: 'Chattogram Div.', postCode: '3800', lat: 22.8724, lng: 91.0973, landmass: 'eurasia_south' },
        { id: 'rangamati', name: 'Rangamati', region: 'Chattogram Div.', postCode: '4500', lat: 22.7324, lng: 92.2985, landmass: 'eurasia_south' },

        { id: 'rajshahi', name: 'Rajshahi', region: 'Rajshahi Div.', postCode: '6000', lat: 24.3636, lng: 88.6241, landmass: 'eurasia_south', hub: true },
        { id: 'bogura', name: 'Bogura (Bogra)', region: 'Rajshahi Div.', postCode: '5800', lat: 24.8436, lng: 89.3701, landmass: 'eurasia_south' },
        { id: 'chapainawabganj', name: 'Chapai Nawabganj', region: 'Rajshahi Div.', postCode: '6300', lat: 24.7300, lng: 88.2000, landmass: 'eurasia_south' },
        { id: 'joypurhat', name: 'Joypurhat', region: 'Rajshahi Div.', postCode: '5900', lat: 25.0947, lng: 89.0945, landmass: 'eurasia_south' },
        { id: 'naogaon', name: 'Naogaon', region: 'Rajshahi Div.', postCode: '6500', lat: 24.9132, lng: 88.7531, landmass: 'eurasia_south' },
        { id: 'natore', name: 'Natore', region: 'Rajshahi Div.', postCode: '6400', lat: 24.4102, lng: 89.0076, landmass: 'eurasia_south' },
        { id: 'pabna', name: 'Pabna', region: 'Rajshahi Div.', postCode: '6600', lat: 24.0113, lng: 89.2562, landmass: 'eurasia_south' },
        { id: 'sirajganj', name: 'Sirajganj', region: 'Rajshahi Div.', postCode: '6700', lat: 24.3141, lng: 89.5700, landmass: 'eurasia_south' },

        { id: 'khulna', name: 'Khulna', region: 'Khulna Div.', postCode: '9000', lat: 22.8456, lng: 89.5403, landmass: 'eurasia_south', hub: true },
        { id: 'bagerhat', name: 'Bagerhat', region: 'Khulna Div.', postCode: '9300', lat: 22.6602, lng: 89.7895, landmass: 'eurasia_south' },
        { id: 'chuadanga', name: 'Chuadanga', region: 'Khulna Div.', postCode: '7200', lat: 23.6161, lng: 88.8263, landmass: 'eurasia_south' },
        { id: 'jashore', name: 'Jashore (Jessore)', region: 'Khulna Div.', postCode: '7400', lat: 23.1634, lng: 89.2182, landmass: 'eurasia_south' },
        { id: 'jhenaidah', name: 'Jhenaidah', region: 'Khulna Div.', postCode: '7300', lat: 23.5450, lng: 89.1726, landmass: 'eurasia_south' },
        { id: 'kushtia', name: 'Kushtia', region: 'Khulna Div.', postCode: '7000', lat: 23.8907, lng: 89.1099, landmass: 'eurasia_south' },
        { id: 'magura', name: 'Magura', region: 'Khulna Div.', postCode: '7600', lat: 23.4855, lng: 89.4198, landmass: 'eurasia_south' },
        { id: 'meherpur', name: 'Meherpur', region: 'Khulna Div.', postCode: '7100', lat: 23.8052, lng: 88.6724, landmass: 'eurasia_south' },
        { id: 'narail', name: 'Narail', region: 'Khulna Div.', postCode: '7500', lat: 23.1657, lng: 89.4990, landmass: 'eurasia_south' },
        { id: 'satkhira', name: 'Satkhira', region: 'Khulna Div.', postCode: '9400', lat: 22.3155, lng: 89.1115, landmass: 'eurasia_south' },

        { id: 'barishal', name: 'Barishal (Barisal)', region: 'Barishal Div.', postCode: '8200', lat: 22.7029, lng: 90.3466, landmass: 'eurasia_south', hub: true },
        { id: 'barguna', name: 'Barguna', region: 'Barishal Div.', postCode: '8700', lat: 22.0953, lng: 90.1121, landmass: 'eurasia_south' },
        { id: 'bhola', name: 'Bhola', region: 'Barishal Div.', postCode: '8300', lat: 22.1785, lng: 90.7101, landmass: 'eurasia_south' },
        { id: 'jhalokati', name: 'Jhalokati', region: 'Barishal Div.', postCode: '8400', lat: 22.5721, lng: 90.1870, landmass: 'eurasia_south' },
        { id: 'patuakhali', name: 'Patuakhali', region: 'Barishal Div.', postCode: '8600', lat: 22.2249, lng: 90.4548, landmass: 'eurasia_south' },
        { id: 'pirojpur', name: 'Pirojpur', region: 'Barishal Div.', postCode: '8500', lat: 22.5791, lng: 89.9759, landmass: 'eurasia_south' },

        { id: 'sylhet', name: 'Sylhet', region: 'Sylhet Div.', postCode: '3100', lat: 24.9045, lng: 91.8611, landmass: 'eurasia_south', hub: true },
        { id: 'habiganj', name: 'Habiganj', region: 'Sylhet Div.', postCode: '3300', lat: 24.4771, lng: 91.4507, landmass: 'eurasia_south' },
        { id: 'moulvibazar', name: 'Moulvibazar', region: 'Sylhet Div.', postCode: '3200', lat: 24.3095, lng: 91.7315, landmass: 'eurasia_south' },
        { id: 'sunamganj', name: 'Sunamganj', region: 'Sylhet Div.', postCode: '3000', lat: 25.0715, lng: 91.3992, landmass: 'eurasia_south' },

        { id: 'rangpur', name: 'Rangpur', region: 'Rangpur Div.', postCode: '5400', lat: 25.7439, lng: 89.2752, landmass: 'eurasia_south', hub: true },
        { id: 'dinajpur', name: 'Dinajpur', region: 'Rangpur Div.', postCode: '5200', lat: 25.6279, lng: 88.6332, landmass: 'eurasia_south' },
        { id: 'gaibandha', name: 'Gaibandha', region: 'Rangpur Div.', postCode: '5700', lat: 25.3297, lng: 89.5430, landmass: 'eurasia_south' },
        { id: 'kurigram', name: 'Kurigram', region: 'Rangpur Div.', postCode: '5600', lat: 25.8072, lng: 89.6295, landmass: 'eurasia_south' },
        { id: 'lalmonirhat', name: 'Lalmonirhat', region: 'Rangpur Div.', postCode: '5500', lat: 25.9923, lng: 89.2847, landmass: 'eurasia_south' },
        { id: 'nilphamari', name: 'Nilphamari', region: 'Rangpur Div.', postCode: '5300', lat: 25.8483, lng: 88.9414, landmass: 'eurasia_south' },
        { id: 'panchagarh', name: 'Panchagarh', region: 'Rangpur Div.', postCode: '5000', lat: 26.2709, lng: 88.5952, landmass: 'eurasia_south' },
        { id: 'thakurgaon', name: 'Thakurgaon', region: 'Rangpur Div.', postCode: '5100', lat: 26.0418, lng: 88.4283, landmass: 'eurasia_south' },

        { id: 'mymensingh', name: 'Mymensingh', region: 'Mymensingh Div.', postCode: '2200', lat: 24.7434, lng: 90.3984, landmass: 'eurasia_south', hub: true },
        { id: 'jamalpur', name: 'Jamalpur', region: 'Mymensingh Div.', postCode: '2000', lat: 24.9250, lng: 89.9430, landmass: 'eurasia_south' },
        { id: 'netrokona', name: 'Netrokona', region: 'Mymensingh Div.', postCode: '2400', lat: 24.8103, lng: 90.8656, landmass: 'eurasia_south' },
        { id: 'sherpur', name: 'Sherpur', region: 'Mymensingh Div.', postCode: '2100', lat: 25.0746, lng: 90.1495, landmass: 'eurasia_south' },

        // --- INTERNATIONAL 1886 POSTAL HUBS ---
        { id: 'kolkata', name: 'Calcutta (Kolkata)', region: 'Bengal, India', postCode: '700001', lat: 22.5726, lng: 88.3639, landmass: 'eurasia_south', hub: true },
        { id: 'delhi', name: 'Delhi', region: 'India', postCode: '110001', lat: 28.7041, lng: 77.1025, landmass: 'eurasia_south', hub: true },
        { id: 'mumbai', name: 'Bombay (Mumbai)', region: 'India', postCode: '400001', lat: 19.0760, lng: 72.8777, landmass: 'eurasia_south', hub: true },
        { id: 'singapore', name: 'Singapore', region: 'Straits Settlements', postCode: '018989', lat: 1.3521, lng: 103.8198, landmass: 'maritime_se_asia', hub: true },
        { id: 'tokyo', name: 'Tokyo', region: 'Japan', postCode: '100-0001', lat: 35.6895, lng: 139.6917, landmass: 'japan_island', hub: true },
        { id: 'cairo', name: 'Cairo', region: 'Egypt', postCode: '11511', lat: 30.0500, lng: 31.2500, landmass: 'africa_mena', hub: true },
        { id: 'istanbul', name: 'Constantinople', region: 'Ottoman Empire', postCode: '34000', lat: 41.0082, lng: 28.9784, landmass: 'europe_continent', hub: true },
        { id: 'vienna', name: 'Vienna', region: 'Austria', postCode: '1010', lat: 48.2500, lng: 16.3667, landmass: 'europe_continent', hub: true },
        { id: 'rome', name: 'Rome', region: 'Italy', postCode: '00100', lat: 41.9028, lng: 12.4964, landmass: 'europe_continent', hub: true },
        { id: 'paris', name: 'Paris', region: 'France', postCode: '75001', lat: 48.8566, lng: 2.3522, landmass: 'europe_continent', hub: true },
        { id: 'london', name: 'London', region: 'United Kingdom', postCode: 'EC1A', lat: 51.5074, lng: -0.1278, landmass: 'british_isles', hub: true },
        { id: 'new_york', name: 'New York', region: 'United States', postCode: '10001', lat: 40.7128, lng: -74.0060, landmass: 'north_america', hub: true },
        { id: 'boston', name: 'Boston', region: 'United States', postCode: '02108', lat: 42.3667, lng: -71.0667, landmass: 'north_america', hub: true },
        { id: 'san_francisco', name: 'San Francisco', region: 'United States', postCode: '94102', lat: 37.7775, lng: -122.4111, landmass: 'north_america', hub: true },
        { id: 'sydney', name: 'Sydney', region: 'Australia', postCode: '2000', lat: -33.8667, lng: 151.2000, landmass: 'australia', hub: true }
] as const;

export const CITY_MAP: Record<string, PostalCity> = Object.fromEntries(
  CITIES.map((city) => [city.id, city])
);

export function getCityById(id: string): PostalCity {
  return CITY_MAP[id] ?? CITIES[0];
}
