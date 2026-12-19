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

export type PostalTier = 'hub' | 'district' | 'upazila';

export interface PostalCity {
  id: string;
  name: string;
  region: string;
  district?: string;
  country?: string;
  postCode: string;
  lat: number;
  lng: number;
  landmass: LandmassGroup;
  hub?: boolean;
  tier?: PostalTier;
}

const CORE_CITIES: readonly PostalCity[] = [
  { id: 'dhaka', name: 'Dhaka (Dacca)', region: 'Dhaka Div.', postCode: '1000', lat: 23.8103, lng: 90.4125, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'faridpur', name: 'Faridpur', region: 'Dhaka Div.', postCode: '7800', lat: 23.5424, lng: 89.6309, landmass: 'eurasia_south', tier: 'district' },
  { id: 'gazipur', name: 'Gazipur', region: 'Dhaka Div.', postCode: '1700', lat: 24.0958, lng: 90.4125, landmass: 'eurasia_south', tier: 'district' },
  { id: 'gopalganj', name: 'Gopalganj', region: 'Dhaka Div.', postCode: '8100', lat: 23.2000, lng: 89.8000, landmass: 'eurasia_south', tier: 'district' },
  { id: 'kishoreganj', name: 'Kishoreganj', region: 'Dhaka Div.', postCode: '2300', lat: 24.4260, lng: 90.9821, landmass: 'eurasia_south', tier: 'district' },
  { id: 'madaripur', name: 'Madaripur', region: 'Dhaka Div.', postCode: '7900', lat: 23.2393, lng: 90.1870, landmass: 'eurasia_south', tier: 'district' },
  { id: 'manikganj', name: 'Manikganj', region: 'Dhaka Div.', postCode: '1800', lat: 23.8617, lng: 90.0003, landmass: 'eurasia_south', tier: 'district' },
  { id: 'munshiganj', name: 'Munshiganj', region: 'Dhaka Div.', postCode: '1500', lat: 23.4981, lng: 90.4127, landmass: 'eurasia_south', tier: 'district' },
  { id: 'narayanganj', name: 'Narayanganj', region: 'Dhaka Div.', postCode: '1400', lat: 23.6226, lng: 90.4998, landmass: 'eurasia_south', tier: 'district' },
  { id: 'narsingdi', name: 'Narsingdi', region: 'Dhaka Div.', postCode: '1600', lat: 24.1344, lng: 90.7860, landmass: 'eurasia_south', tier: 'district' },
  { id: 'rajbari', name: 'Rajbari', region: 'Dhaka Div.', postCode: '7700', lat: 23.7151, lng: 89.5875, landmass: 'eurasia_south', tier: 'district' },
  { id: 'shariatpur', name: 'Shariatpur', region: 'Dhaka Div.', postCode: '8000', lat: 23.2423, lng: 90.4348, landmass: 'eurasia_south', tier: 'district' },
  { id: 'tangail', name: 'Tangail', region: 'Dhaka Div.', postCode: '1900', lat: 24.2450, lng: 89.9113, landmass: 'eurasia_south', tier: 'district' },

  { id: 'chittagong', name: 'Chattogram (Chittagong)', region: 'Chattogram Div.', postCode: '4000', lat: 22.3475, lng: 91.8123, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'bandarban', name: 'Bandarban', region: 'Chattogram Div.', postCode: '4600', lat: 21.8311, lng: 92.3686, landmass: 'eurasia_south', tier: 'district' },
  { id: 'brahmanbaria', name: 'Brahmanbaria', region: 'Chattogram Div.', postCode: '3400', lat: 23.9608, lng: 91.1115, landmass: 'eurasia_south', tier: 'district' },
  { id: 'chandpur', name: 'Chandpur', region: 'Chattogram Div.', postCode: '3600', lat: 23.2513, lng: 90.8518, landmass: 'eurasia_south', tier: 'district' },
  { id: 'cumilla', name: 'Cumilla (Comilla)', region: 'Chattogram Div.', postCode: '3500', lat: 23.4619, lng: 91.1869, landmass: 'eurasia_south', tier: 'district' },
  { id: 'coxs_bazar', name: "Cox's Bazar", region: 'Chattogram Div.', postCode: '4700', lat: 21.4395, lng: 92.0077, landmass: 'eurasia_south', tier: 'district' },
  { id: 'feni', name: 'Feni', region: 'Chattogram Div.', postCode: '3900', lat: 23.0159, lng: 91.3976, landmass: 'eurasia_south', tier: 'district' },
  { id: 'khagrachari', name: 'Khagrachari', region: 'Chattogram Div.', postCode: '4400', lat: 23.1322, lng: 91.9490, landmass: 'eurasia_south', tier: 'district' },
  { id: 'lakshmipur', name: 'Lakshmipur', region: 'Chattogram Div.', postCode: '3700', lat: 22.9447, lng: 90.8282, landmass: 'eurasia_south', tier: 'district' },
  { id: 'noakhali', name: 'Noakhali', region: 'Chattogram Div.', postCode: '3800', lat: 22.8724, lng: 91.0973, landmass: 'eurasia_south', tier: 'district' },
  { id: 'rangamati', name: 'Rangamati', region: 'Chattogram Div.', postCode: '4500', lat: 22.7324, lng: 92.2985, landmass: 'eurasia_south', tier: 'district' },

  { id: 'rajshahi', name: 'Rajshahi', region: 'Rajshahi Div.', postCode: '6000', lat: 24.3636, lng: 88.6241, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'bogura', name: 'Bogura (Bogra)', region: 'Rajshahi Div.', postCode: '5800', lat: 24.8436, lng: 89.3701, landmass: 'eurasia_south', tier: 'district' },
  { id: 'chapainawabganj', name: 'Chapai Nawabganj', region: 'Rajshahi Div.', postCode: '6300', lat: 24.7300, lng: 88.2000, landmass: 'eurasia_south', tier: 'district' },
  { id: 'joypurhat', name: 'Joypurhat', region: 'Rajshahi Div.', postCode: '5900', lat: 25.0947, lng: 89.0945, landmass: 'eurasia_south', tier: 'district' },
  { id: 'naogaon', name: 'Naogaon', region: 'Rajshahi Div.', postCode: '6500', lat: 24.9132, lng: 88.7531, landmass: 'eurasia_south', tier: 'district' },
  { id: 'natore', name: 'Natore', region: 'Rajshahi Div.', postCode: '6400', lat: 24.4102, lng: 89.0076, landmass: 'eurasia_south', tier: 'district' },
  { id: 'pabna', name: 'Pabna', region: 'Rajshahi Div.', postCode: '6600', lat: 24.0113, lng: 89.2562, landmass: 'eurasia_south', tier: 'district' },
  { id: 'sirajganj', name: 'Sirajganj', region: 'Rajshahi Div.', postCode: '6700', lat: 24.3141, lng: 89.5700, landmass: 'eurasia_south', tier: 'district' },

  { id: 'khulna', name: 'Khulna', region: 'Khulna Div.', postCode: '9000', lat: 22.8456, lng: 89.5403, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'bagerhat', name: 'Bagerhat', region: 'Khulna Div.', postCode: '9300', lat: 22.6602, lng: 89.7895, landmass: 'eurasia_south', tier: 'district' },
  { id: 'chuadanga', name: 'Chuadanga', region: 'Khulna Div.', postCode: '7200', lat: 23.6161, lng: 88.8263, landmass: 'eurasia_south', tier: 'district' },
  { id: 'jashore', name: 'Jashore (Jessore)', region: 'Khulna Div.', postCode: '7400', lat: 23.1634, lng: 89.2182, landmass: 'eurasia_south', tier: 'district' },
  { id: 'jhenaidah', name: 'Jhenaidah', region: 'Khulna Div.', postCode: '7300', lat: 23.5450, lng: 89.1726, landmass: 'eurasia_south', tier: 'district' },
  { id: 'kushtia', name: 'Kushtia', region: 'Khulna Div.', postCode: '7000', lat: 23.8907, lng: 89.1099, landmass: 'eurasia_south', tier: 'district' },
  { id: 'magura', name: 'Magura', region: 'Khulna Div.', postCode: '7600', lat: 23.4855, lng: 89.4198, landmass: 'eurasia_south', tier: 'district' },
  { id: 'meherpur', name: 'Meherpur', region: 'Khulna Div.', postCode: '7100', lat: 23.8052, lng: 88.6724, landmass: 'eurasia_south', tier: 'district' },
  { id: 'narail', name: 'Narail', region: 'Khulna Div.', postCode: '7500', lat: 23.1657, lng: 89.4990, landmass: 'eurasia_south', tier: 'district' },
  { id: 'satkhira', name: 'Satkhira', region: 'Khulna Div.', postCode: '9400', lat: 22.3155, lng: 89.1115, landmass: 'eurasia_south', tier: 'district' },

  { id: 'barishal', name: 'Barishal (Barisal)', region: 'Barishal Div.', postCode: '8200', lat: 22.7029, lng: 90.3466, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'barguna', name: 'Barguna', region: 'Barishal Div.', postCode: '8700', lat: 22.0953, lng: 90.1121, landmass: 'eurasia_south', tier: 'district' },
  { id: 'bhola', name: 'Bhola', region: 'Barishal Div.', postCode: '8300', lat: 22.1785, lng: 90.7101, landmass: 'eurasia_south', tier: 'district' },
  { id: 'jhalokati', name: 'Jhalokati', region: 'Barishal Div.', postCode: '8400', lat: 22.5721, lng: 90.1870, landmass: 'eurasia_south', tier: 'district' },
  { id: 'patuakhali', name: 'Patuakhali', region: 'Barishal Div.', postCode: '8600', lat: 22.2249, lng: 90.4548, landmass: 'eurasia_south', tier: 'district' },
  { id: 'pirojpur', name: 'Pirojpur', region: 'Barishal Div.', postCode: '8500', lat: 22.5791, lng: 89.9759, landmass: 'eurasia_south', tier: 'district' },

  { id: 'sylhet', name: 'Sylhet', region: 'Sylhet Div.', postCode: '3100', lat: 24.9045, lng: 91.8611, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'habiganj', name: 'Habiganj', region: 'Sylhet Div.', postCode: '3300', lat: 24.4771, lng: 91.4507, landmass: 'eurasia_south', tier: 'district' },
  { id: 'moulvibazar', name: 'Moulvibazar', region: 'Sylhet Div.', postCode: '3200', lat: 24.3095, lng: 91.7315, landmass: 'eurasia_south', tier: 'district' },
  { id: 'sunamganj', name: 'Sunamganj', region: 'Sylhet Div.', postCode: '3000', lat: 25.0715, lng: 91.3992, landmass: 'eurasia_south', tier: 'district' },

  { id: 'rangpur', name: 'Rangpur', region: 'Rangpur Div.', postCode: '5400', lat: 25.7439, lng: 89.2752, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'dinajpur', name: 'Dinajpur', region: 'Rangpur Div.', postCode: '5200', lat: 25.6279, lng: 88.6332, landmass: 'eurasia_south', tier: 'district' },
  { id: 'gaibandha', name: 'Gaibandha', region: 'Rangpur Div.', postCode: '5700', lat: 25.3297, lng: 89.5430, landmass: 'eurasia_south', tier: 'district' },
  { id: 'kurigram', name: 'Kurigram', region: 'Rangpur Div.', postCode: '5600', lat: 25.8072, lng: 89.6295, landmass: 'eurasia_south', tier: 'district' },
  { id: 'lalmonirhat', name: 'Lalmonirhat', region: 'Rangpur Div.', postCode: '5500', lat: 25.9923, lng: 89.2847, landmass: 'eurasia_south', tier: 'district' },
  { id: 'nilphamari', name: 'Nilphamari', region: 'Rangpur Div.', postCode: '5300', lat: 25.8483, lng: 88.9414, landmass: 'eurasia_south', tier: 'district' },
  { id: 'panchagarh', name: 'Panchagarh', region: 'Rangpur Div.', postCode: '5000', lat: 26.2709, lng: 88.5952, landmass: 'eurasia_south', tier: 'district' },
  { id: 'thakurgaon', name: 'Thakurgaon', region: 'Rangpur Div.', postCode: '5100', lat: 26.0418, lng: 88.4283, landmass: 'eurasia_south', tier: 'district' },

  { id: 'mymensingh', name: 'Mymensingh', region: 'Mymensingh Div.', postCode: '2200', lat: 24.7434, lng: 90.3984, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'jamalpur', name: 'Jamalpur', region: 'Mymensingh Div.', postCode: '2000', lat: 24.9250, lng: 89.9430, landmass: 'eurasia_south', tier: 'district' },
  { id: 'netrokona', name: 'Netrokona', region: 'Mymensingh Div.', postCode: '2400', lat: 24.8103, lng: 90.8656, landmass: 'eurasia_south', tier: 'district' },
  { id: 'sherpur', name: 'Sherpur', region: 'Mymensingh Div.', postCode: '2100', lat: 25.0746, lng: 90.1495, landmass: 'eurasia_south', tier: 'district' },

  { id: 'kolkata', name: 'Calcutta (Kolkata)', region: 'Bengal, India', postCode: '700001', lat: 22.5726, lng: 88.3639, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'delhi', name: 'Delhi', region: 'India', postCode: '110001', lat: 28.7041, lng: 77.1025, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'mumbai', name: 'Bombay (Mumbai)', region: 'India', postCode: '400001', lat: 19.0760, lng: 72.8777, landmass: 'eurasia_south', hub: true, tier: 'hub' },
  { id: 'singapore', name: 'Singapore', region: 'Straits Settlements', postCode: '018989', lat: 1.3521, lng: 103.8198, landmass: 'maritime_se_asia', hub: true, tier: 'hub' },
  { id: 'tokyo', name: 'Tokyo', region: 'Japan', postCode: '100-0001', lat: 35.6895, lng: 139.6917, landmass: 'japan_island', hub: true, tier: 'hub' },
  { id: 'cairo', name: 'Cairo', region: 'Egypt', postCode: '11511', lat: 30.0500, lng: 31.2500, landmass: 'africa_mena', hub: true, tier: 'hub' },
  { id: 'istanbul', name: 'Constantinople', region: 'Ottoman Empire', postCode: '34000', lat: 41.0082, lng: 28.9784, landmass: 'europe_continent', hub: true, tier: 'hub' },
  { id: 'vienna', name: 'Vienna', region: 'Austria', postCode: '1010', lat: 48.2500, lng: 16.3667, landmass: 'europe_continent', hub: true, tier: 'hub' },
  { id: 'rome', name: 'Rome', region: 'Italy', postCode: '00100', lat: 41.9028, lng: 12.4964, landmass: 'europe_continent', hub: true, tier: 'hub' },
  { id: 'paris', name: 'Paris', region: 'France', postCode: '75001', lat: 48.8566, lng: 2.3522, landmass: 'europe_continent', hub: true, tier: 'hub' },
  { id: 'london', name: 'London', region: 'United Kingdom', postCode: 'EC1A', lat: 51.5074, lng: -0.1278, landmass: 'british_isles', hub: true, tier: 'hub' },
  { id: 'new_york', name: 'New York', region: 'United States', postCode: '10001', lat: 40.7128, lng: -74.0060, landmass: 'north_america', hub: true, tier: 'hub' },
  { id: 'boston', name: 'Boston', region: 'United States', postCode: '02108', lat: 42.3667, lng: -71.0667, landmass: 'north_america', hub: true, tier: 'hub' },
  { id: 'san_francisco', name: 'San Francisco', region: 'United States', postCode: '94102', lat: 37.7775, lng: -122.4111, landmass: 'north_america', hub: true, tier: 'hub' },
  { id: 'sydney', name: 'Sydney', region: 'Australia', postCode: '2000', lat: -33.8667, lng: 151.2000, landmass: 'australia', hub: true, tier: 'hub' },

  { id: 'riyadh', name: 'Riyadh', region: 'Saudi Arabia', postCode: '11564', lat: 24.7136, lng: 46.6753, landmass: 'africa_mena', tier: 'district' },
  { id: 'jeddah', name: 'Jeddah', region: 'Saudi Arabia', postCode: '21442', lat: 21.4858, lng: 39.1925, landmass: 'africa_mena', tier: 'district' },
  { id: 'dammam', name: 'Dammam', region: 'Saudi Arabia', postCode: '31411', lat: 26.4207, lng: 50.0888, landmass: 'africa_mena', tier: 'district' },
  { id: 'dubai', name: 'Dubai', region: 'United Arab Emirates', postCode: 'DXB', lat: 25.2048, lng: 55.2708, landmass: 'africa_mena', hub: true, tier: 'hub' },
  { id: 'abu_dhabi', name: 'Abu Dhabi', region: 'United Arab Emirates', postCode: 'AUH', lat: 24.4539, lng: 54.3773, landmass: 'africa_mena', tier: 'district' },
  { id: 'sharjah', name: 'Sharjah', region: 'United Arab Emirates', postCode: 'SHJ', lat: 25.3463, lng: 55.4209, landmass: 'africa_mena', tier: 'district' },
  { id: 'doha', name: 'Doha', region: 'Qatar', postCode: 'DOH', lat: 25.2854, lng: 51.5310, landmass: 'africa_mena', tier: 'district' },
  { id: 'kuwait_city', name: 'Kuwait City', region: 'Kuwait', postCode: '13001', lat: 29.3759, lng: 47.9774, landmass: 'africa_mena', tier: 'district' },
  { id: 'muscat', name: 'Muscat', region: 'Oman', postCode: '100', lat: 23.5880, lng: 58.3829, landmass: 'africa_mena', tier: 'district' },
  { id: 'manama', name: 'Manama', region: 'Bahrain', postCode: '317', lat: 26.2285, lng: 50.5860, landmass: 'africa_mena', tier: 'district' },

  { id: 'birmingham', name: 'Birmingham', region: 'United Kingdom', postCode: 'B11AA', lat: 52.4862, lng: -1.8904, landmass: 'british_isles', tier: 'district' },
  { id: 'manchester', name: 'Manchester', region: 'United Kingdom', postCode: 'M11AE', lat: 53.4808, lng: -2.2426, landmass: 'british_isles', tier: 'district' },
  { id: 'luton', name: 'Luton', region: 'United Kingdom', postCode: 'LU12LT', lat: 51.8787, lng: -0.4200, landmass: 'british_isles', tier: 'district' },
  { id: 'bradford', name: 'Bradford', region: 'United Kingdom', postCode: 'BD11HY', lat: 53.7960, lng: -1.7594, landmass: 'british_isles', tier: 'district' },
  { id: 'oldham', name: 'Oldham', region: 'United Kingdom', postCode: 'OL11NL', lat: 53.5409, lng: -2.1114, landmass: 'british_isles', tier: 'district' },
  { id: 'edinburgh', name: 'Edinburgh', region: 'United Kingdom', postCode: 'EH11YZ', lat: 55.9533, lng: -3.1883, landmass: 'british_isles', tier: 'district' },

  { id: 'detroit', name: 'Detroit (Hamtramck)', region: 'United States', postCode: '48212', lat: 42.3928, lng: -83.0497, landmass: 'north_america', tier: 'district' },
  { id: 'paterson', name: 'Paterson', region: 'United States', postCode: '07501', lat: 40.9168, lng: -74.1718, landmass: 'north_america', tier: 'district' },
  { id: 'los_angeles', name: 'Los Angeles', region: 'United States', postCode: '90012', lat: 34.0522, lng: -118.2437, landmass: 'north_america', tier: 'district' },
  { id: 'washington_dc', name: 'Washington, D.C.', region: 'United States', postCode: '20001', lat: 38.9072, lng: -77.0369, landmass: 'north_america', tier: 'district' },
  { id: 'chicago', name: 'Chicago', region: 'United States', postCode: '60601', lat: 41.8781, lng: -87.6298, landmass: 'north_america', tier: 'district' },
  { id: 'houston', name: 'Houston', region: 'United States', postCode: '77002', lat: 29.7604, lng: -95.3698, landmass: 'north_america', tier: 'district' },
  { id: 'dallas', name: 'Dallas', region: 'United States', postCode: '75201', lat: 32.7767, lng: -96.7970, landmass: 'north_america', tier: 'district' },
  { id: 'atlanta', name: 'Atlanta', region: 'United States', postCode: '30303', lat: 33.7490, lng: -84.3880, landmass: 'north_america', tier: 'district' },
  { id: 'miami', name: 'Miami', region: 'United States', postCode: '33101', lat: 25.7617, lng: -80.1918, landmass: 'north_america', tier: 'district' },
  { id: 'seattle', name: 'Seattle', region: 'United States', postCode: '98101', lat: 47.6062, lng: -122.3321, landmass: 'north_america', tier: 'district' },
  { id: 'philadelphia', name: 'Philadelphia', region: 'United States', postCode: '19102', lat: 39.9526, lng: -75.1652, landmass: 'north_america', tier: 'district' },

  { id: 'toronto', name: 'Toronto', region: 'Canada', postCode: 'M5H', lat: 43.6532, lng: -79.3832, landmass: 'north_america', hub: true, tier: 'hub' },
  { id: 'montreal', name: 'Montreal', region: 'Canada', postCode: 'H2Y', lat: 45.5017, lng: -73.5673, landmass: 'north_america', tier: 'district' },
  { id: 'vancouver', name: 'Vancouver', region: 'Canada', postCode: 'V6B', lat: 49.2827, lng: -123.1207, landmass: 'north_america', tier: 'district' },
  { id: 'calgary', name: 'Calgary', region: 'Canada', postCode: 'T2P', lat: 51.0447, lng: -114.0719, landmass: 'north_america', tier: 'district' },
  { id: 'ottawa', name: 'Ottawa', region: 'Canada', postCode: 'K1P', lat: 45.4215, lng: -75.6972, landmass: 'north_america', tier: 'district' },
  { id: 'edmonton', name: 'Edmonton', region: 'Canada', postCode: 'T5J', lat: 53.5461, lng: -113.4938, landmass: 'north_america', tier: 'district' },

  { id: 'milan', name: 'Milan', region: 'Italy', postCode: '20121', lat: 45.4642, lng: 9.1900, landmass: 'europe_continent', tier: 'district' },
  { id: 'venice', name: 'Venice', region: 'Italy', postCode: '30121', lat: 45.4408, lng: 12.3155, landmass: 'europe_continent', tier: 'district' },
  { id: 'naples', name: 'Naples', region: 'Italy', postCode: '80121', lat: 40.8518, lng: 14.2681, landmass: 'europe_continent', tier: 'district' },
  { id: 'berlin', name: 'Berlin', region: 'Germany', postCode: '10115', lat: 52.5200, lng: 13.4050, landmass: 'europe_continent', tier: 'district' },
  { id: 'munich', name: 'Munich', region: 'Germany', postCode: '80331', lat: 48.1351, lng: 11.5820, landmass: 'europe_continent', tier: 'district' },
  { id: 'frankfurt', name: 'Frankfurt', region: 'Germany', postCode: '60311', lat: 50.1109, lng: 8.6821, landmass: 'europe_continent', tier: 'district' },
  { id: 'lisbon', name: 'Lisbon', region: 'Portugal', postCode: '1100', lat: 38.7223, lng: -9.1393, landmass: 'europe_continent', tier: 'district' },
  { id: 'madrid', name: 'Madrid', region: 'Spain', postCode: '28001', lat: 40.4168, lng: -3.7038, landmass: 'europe_continent', tier: 'district' },
  { id: 'barcelona', name: 'Barcelona', region: 'Spain', postCode: '08001', lat: 41.3874, lng: 2.1686, landmass: 'europe_continent', tier: 'district' },
  { id: 'amsterdam', name: 'Amsterdam', region: 'Netherlands', postCode: '1012', lat: 52.3676, lng: 4.9041, landmass: 'europe_continent', tier: 'district' },
  { id: 'stockholm', name: 'Stockholm', region: 'Sweden', postCode: '11120', lat: 59.3293, lng: 18.0686, landmass: 'europe_continent', tier: 'district' },
  { id: 'athens', name: 'Athens', region: 'Greece', postCode: '10557', lat: 37.9838, lng: 23.7275, landmass: 'europe_continent', tier: 'district' },

  { id: 'kuala_lumpur', name: 'Kuala Lumpur', region: 'Malaysia', postCode: '50000', lat: 3.1390, lng: 101.6869, landmass: 'maritime_se_asia', hub: true, tier: 'hub' },
  { id: 'penang', name: 'Penang', region: 'Malaysia', postCode: '10000', lat: 5.4164, lng: 100.3327, landmass: 'maritime_se_asia', tier: 'district' },
  { id: 'johor_bahru', name: 'Johor Bahru', region: 'Malaysia', postCode: '80000', lat: 1.4927, lng: 103.7414, landmass: 'maritime_se_asia', tier: 'district' },
  { id: 'seoul', name: 'Seoul', region: 'South Korea', postCode: '04524', lat: 37.5665, lng: 126.9780, landmass: 'east_asia_islands', tier: 'district' },
  { id: 'osaka', name: 'Osaka', region: 'Japan', postCode: '530001', lat: 34.6937, lng: 135.5023, landmass: 'japan_island', tier: 'district' },
  { id: 'bangkok', name: 'Bangkok', region: 'Thailand', postCode: '10200', lat: 13.7563, lng: 100.5018, landmass: 'eurasia_south', tier: 'district' },
  { id: 'hong_kong', name: 'Hong Kong', region: 'Hong Kong', postCode: 'HKG', lat: 22.3193, lng: 114.1694, landmass: 'east_asia_islands', tier: 'district' },
  { id: 'beijing', name: 'Beijing', region: 'China', postCode: '100000', lat: 39.9042, lng: 116.4074, landmass: 'east_asia_islands', tier: 'district' },

  { id: 'melbourne', name: 'Melbourne', region: 'Australia', postCode: '3000', lat: -37.8136, lng: 144.9631, landmass: 'australia', hub: true, tier: 'hub' },
  { id: 'brisbane', name: 'Brisbane', region: 'Australia', postCode: '4000', lat: -27.4705, lng: 153.0260, landmass: 'australia', tier: 'district' },
  { id: 'perth', name: 'Perth', region: 'Australia', postCode: '6000', lat: -31.9505, lng: 115.8605, landmass: 'australia', tier: 'district' },
  { id: 'adelaide', name: 'Adelaide', region: 'Australia', postCode: '5000', lat: -34.9285, lng: 138.6007, landmass: 'australia', tier: 'district' },
  { id: 'canberra', name: 'Canberra', region: 'Australia', postCode: '2601', lat: -35.2809, lng: 149.1300, landmass: 'australia', tier: 'district' },
  { id: 'auckland', name: 'Auckland', region: 'New Zealand', postCode: '1010', lat: -36.8485, lng: 174.7633, landmass: 'australia', tier: 'district' },

  { id: 'agartala', name: 'Agartala', region: 'Tripura, India', postCode: '799001', lat: 23.8315, lng: 91.2868, landmass: 'eurasia_south', tier: 'district' },
  { id: 'siliguri', name: 'Siliguri', region: 'West Bengal, India', postCode: '734001', lat: 26.7271, lng: 88.3953, landmass: 'eurasia_south', tier: 'district' },
  { id: 'guwahati', name: 'Guwahati', region: 'Assam, India', postCode: '781001', lat: 26.1445, lng: 91.7362, landmass: 'eurasia_south', tier: 'district' },
  { id: 'bengaluru', name: 'Bengaluru', region: 'India', postCode: '560001', lat: 12.9716, lng: 77.5946, landmass: 'eurasia_south', tier: 'district' },
  { id: 'chennai', name: 'Chennai', region: 'India', postCode: '600001', lat: 13.0827, lng: 80.2707, landmass: 'eurasia_south', tier: 'district' },

  { id: 'johannesburg', name: 'Johannesburg', region: 'South Africa', postCode: '2000', lat: -26.2041, lng: 28.0473, landmass: 'africa_mena', hub: true, tier: 'hub' },
  { id: 'cape_town', name: 'Cape Town', region: 'South Africa', postCode: '8001', lat: -33.9249, lng: 18.4241, landmass: 'africa_mena', tier: 'district' },
];

type UpazilaTuple = readonly [id: string, name: string, district: string, region: string, postCode: string, lat: number, lng: number];

const BANGLADESH_UPAZILA_TUPLES: readonly UpazilaTuple[] = [
  ['savar', 'Savar', 'Dhaka', 'Dhaka Div.', '1340', 23.8583, 90.2667],
  ['dhamrai', 'Dhamrai', 'Dhaka', 'Dhaka Div.', '1350', 23.9167, 90.2167],
  ['keraniganj', 'Keraniganj', 'Dhaka', 'Dhaka Div.', '1310', 23.6880, 90.3540],
  ['dohar', 'Dohar', 'Dhaka', 'Dhaka Div.', '1330', 23.5950, 90.1400],
  ['nawabganj_dhaka', 'Nawabganj (Dhaka)', 'Dhaka', 'Dhaka Div.', '1320', 23.6667, 90.1667],
  ['uttara', 'Uttara', 'Dhaka', 'Dhaka Div.', '1230', 23.8759, 90.3795],
  ['mirpur_dhaka', 'Mirpur', 'Dhaka', 'Dhaka Div.', '1216', 23.8069, 90.3687],
  ['dhanmondi', 'Dhanmondi', 'Dhaka', 'Dhaka Div.', '1209', 23.7461, 90.3742],
  ['gulshan', 'Gulshan', 'Dhaka', 'Dhaka Div.', '1212', 23.7925, 90.4078],
  ['demra', 'Demra', 'Dhaka', 'Dhaka Div.', '1360', 23.7230, 90.4980],
  ['jatrabari', 'Jatrabari', 'Dhaka', 'Dhaka Div.', '1204', 23.7104, 90.4349],

  ['tongi', 'Tongi', 'Gazipur', 'Dhaka Div.', '1710', 23.8979, 90.4023],
  ['kaliakair', 'Kaliakair', 'Gazipur', 'Dhaka Div.', '1750', 24.0750, 90.2167],
  ['sreepur_gazipur', 'Sreepur (Gazipur)', 'Gazipur', 'Dhaka Div.', '1740', 24.2000, 90.4667],
  ['kapasia', 'Kapasia', 'Gazipur', 'Dhaka Div.', '1730', 24.1000, 90.5667],
  ['kaliganj_gazipur', 'Kaliganj (Gazipur)', 'Gazipur', 'Dhaka Div.', '1720', 23.9250, 90.5667],

  ['sonargaon', 'Sonargaon', 'Narayanganj', 'Dhaka Div.', '1440', 23.6500, 90.6000],
  ['rupganj', 'Rupganj', 'Narayanganj', 'Dhaka Div.', '1460', 23.7917, 90.5167],
  ['bandar_nganj', 'Bandar', 'Narayanganj', 'Dhaka Div.', '1410', 23.6110, 90.5280],
  ['araihazar', 'Araihazar', 'Narayanganj', 'Dhaka Div.', '1450', 23.7917, 90.6500],
  ['siddhirganj', 'Siddhirganj', 'Narayanganj', 'Dhaka Div.', '1430', 23.6833, 90.5167],

  ['raipura', 'Raipura', 'Narsingdi', 'Dhaka Div.', '1630', 23.9667, 90.8750],
  ['shibpur', 'Shibpur', 'Narsingdi', 'Dhaka Div.', '1620', 24.0333, 90.7333],
  ['monohardi', 'Monohardi', 'Narsingdi', 'Dhaka Div.', '1650', 24.1833, 90.7000],
  ['palash', 'Palash', 'Narsingdi', 'Dhaka Div.', '1610', 23.9500, 90.6333],
  ['belabo', 'Belabo', 'Narsingdi', 'Dhaka Div.', '1640', 24.1000, 90.8500],

  ['sreenagar', 'Sreenagar', 'Munshiganj', 'Dhaka Div.', '1550', 23.5417, 90.2917],
  ['lohajang', 'Lohajang', 'Munshiganj', 'Dhaka Div.', '1530', 23.4667, 90.3417],
  ['sirajdikhan', 'Sirajdikhan', 'Munshiganj', 'Dhaka Div.', '1540', 23.5750, 90.3833],
  ['gazaria', 'Gazaria', 'Munshiganj', 'Dhaka Div.', '1510', 23.5417, 90.6083],

  ['singair', 'Singair', 'Manikganj', 'Dhaka Div.', '1820', 23.8167, 90.1500],
  ['saturia', 'Saturia', 'Manikganj', 'Dhaka Div.', '1810', 23.9500, 90.0333],
  ['shivalaya', 'Shivalaya', 'Manikganj', 'Dhaka Div.', '1850', 23.8333, 89.7917],
  ['ghior', 'Ghior', 'Manikganj', 'Dhaka Div.', '1840', 23.8917, 89.8583],

  ['mirzapur', 'Mirzapur', 'Tangail', 'Dhaka Div.', '1940', 24.1083, 90.0917],
  ['kalihati', 'Kalihati', 'Tangail', 'Dhaka Div.', '1970', 24.3833, 90.0083],
  ['madhupur', 'Madhupur', 'Tangail', 'Dhaka Div.', '1996', 24.6167, 90.0250],
  ['sakhipur', 'Sakhipur', 'Tangail', 'Dhaka Div.', '1950', 24.3167, 90.1750],
  ['ghatail', 'Ghatail', 'Tangail', 'Dhaka Div.', '1980', 24.4833, 89.9750],
  ['nagarpur', 'Nagarpur', 'Tangail', 'Dhaka Div.', '1936', 24.0500, 89.8750],

  ['bhairab', 'Bhairab', 'Kishoreganj', 'Dhaka Div.', '2350', 24.0500, 90.9750],
  ['bajitpur', 'Bajitpur', 'Kishoreganj', 'Dhaka Div.', '2336', 24.2167, 90.9500],
  ['kuliarchar', 'Kuliarchar', 'Kishoreganj', 'Dhaka Div.', '2340', 24.1500, 90.9000],
  ['karimganj', 'Karimganj', 'Kishoreganj', 'Dhaka Div.', '2310', 24.4583, 90.8750],
  ['nikli', 'Nikli', 'Kishoreganj', 'Dhaka Div.', '2360', 24.3167, 90.9333],

  ['bhanga', 'Bhanga', 'Faridpur', 'Dhaka Div.', '7830', 23.3833, 89.9833],
  ['boalmari', 'Boalmari', 'Faridpur', 'Dhaka Div.', '7860', 23.3833, 89.6833],
  ['nagarkanda', 'Nagarkanda', 'Faridpur', 'Dhaka Div.', '7840', 23.4167, 89.8833],
  ['sadarpur', 'Sadarpur', 'Faridpur', 'Dhaka Div.', '7820', 23.4750, 90.0333],

  ['tungipara', 'Tungipara', 'Gopalganj', 'Dhaka Div.', '8120', 22.9000, 89.8833],
  ['kotalipara', 'Kotalipara', 'Gopalganj', 'Dhaka Div.', '8110', 22.9833, 89.9917],
  ['muksudpur', 'Muksudpur', 'Gopalganj', 'Dhaka Div.', '8140', 23.3167, 89.8667],
  ['kashiani', 'Kashiani', 'Gopalganj', 'Dhaka Div.', '8130', 23.2167, 89.7000],

  ['shibchar', 'Shibchar', 'Madaripur', 'Dhaka Div.', '7930', 23.3500, 90.1667],
  ['kalkini', 'Kalkini', 'Madaripur', 'Dhaka Div.', '7920', 23.0667, 90.2417],
  ['rajoir', 'Rajoir', 'Madaripur', 'Dhaka Div.', '7910', 23.2083, 90.0333],

  ['pangsha', 'Pangsha', 'Rajbari', 'Dhaka Div.', '7720', 23.7917, 89.4167],
  ['goalanda', 'Goalanda', 'Rajbari', 'Dhaka Div.', '7710', 23.7333, 89.7617],
  ['baliakandi', 'Baliakandi', 'Rajbari', 'Dhaka Div.', '7730', 23.6333, 89.5500],

  ['naria', 'Naria', 'Shariatpur', 'Dhaka Div.', '8020', 23.3083, 90.4083],
  ['bhedarganj', 'Bhedarganj', 'Shariatpur', 'Dhaka Div.', '8030', 23.2000, 90.4500],
  ['zajira', 'Zajira', 'Shariatpur', 'Dhaka Div.', '8010', 23.3500, 90.3167],
  ['damudya', 'Damudya', 'Shariatpur', 'Dhaka Div.', '8040', 23.1333, 90.4333],

  ['sitakunda', 'Sitakunda', 'Chattogram', 'Chattogram Div.', '4310', 22.6167, 91.6667],
  ['mirsharai', 'Mirsharai', 'Chattogram', 'Chattogram Div.', '4320', 22.7750, 91.5750],
  ['patiya', 'Patiya', 'Chattogram', 'Chattogram Div.', '4370', 22.2950, 91.9783],
  ['hathazari', 'Hathazari', 'Chattogram', 'Chattogram Div.', '4330', 22.5083, 91.8083],
  ['raozan', 'Raozan', 'Chattogram', 'Chattogram Div.', '4340', 22.5333, 91.9333],
  ['rangunia', 'Rangunia', 'Chattogram', 'Chattogram Div.', '4360', 22.4667, 92.0667],
  ['boalkhali', 'Boalkhali', 'Chattogram', 'Chattogram Div.', '4366', 22.3750, 91.9250],
  ['anwara', 'Anwara', 'Chattogram', 'Chattogram Div.', '4376', 22.2167, 91.9083],
  ['satkania', 'Satkania', 'Chattogram', 'Chattogram Div.', '4386', 22.0833, 92.0500],
  ['lohagara_ctg', 'Lohagara (Chattogram)', 'Chattogram', 'Chattogram Div.', '4396', 22.0083, 92.1000],
  ['sandwip', 'Sandwip', 'Chattogram', 'Chattogram Div.', '4300', 22.4833, 91.4500],
  ['banshkhali', 'Banshkhali', 'Chattogram', 'Chattogram Div.', '4390', 22.0333, 91.9500],
  ['fatikchhari', 'Fatikchhari', 'Chattogram', 'Chattogram Div.', '4350', 22.6833, 91.7833],

  ['teknaf', 'Teknaf', "Cox's Bazar", 'Chattogram Div.', '4760', 20.8667, 92.3000],
  ['ukhia', 'Ukhia', "Cox's Bazar", 'Chattogram Div.', '4750', 21.2833, 92.1000],
  ['chakaria', 'Chakaria', "Cox's Bazar", 'Chattogram Div.', '4741', 21.7833, 92.0750],
  ['ramu', 'Ramu', "Cox's Bazar", 'Chattogram Div.', '4730', 21.4333, 92.1000],
  ['maheshkhali', 'Maheshkhali', "Cox's Bazar", 'Chattogram Div.', '4710', 21.5500, 91.9500],
  ['kutubdia', 'Kutubdia', "Cox's Bazar", 'Chattogram Div.', '4720', 21.8167, 91.8583],

  ['daudkandi', 'Daudkandi', 'Cumilla', 'Chattogram Div.', '3516', 23.5333, 90.7167],
  ['chandina', 'Chandina', 'Cumilla', 'Chattogram Div.', '3510', 23.4833, 91.0083],
  ['laksam', 'Laksam', 'Cumilla', 'Chattogram Div.', '3570', 23.2417, 91.1250],
  ['chauddagram', 'Chauddagram', 'Cumilla', 'Chattogram Div.', '3550', 23.2250, 91.3167],
  ['debidwar', 'Debidwar', 'Cumilla', 'Chattogram Div.', '3530', 23.6000, 91.0000],
  ['muradnagar', 'Muradnagar', 'Cumilla', 'Chattogram Div.', '3540', 23.6333, 90.9333],
  ['burichang', 'Burichang', 'Cumilla', 'Chattogram Div.', '3520', 23.5500, 91.1250],
  ['homna', 'Homna', 'Cumilla', 'Chattogram Div.', '3546', 23.6833, 90.7917],

  ['ashuganj', 'Ashuganj', 'Brahmanbaria', 'Chattogram Div.', '3402', 24.0333, 91.0000],
  ['kasba', 'Kasba', 'Brahmanbaria', 'Chattogram Div.', '3460', 23.7333, 91.1667],
  ['nabinagar', 'Nabinagar', 'Brahmanbaria', 'Chattogram Div.', '3410', 23.8833, 90.9667],
  ['sarail', 'Sarail', 'Brahmanbaria', 'Chattogram Div.', '3430', 24.0833, 91.1167],
  ['akhaura', 'Akhaura', 'Brahmanbaria', 'Chattogram Div.', '3450', 23.8833, 91.2167],
  ['bancharampur', 'Bancharampur', 'Brahmanbaria', 'Chattogram Div.', '3420', 23.7833, 90.8000],

  ['hajiganj', 'Hajiganj', 'Chandpur', 'Chattogram Div.', '3610', 23.2500, 90.8500],
  ['matlab', 'Matlab', 'Chandpur', 'Chattogram Div.', '3640', 23.3500, 90.7083],
  ['faridganj', 'Faridganj', 'Chandpur', 'Chattogram Div.', '3650', 23.1250, 90.7500],
  ['shahrasti', 'Shahrasti', 'Chandpur', 'Chattogram Div.', '3620', 23.2167, 90.9500],
  ['kachua_chandpur', 'Kachua', 'Chandpur', 'Chattogram Div.', '3630', 23.3500, 90.8917],

  ['chhagalnaiya', 'Chhagalnaiya', 'Feni', 'Chattogram Div.', '3910', 23.0333, 91.5167],
  ['daganbhuiyan', 'Daganbhuiyan', 'Feni', 'Chattogram Div.', '3920', 22.9417, 91.3000],
  ['parshuram', 'Parshuram', 'Feni', 'Chattogram Div.', '3940', 23.2167, 91.4500],
  ['sonagazi', 'Sonagazi', 'Feni', 'Chattogram Div.', '3930', 22.8500, 91.3917],

  ['begumganj', 'Begumganj', 'Noakhali', 'Chattogram Div.', '3820', 22.9500, 91.1000],
  ['companiganj_noakhali', 'Companiganj (Noakhali)', 'Noakhali', 'Chattogram Div.', '3850', 22.8750, 91.2833],
  ['senbagh', 'Senbagh', 'Noakhali', 'Chattogram Div.', '3860', 22.9833, 91.2333],
  ['chatkhil', 'Chatkhil', 'Noakhali', 'Chattogram Div.', '3870', 23.0500, 90.9667],
  ['hatiya', 'Hatiya', 'Noakhali', 'Chattogram Div.', '3890', 22.3667, 91.1250],
  ['subarnachar', 'Subarnachar', 'Noakhali', 'Chattogram Div.', '3813', 22.6333, 91.1000],

  ['raipur_lakshmipur', 'Raipur', 'Lakshmipur', 'Chattogram Div.', '3710', 23.0333, 90.7667],
  ['ramganj', 'Ramganj', 'Lakshmipur', 'Chattogram Div.', '3720', 23.1000, 90.8750],
  ['ramgati', 'Ramgati', 'Lakshmipur', 'Chattogram Div.', '3730', 22.6167, 90.9250],

  ['kaptai', 'Kaptai', 'Rangamati', 'Chattogram Div.', '4530', 22.5000, 92.2250],
  ['baghaichhari', 'Baghaichhari', 'Rangamati', 'Chattogram Div.', '4590', 23.1500, 92.2000],
  ['langadu', 'Langadu', 'Rangamati', 'Chattogram Div.', '4580', 22.9500, 92.1500],
  ['rajasthali', 'Rajasthali', 'Rangamati', 'Chattogram Div.', '4540', 22.3833, 92.2500],

  ['lama', 'Lama', 'Bandarban', 'Chattogram Div.', '4641', 21.7833, 92.2000],
  ['thanchi', 'Thanchi', 'Bandarban', 'Chattogram Div.', '4630', 21.7833, 92.4250],
  ['ruma', 'Ruma', 'Bandarban', 'Chattogram Div.', '4620', 22.0500, 92.4167],
  ['naikhongchhari', 'Naikhongchhari', 'Bandarban', 'Chattogram Div.', '4660', 21.4167, 92.1833],

  ['ramgarh', 'Ramgarh', 'Khagrachari', 'Chattogram Div.', '4440', 22.9667, 91.7000],
  ['dighinala', 'Dighinala', 'Khagrachari', 'Chattogram Div.', '4420', 23.2500, 92.0667],
  ['matiranga', 'Matiranga', 'Khagrachari', 'Chattogram Div.', '4450', 23.0417, 91.8750],
  ['panchhari', 'Panchhari', 'Khagrachari', 'Chattogram Div.', '4410', 23.2833, 91.9000],

  ['puthia', 'Puthia', 'Rajshahi', 'Rajshahi Div.', '6260', 24.3667, 88.8500],
  ['godagari', 'Godagari', 'Rajshahi', 'Rajshahi Div.', '6290', 24.4667, 88.3333],
  ['bagha', 'Bagha', 'Rajshahi', 'Rajshahi Div.', '6280', 24.2000, 88.8333],
  ['tanore', 'Tanore', 'Rajshahi', 'Rajshahi Div.', '6230', 24.6000, 88.5833],
  ['bagmara', 'Bagmara', 'Rajshahi', 'Rajshahi Div.', '6250', 24.5667, 88.8083],
  ['charghat', 'Charghat', 'Rajshahi', 'Rajshahi Div.', '6270', 24.2833, 88.7750],

  ['sherpur_bogura', 'Sherpur (Bogura)', 'Bogura', 'Rajshahi Div.', '5840', 24.6667, 89.4167],
  ['shajahanpur', 'Shajahanpur', 'Bogura', 'Rajshahi Div.', '5801', 24.7833, 89.3833],
  ['shibganj_bogura', 'Shibganj (Bogura)', 'Bogura', 'Rajshahi Div.', '5810', 25.0083, 89.3167],
  ['sariakandi', 'Sariakandi', 'Bogura', 'Rajshahi Div.', '5830', 24.8833, 89.5667],
  ['dhunat', 'Dhunat', 'Bogura', 'Rajshahi Div.', '5850', 24.6833, 89.5333],
  ['adamdighi', 'Adamdighi', 'Bogura', 'Rajshahi Div.', '5890', 24.8167, 89.0500],

  ['ishwardi', 'Ishwardi', 'Pabna', 'Rajshahi Div.', '6620', 24.1250, 89.0667],
  ['bera', 'Bera', 'Pabna', 'Rajshahi Div.', '6680', 24.0667, 89.6250],
  ['santhia', 'Santhia', 'Pabna', 'Rajshahi Div.', '6670', 24.0583, 89.5333],
  ['chatmohar', 'Chatmohar', 'Pabna', 'Rajshahi Div.', '6630', 24.2250, 89.2917],
  ['sujanagar', 'Sujanagar', 'Pabna', 'Rajshahi Div.', '6660', 23.9167, 89.4333],

  ['shahjadpur', 'Shahjadpur', 'Sirajganj', 'Rajshahi Div.', '6770', 24.1667, 89.5917],
  ['ullapara', 'Ullapara', 'Sirajganj', 'Rajshahi Div.', '6760', 24.3167, 89.5667],
  ['kazipur', 'Kazipur', 'Sirajganj', 'Rajshahi Div.', '6710', 24.6333, 89.6500],
  ['belkuchi', 'Belkuchi', 'Sirajganj', 'Rajshahi Div.', '6740', 24.3000, 89.7000],
  ['raiganj', 'Raiganj', 'Sirajganj', 'Rajshahi Div.', '6720', 24.5000, 89.5000],

  ['singra', 'Singra', 'Natore', 'Rajshahi Div.', '6450', 24.5000, 89.1417],
  ['baraigram', 'Baraigram', 'Natore', 'Rajshahi Div.', '6430', 24.3000, 89.1667],
  ['lalpur', 'Lalpur', 'Natore', 'Rajshahi Div.', '6420', 24.1833, 88.9750],
  ['gurudaspur', 'Gurudaspur', 'Natore', 'Rajshahi Div.', '6440', 24.3667, 89.2500],

  ['patnitala', 'Patnitala', 'Naogaon', 'Rajshahi Div.', '6540', 25.0500, 88.7333],
  ['mohadevpur', 'Mohadevpur', 'Naogaon', 'Rajshahi Div.', '6530', 24.9167, 88.7417],
  ['manda', 'Manda', 'Naogaon', 'Rajshahi Div.', '6510', 24.7667, 88.6667],
  ['sapahar', 'Sapahar', 'Naogaon', 'Rajshahi Div.', '6560', 25.1250, 88.5833],
  ['dhamoirhat', 'Dhamoirhat', 'Naogaon', 'Rajshahi Div.', '6580', 25.1333, 88.8500],

  ['shibganj_chapai', 'Shibganj (Chapai)', 'Chapai Nawabganj', 'Rajshahi Div.', '6340', 24.6833, 88.1667],
  ['gomastapur', 'Gomastapur', 'Chapai Nawabganj', 'Rajshahi Div.', '6320', 24.8167, 88.2833],
  ['nachole', 'Nachole', 'Chapai Nawabganj', 'Rajshahi Div.', '6310', 24.7333, 88.4167],

  ['panchbibi', 'Panchbibi', 'Joypurhat', 'Rajshahi Div.', '5910', 25.1833, 89.0167],
  ['kalai', 'Kalai', 'Joypurhat', 'Rajshahi Div.', '5930', 25.0667, 89.1833],
  ['akkelpur', 'Akkelpur', 'Joypurhat', 'Rajshahi Div.', '5940', 24.9750, 89.0167],

  ['dumuria', 'Dumuria', 'Khulna', 'Khulna Div.', '9250', 22.8083, 89.4250],
  ['paikgachha', 'Paikgachha', 'Khulna', 'Khulna Div.', '9280', 22.5833, 89.3333],
  ['batiaghata', 'Batiaghata', 'Khulna', 'Khulna Div.', '9260', 22.7417, 89.5167],
  ['dacope', 'Dacope', 'Khulna', 'Khulna Div.', '9270', 22.5750, 89.5083],
  ['koyra', 'Koyra', 'Khulna', 'Khulna Div.', '9290', 22.3417, 89.3000],
  ['phultala', 'Phultala', 'Khulna', 'Khulna Div.', '9210', 22.9750, 89.4583],
  ['rupsa', 'Rupsa', 'Khulna', 'Khulna Div.', '9240', 22.8333, 89.5833],

  ['benapole', 'Benapole', 'Jashore', 'Khulna Div.', '7431', 23.0417, 88.8917],
  ['jhikargachha', 'Jhikargachha', 'Jashore', 'Khulna Div.', '7420', 23.1000, 89.1000],
  ['abhaynagar', 'Abhaynagar', 'Jashore', 'Khulna Div.', '7460', 23.0167, 89.4000],
  ['keshabpur', 'Keshabpur', 'Jashore', 'Khulna Div.', '7450', 22.9083, 89.2167],
  ['manirampur', 'Manirampur', 'Jashore', 'Khulna Div.', '7440', 23.0167, 89.2333],
  ['sharsha', 'Sharsha', 'Jashore', 'Khulna Div.', '7430', 23.0750, 88.9667],

  ['kumarkhali', 'Kumarkhali', 'Kushtia', 'Khulna Div.', '7010', 23.8583, 89.2417],
  ['bheramara', 'Bheramara', 'Kushtia', 'Khulna Div.', '7040', 24.0250, 88.9917],
  ['daulatpur_kushtia', 'Daulatpur (Kushtia)', 'Kushtia', 'Khulna Div.', '7050', 24.0000, 88.8750],
  ['mirpur_kushtia', 'Mirpur (Kushtia)', 'Kushtia', 'Khulna Div.', '7030', 23.9333, 89.0000],

  ['shyamnagar', 'Shyamnagar', 'Satkhira', 'Khulna Div.', '9450', 22.3333, 89.1000],
  ['kaliganj_satkhira', 'Kaliganj (Satkhira)', 'Satkhira', 'Khulna Div.', '9440', 22.4500, 89.0417],
  ['tala', 'Tala', 'Satkhira', 'Khulna Div.', '9420', 22.7500, 89.2500],
  ['kalaroa', 'Kalaroa', 'Satkhira', 'Khulna Div.', '9410', 22.8750, 89.0417],
  ['assasuni', 'Assasuni', 'Satkhira', 'Khulna Div.', '9460', 22.5500, 89.1667],

  ['mongla', 'Mongla', 'Bagerhat', 'Khulna Div.', '9350', 22.4833, 89.6000],
  ['morrelganj', 'Morrelganj', 'Bagerhat', 'Khulna Div.', '9320', 22.4500, 89.8583],
  ['rampal', 'Rampal', 'Bagerhat', 'Khulna Div.', '9340', 22.5667, 89.6667],
  ['fakirhat', 'Fakirhat', 'Bagerhat', 'Khulna Div.', '9370', 22.7833, 89.7083],
  ['sarankhola', 'Sarankhola', 'Bagerhat', 'Khulna Div.', '9330', 22.2917, 89.7917],

  ['kaliganj_jhenaidah', 'Kaliganj (Jhenaidah)', 'Jhenaidah', 'Khulna Div.', '7350', 23.4083, 89.1333],
  ['shailkupa', 'Shailkupa', 'Jhenaidah', 'Khulna Div.', '7320', 23.6833, 89.2500],
  ['kotchandpur', 'Kotchandpur', 'Jhenaidah', 'Khulna Div.', '7330', 23.4083, 89.0167],
  ['maheshpur', 'Maheshpur', 'Jhenaidah', 'Khulna Div.', '7340', 23.3500, 88.9167],

  ['alamdanga', 'Alamdanga', 'Chuadanga', 'Khulna Div.', '7210', 23.7583, 88.9500],
  ['damurhuda', 'Damurhuda', 'Chuadanga', 'Khulna Div.', '7220', 23.6083, 88.7833],
  ['jibannagar', 'Jibannagar', 'Chuadanga', 'Khulna Div.', '7230', 23.4167, 88.8250],

  ['gangni', 'Gangni', 'Meherpur', 'Khulna Div.', '7110', 23.8500, 88.7583],
  ['mujibnagar', 'Mujibnagar', 'Meherpur', 'Khulna Div.', '7102', 23.6667, 88.6000],

  ['mohammadpur_magura', 'Mohammadpur', 'Magura', 'Khulna Div.', '7630', 23.4000, 89.6000],
  ['shalikha', 'Shalikha', 'Magura', 'Khulna Div.', '7620', 23.3000, 89.3833],
  ['sreepur_magura', 'Sreepur (Magura)', 'Magura', 'Khulna Div.', '7610', 23.6000, 89.3833],

  ['lohagara_narail', 'Lohagara (Narail)', 'Narail', 'Khulna Div.', '7510', 23.1833, 89.6500],
  ['kalia', 'Kalia', 'Narail', 'Khulna Div.', '7520', 23.0417, 89.6333],

  ['bakerganj', 'Bakerganj', 'Barishal', 'Barishal Div.', '8280', 22.5500, 90.3333],
  ['gaurnadi', 'Gaurnadi', 'Barishal', 'Barishal Div.', '8230', 22.9667, 90.2250],
  ['mehendiganj', 'Mehendiganj', 'Barishal', 'Barishal Div.', '8270', 22.8167, 90.5333],
  ['muladi', 'Muladi', 'Barishal', 'Barishal Div.', '8250', 22.9167, 90.4167],
  ['banaripara', 'Banaripara', 'Barishal', 'Barishal Div.', '8260', 22.7833, 90.1667],
  ['wazirpur', 'Wazirpur', 'Barishal', 'Barishal Div.', '8220', 22.8083, 90.2417],

  ['char_fasson', 'Char Fasson', 'Bhola', 'Barishal Div.', '8340', 22.1833, 90.7667],
  ['lalmohan', 'Lalmohan', 'Bhola', 'Barishal Div.', '8330', 22.3333, 90.7333],
  ['burhanuddin', 'Burhanuddin', 'Bhola', 'Barishal Div.', '8320', 22.4917, 90.7250],
  ['daulatkhan', 'Daulatkhan', 'Bhola', 'Barishal Div.', '8310', 22.6083, 90.7417],
  ['monpura', 'Monpura', 'Bhola', 'Barishal Div.', '8360', 22.2917, 90.9667],

  ['kalapara', 'Kalapara', 'Patuakhali', 'Barishal Div.', '8650', 21.9833, 90.2417],
  ['kuakata', 'Kuakata', 'Patuakhali', 'Barishal Div.', '8652', 21.8167, 90.1167],
  ['galachipa', 'Galachipa', 'Patuakhali', 'Barishal Div.', '8640', 22.1667, 90.4333],
  ['bauphal', 'Bauphal', 'Patuakhali', 'Barishal Div.', '8620', 22.4167, 90.5083],
  ['dashmina', 'Dashmina', 'Patuakhali', 'Barishal Div.', '8630', 22.2833, 90.5833],

  ['mathbaria', 'Mathbaria', 'Pirojpur', 'Barishal Div.', '8560', 22.2833, 89.9667],
  ['bhandaria', 'Bhandaria', 'Pirojpur', 'Barishal Div.', '8550', 22.4833, 90.0667],
  ['nesarabad', 'Nesarabad (Swarupkati)', 'Pirojpur', 'Barishal Div.', '8520', 22.7500, 90.1000],
  ['nazirpur', 'Nazirpur', 'Pirojpur', 'Barishal Div.', '8540', 22.7167, 89.9667],

  ['amtali', 'Amtali', 'Barguna', 'Barishal Div.', '8710', 22.1333, 90.2250],
  ['patharghata', 'Patharghata', 'Barguna', 'Barishal Div.', '8720', 22.0417, 89.9667],
  ['betagi', 'Betagi', 'Barguna', 'Barishal Div.', '8740', 22.4167, 90.1667],
  ['bamna', 'Bamna', 'Barguna', 'Barishal Div.', '8730', 22.3083, 90.1000],

  ['nalchity', 'Nalchity', 'Jhalokati', 'Barishal Div.', '8420', 22.6333, 90.2750],
  ['rajapur', 'Rajapur', 'Jhalokati', 'Barishal Div.', '8410', 22.5667, 90.1417],
  ['kathalia', 'Kathalia', 'Jhalokati', 'Barishal Div.', '8430', 22.4000, 90.1250],

  ['beanibazar', 'Beanibazar', 'Sylhet', 'Sylhet Div.', '3170', 24.8250, 92.1667],
  ['golapganj', 'Golapganj', 'Sylhet', 'Sylhet Div.', '3160', 24.8583, 92.0167],
  ['bishwanath', 'Bishwanath', 'Sylhet', 'Sylhet Div.', '3130', 24.8333, 91.7500],
  ['zakiganj', 'Zakiganj', 'Sylhet', 'Sylhet Div.', '3190', 24.8750, 92.3667],
  ['kanaighat', 'Kanaighat', 'Sylhet', 'Sylhet Div.', '3180', 25.0083, 92.2667],
  ['gowainghat', 'Gowainghat', 'Sylhet', 'Sylhet Div.', '3150', 25.1000, 91.9833],
  ['companiganj_sylhet', 'Companiganj (Sylhet)', 'Sylhet', 'Sylhet Div.', '3140', 25.0833, 91.7583],
  ['fenchuganj', 'Fenchuganj', 'Sylhet', 'Sylhet Div.', '3116', 24.7000, 91.9500],
  ['jaintiapur', 'Jaintiapur', 'Sylhet', 'Sylhet Div.', '3156', 25.1333, 92.1250],

  ['sreemangal', 'Sreemangal', 'Moulvibazar', 'Sylhet Div.', '3210', 24.3083, 91.7333],
  ['kulaura', 'Kulaura', 'Moulvibazar', 'Sylhet Div.', '3230', 24.5167, 92.0333],
  ['barlekha', 'Barlekha', 'Moulvibazar', 'Sylhet Div.', '3250', 24.7000, 92.2000],
  ['kamalganj', 'Kamalganj', 'Moulvibazar', 'Sylhet Div.', '3220', 24.3583, 91.8583],
  ['rajnagar', 'Rajnagar', 'Moulvibazar', 'Sylhet Div.', '3240', 24.5167, 91.8583],

  ['madhabpur', 'Madhabpur', 'Habiganj', 'Sylhet Div.', '3330', 24.1000, 91.2917],
  ['chunarughat', 'Chunarughat', 'Habiganj', 'Sylhet Div.', '3320', 24.2000, 91.5167],
  ['nabiganj', 'Nabiganj', 'Habiganj', 'Sylhet Div.', '3370', 24.5667, 91.5167],
  ['bahubal', 'Bahubal', 'Habiganj', 'Sylhet Div.', '3310', 24.3667, 91.5417],
  ['ajmiriganj', 'Ajmiriganj', 'Habiganj', 'Sylhet Div.', '3360', 24.5500, 91.2500],

  ['chhatak', 'Chhatak', 'Sunamganj', 'Sylhet Div.', '3080', 25.0417, 91.6750],
  ['jagannathpur', 'Jagannathpur', 'Sunamganj', 'Sylhet Div.', '3060', 24.7667, 91.5417],
  ['tahirpur', 'Tahirpur', 'Sunamganj', 'Sylhet Div.', '3030', 25.0917, 91.1750],
  ['derai', 'Derai', 'Sunamganj', 'Sylhet Div.', '3040', 24.7833, 91.3500],
  ['dharmapasha', 'Dharmapasha', 'Sunamganj', 'Sylhet Div.', '3050', 24.9000, 91.0167],

  ['pirganj_rangpur', 'Pirganj (Rangpur)', 'Rangpur', 'Rangpur Div.', '5470', 25.4167, 89.3167],
  ['mithapukur', 'Mithapukur', 'Rangpur', 'Rangpur Div.', '5460', 25.5667, 89.2833],
  ['badarganj', 'Badarganj', 'Rangpur', 'Rangpur Div.', '5430', 25.6750, 89.0500],
  ['kaunia', 'Kaunia', 'Rangpur', 'Rangpur Div.', '5440', 25.7667, 89.4167],
  ['gangachara', 'Gangachara', 'Rangpur', 'Rangpur Div.', '5410', 25.8500, 89.2167],
  ['taraganj', 'Taraganj', 'Rangpur', 'Rangpur Div.', '5420', 25.8167, 89.0167],

  ['parbatipur', 'Parbatipur', 'Dinajpur', 'Rangpur Div.', '5250', 25.6667, 88.9167],
  ['birampur', 'Birampur', 'Dinajpur', 'Rangpur Div.', '5266', 25.3917, 88.9917],
  ['fulbari_dinajpur', 'Fulbari (Dinajpur)', 'Dinajpur', 'Rangpur Div.', '5260', 25.5000, 88.9500],
  ['birganj', 'Birganj', 'Dinajpur', 'Rangpur Div.', '5220', 25.8583, 88.6500],
  ['setabganj', 'Setabganj', 'Dinajpur', 'Rangpur Div.', '5216', 25.8000, 88.4667],
  ['hakimpur', 'Hakimpur (Hili)', 'Dinajpur', 'Rangpur Div.', '5270', 25.2833, 89.0167],

  ['saidpur', 'Saidpur', 'Nilphamari', 'Rangpur Div.', '5310', 25.7750, 88.8917],
  ['domar', 'Domar', 'Nilphamari', 'Rangpur Div.', '5340', 26.1000, 88.8333],
  ['dimla', 'Dimla', 'Nilphamari', 'Rangpur Div.', '5350', 26.1333, 88.9250],
  ['jaldhaka', 'Jaldhaka', 'Nilphamari', 'Rangpur Div.', '5330', 26.0167, 89.0167],
  ['kishoreganj_nilphamari', 'Kishoreganj (Nilphamari)', 'Nilphamari', 'Rangpur Div.', '5320', 25.9083, 89.0167],

  ['ulipur', 'Ulipur', 'Kurigram', 'Rangpur Div.', '5620', 25.6583, 89.6250],
  ['nageshwari', 'Nageshwari', 'Kurigram', 'Rangpur Div.', '5660', 25.9667, 89.6917],
  ['bhurungamari', 'Bhurungamari', 'Kurigram', 'Rangpur Div.', '5670', 26.1250, 89.6833],
  ['chilmari', 'Chilmari', 'Kurigram', 'Rangpur Div.', '5630', 25.5583, 89.6667],
  ['roumari', 'Roumari', 'Kurigram', 'Rangpur Div.', '5640', 25.5667, 89.8500],

  ['gobindaganj', 'Gobindaganj', 'Gaibandha', 'Rangpur Div.', '5740', 25.1333, 89.3833],
  ['sundarganj', 'Sundarganj', 'Gaibandha', 'Rangpur Div.', '5720', 25.5583, 89.5250],
  ['palashbari', 'Palashbari', 'Gaibandha', 'Rangpur Div.', '5730', 25.2833, 89.3500],
  ['saghata', 'Saghata', 'Gaibandha', 'Rangpur Div.', '5750', 25.1083, 89.5833],

  ['patgram', 'Patgram', 'Lalmonirhat', 'Rangpur Div.', '5540', 26.3500, 89.0167],
  ['hatibandha', 'Hatibandha', 'Lalmonirhat', 'Rangpur Div.', '5530', 26.1167, 89.1333],
  ['kaliganj_lalmonirhat', 'Kaliganj (Lalmonirhat)', 'Lalmonirhat', 'Rangpur Div.', '5520', 25.9750, 89.2167],

  ['pirganj_thakurgaon', 'Pirganj (Thakurgaon)', 'Thakurgaon', 'Rangpur Div.', '5110', 25.8500, 88.3667],
  ['ranisankail', 'Ranisankail', 'Thakurgaon', 'Rangpur Div.', '5120', 25.8833, 88.2667],
  ['baliadangi', 'Baliadangi', 'Thakurgaon', 'Rangpur Div.', '5140', 26.1000, 88.2667],

  ['tetulia', 'Tetulia', 'Panchagarh', 'Rangpur Div.', '5030', 26.4917, 88.3500],
  ['boda', 'Boda', 'Panchagarh', 'Rangpur Div.', '5010', 26.2083, 88.5583],
  ['debiganj', 'Debiganj', 'Panchagarh', 'Rangpur Div.', '5020', 26.1167, 88.7583],
  ['atwari', 'Atwari', 'Panchagarh', 'Rangpur Div.', '5040', 26.3083, 88.4583],

  ['trishal', 'Trishal', 'Mymensingh', 'Mymensingh Div.', '2220', 24.5833, 90.3917],
  ['bhaluka', 'Bhaluka', 'Mymensingh', 'Mymensingh Div.', '2240', 24.3750, 90.3750],
  ['muktagachha', 'Muktagachha', 'Mymensingh', 'Mymensingh Div.', '2210', 24.7583, 90.2667],
  ['gaffargaon', 'Gaffargaon', 'Mymensingh', 'Mymensingh Div.', '2230', 24.4333, 90.5583],
  ['fulbaria_mymensingh', 'Fulbaria', 'Mymensingh', 'Mymensingh Div.', '2216', 24.6333, 90.2667],
  ['ishwarganj', 'Ishwarganj', 'Mymensingh', 'Mymensingh Div.', '2280', 24.6833, 90.6000],
  ['haluaghat', 'Haluaghat', 'Mymensingh', 'Mymensingh Div.', '2260', 25.1250, 90.3500],
  ['nandail', 'Nandail', 'Mymensingh', 'Mymensingh Div.', '2290', 24.5667, 90.6833],

  ['sarishabari', 'Sarishabari', 'Jamalpur', 'Mymensingh Div.', '2050', 24.7500, 89.8333],
  ['islampur', 'Islampur', 'Jamalpur', 'Mymensingh Div.', '2020', 25.0833, 89.7917],
  ['dewanganj', 'Dewanganj', 'Jamalpur', 'Mymensingh Div.', '2030', 25.1583, 89.7500],
  ['melandaha', 'Melandaha', 'Jamalpur', 'Mymensingh Div.', '2010', 24.9667, 89.8333],
  ['madarganj', 'Madarganj', 'Jamalpur', 'Mymensingh Div.', '2040', 24.8917, 89.7500],

  ['durgapur_netrokona', 'Durgapur', 'Netrokona', 'Mymensingh Div.', '2420', 25.1250, 90.6833],
  ['kendua', 'Kendua', 'Netrokona', 'Mymensingh Div.', '2480', 24.6500, 90.8417],
  ['mohanganj', 'Mohanganj', 'Netrokona', 'Mymensingh Div.', '2446', 24.8667, 90.9667],
  ['kalmakanda', 'Kalmakanda', 'Netrokona', 'Mymensingh Div.', '2430', 25.0833, 90.8917],
  ['purbadhala', 'Purbadhala', 'Netrokona', 'Mymensingh Div.', '2410', 24.9333, 90.6000],

  ['nalitabari', 'Nalitabari', 'Sherpur', 'Mymensingh Div.', '2110', 25.0833, 90.2000],
  ['nakla', 'Nakla', 'Sherpur', 'Mymensingh Div.', '2150', 24.9833, 90.1833],
  ['sreebardi', 'Sreebardi', 'Sherpur', 'Mymensingh Div.', '2130', 25.1500, 90.0083],
  ['jhenaigati', 'Jhenaigati', 'Sherpur', 'Mymensingh Div.', '2120', 25.1833, 90.0667],
];

export const UPAZILA_OFFICES: readonly PostalCity[] = BANGLADESH_UPAZILA_TUPLES.map(
  ([id, name, district, region, postCode, lat, lng]) => ({
    id,
    name,
    district,
    region,
    postCode,
    lat,
    lng,
    landmass: 'eurasia_south',
    tier: 'upazila',
  })
);

export const CITIES: readonly PostalCity[] = [...CORE_CITIES, ...UPAZILA_OFFICES];

export const CITY_MAP: Record<string, PostalCity> = Object.fromEntries(
  CITIES.map((city) => [city.id, city])
);

export function getCityById(id: string): PostalCity {
  return CITY_MAP[id] ?? CITIES[0];
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function findNearestCityByCoords(
  lat: number,
  lng: number
): { city: PostalCity; distanceKm: number } {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { city: CITIES[0], distanceKm: 0 };
  }
  let bestCity = CITIES[0];
  let bestDistKm = Number.POSITIVE_INFINITY;
  const lat1 = toRad(lat);

  for (const city of CITIES) {
    const dLat = toRad(city.lat - lat);
    const dLng = toRad(city.lng - lng);
    const lat2 = toRad(city.lat);
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);
    const a = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
    const distKm = 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
    if (distKm < bestDistKm) {
      bestDistKm = distKm;
      bestCity = city;
    }
  }

  return {
    city: bestCity,
    distanceKm: Math.round(bestDistKm * 10) / 10,
  };
}
