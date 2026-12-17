import type { Place } from "@/weather/types";

/** مدن جاهزة حتى يعمل البحث فورًا حتى لو تعذّر الوصول إلى خدمة التكويد. */
type Seed = [string, string, string, string, number, number, number, string[]?];

const SEEDS: Seed[] = [
  ["Muscat", "مسقط", "Oman", "سلطنة عمان", 23.588, 58.383, 1560000],
  ["Seeb", "السيب", "Oman", "سلطنة عمان", 23.67, 58.189, 470000],
  ["Salalah", "صلالة", "Oman", "سلطنة عمان", 17.015, 54.092, 330000],
  ["Sohar", "صحار", "Oman", "سلطنة عمان", 24.347, 56.709, 230000],
  ["Nizwa", "نزوى", "Oman", "سلطنة عمان", 22.933, 57.533, 110000],
  ["Sur", "صور", "Oman", "سلطنة عمان", 22.566, 59.529, 120000],
  ["Ibri", "عبري", "Oman", "سلطنة عمان", 23.226, 56.516, 160000],
  ["Buraimi", "البريمي", "Oman", "سلطنة عمان", 24.251, 55.793, 110000],
  ["Duqm", "الدقم", "Oman", "سلطنة عمان", 19.661, 57.704, 20000],
  ["Khasab", "خصب", "Oman", "سلطنة عمان", 26.18, 56.247, 18000],
  // South Ash Sharqiyah wilayat; coordinates near its main settlement,
  // not a guessed street address. Distinct aliases share one result.
  ["Al Kamil Wal Wafi", "الكامل والوافي", "Oman", "سلطنة عمان",
   22.2201, 59.2001, 38543, ["الكامل", "الوافي", "الكامل و الوافي",
     "ولاية الكامل والوافي", "Al Kamil", "Al Wafi",
     "Al Kamil Wa Al Wafi", "Al Kamil W'al Wafi", "Al Kamil Wal-Wafi"]],
  ["Dubai", "دبي", "United Arab Emirates", "الإمارات", 25.205, 55.271, 3600000],
  ["Abu Dhabi", "أبوظبي", "United Arab Emirates", "الإمارات", 24.454, 54.377, 1500000],
  ["Sharjah", "الشارقة", "United Arab Emirates", "الإمارات", 25.346, 55.421, 1800000],
  ["Ajman", "عجمان", "United Arab Emirates", "الإمارات", 25.405, 55.513, 490000],
  ["Ras Al Khaimah", "رأس الخيمة", "United Arab Emirates", "الإمارات", 25.789, 55.943, 350000],
  ["Fujairah", "الفجيرة", "United Arab Emirates", "الإمارات", 25.129, 56.334, 250000],
  ["Al Ain", "العين", "United Arab Emirates", "الإمارات", 24.207, 55.744, 770000],
  ["Doha", "الدوحة", "Qatar", "قطر", 25.286, 51.534, 2400000],
  ["Manama", "المنامة", "Bahrain", "البحرين", 26.228, 50.586, 700000],
  ["Kuwait City", "الكويت", "Kuwait", "الكويت", 29.375, 47.978, 3000000],
  ["Riyadh", "الرياض", "Saudi Arabia", "السعودية", 24.714, 46.675, 7600000],
  ["Jeddah", "جدة", "Saudi Arabia", "السعودية", 21.543, 39.173, 4700000],
  ["Mecca", "مكة", "Saudi Arabia", "السعودية", 21.389, 39.857, 2400000],
  ["Medina", "المدينة", "Saudi Arabia", "السعودية", 24.468, 39.614, 1500000],
  ["Dammam", "الدمام", "Saudi Arabia", "السعودية", 26.434, 50.103, 1300000],
  ["Khobar", "الخبر", "Saudi Arabia", "السعودية", 26.279, 50.208, 580000],
  ["Taif", "الطائف", "Saudi Arabia", "السعودية", 21.437, 40.513, 700000],
  ["Abha", "أبها", "Saudi Arabia", "السعودية", 18.217, 42.505, 420000],
  ["Tabuk", "تبوك", "Saudi Arabia", "السعودية", 28.384, 36.567, 670000],
  ["Cairo", "القاهرة", "Egypt", "مصر", 30.044, 31.236, 21000000],
  ["Alexandria", "الإسكندرية", "Egypt", "مصر", 31.2, 29.919, 5400000],
  ["Giza", "الجيزة", "Egypt", "مصر", 30.013, 31.209, 4400000],
  ["Sharm El Sheikh", "شرم الشيخ", "Egypt", "مصر", 27.915, 34.33, 73000],
  ["Hurghada", "الغردقة", "Egypt", "مصر", 27.258, 33.812, 250000],
  ["Amman", "عمان", "Jordan", "الأردن", 31.956, 35.945, 4000000],
  ["Aqaba", "العقبة", "Jordan", "الأردن", 29.532, 35.007, 200000],
  ["Jerusalem", "القدس", "Palestine", "فلسطين", 31.769, 35.216, 970000],
  ["Gaza", "غزة", "Palestine", "فلسطين", 31.501, 34.467, 590000],
  ["Beirut", "بيروت", "Lebanon", "لبنان", 33.893, 35.502, 2400000],
  ["Damascus", "دمشق", "Syria", "سوريا", 33.513, 36.292, 2500000],
  ["Aleppo", "حلب", "Syria", "سوريا", 36.202, 37.134, 1900000],
  ["Baghdad", "بغداد", "Iraq", "العراق", 33.315, 44.366, 8100000],
  ["Basra", "البصرة", "Iraq", "العراق", 30.526, 47.774, 1400000],
  ["Erbil", "أربيل", "Iraq", "العراق", 36.191, 44.009, 1500000],
  ["Mosul", "الموصل", "Iraq", "العراق", 36.34, 43.13, 1700000],
  ["Sanaa", "صنعاء", "Yemen", "اليمن", 15.369, 44.191, 2900000],
  ["Aden", "عدن", "Yemen", "اليمن", 12.78, 45.037, 860000],
  ["Khartoum", "الخرطوم", "Sudan", "السودان", 15.501, 32.56, 5300000],
  ["Tunis", "تونس", "Tunisia", "تونس", 36.807, 10.181, 2300000],
  ["Algiers", "الجزائر", "Algeria", "الجزائر", 36.754, 3.059, 3400000],
  ["Oran", "وهران", "Algeria", "الجزائر", 35.698, -0.634, 1500000],
  ["Casablanca", "الدار البيضاء", "Morocco", "المغرب", 33.573, -7.59, 3700000],
  ["Rabat", "الرباط", "Morocco", "المغرب", 34.021, -6.836, 1800000],
  ["Marrakesh", "مراكش", "Morocco", "المغرب", 31.63, -8.009, 1000000],
  ["Tangier", "طنجة", "Morocco", "المغرب", 35.767, -5.8, 1200000],
  ["Tripoli", "طرابلس", "Libya", "ليبيا", 32.888, 13.191, 1200000],
  ["Benghazi", "بنغازي", "Libya", "ليبيا", 32.12, 20.086, 630000],
  ["London", "لندن", "United Kingdom", "المملكة المتحدة", 51.507, -0.128, 9000000],
  ["Manchester", "مانشستر", "United Kingdom", "المملكة المتحدة", 53.481, -2.242, 2700000],
  ["Birmingham", "برمنغهام", "United Kingdom", "المملكة المتحدة", 52.48, -1.903, 2600000],
  ["Edinburgh", "إدنبرة", "United Kingdom", "المملكة المتحدة", 55.953, -3.189, 530000],
  ["Glasgow", "غلاسكو", "United Kingdom", "المملكة المتحدة", 55.861, -4.25, 1600000],
  ["Dublin", "دبلن", "Ireland", "أيرلندا", 53.35, -6.26, 1400000],
  ["Paris", "باريس", "France", "فرنسا", 48.857, 2.352, 11000000],
  ["Lyon", "ليون", "France", "فرنسا", 45.764, 4.836, 1700000],
  ["Marseille", "مارسيليا", "France", "فرنسا", 43.297, 5.381, 1600000],
  ["Berlin", "برلين", "Germany", "ألمانيا", 52.52, 13.405, 3700000],
  ["Munich", "ميونخ", "Germany", "ألمانيا", 48.137, 11.575, 1500000],
  ["Frankfurt", "فرانكفورت", "Germany", "ألمانيا", 50.111, 8.682, 750000],
  ["Rome", "روما", "Italy", "إيطاليا", 41.903, 12.496, 4300000],
  ["Milan", "ميلانو", "Italy", "إيطاليا", 45.464, 9.19, 3100000],
  ["Madrid", "مدريد", "Spain", "إسبانيا", 40.417, -3.704, 6700000],
  ["Barcelona", "برشلونة", "Spain", "إسبانيا", 41.388, 2.159, 5500000],
  ["Lisbon", "لشبونة", "Portugal", "البرتغال", 38.722, -9.139, 2900000],
  ["Amsterdam", "أمستردام", "Netherlands", "هولندا", 52.373, 4.893, 2500000],
  ["Brussels", "بروكسل", "Belgium", "بلجيكا", 50.847, 4.357, 2100000],
  ["Vienna", "فيينا", "Austria", "النمسا", 48.208, 16.373, 1900000],
  ["Zurich", "زيورخ", "Switzerland", "سويسرا", 47.377, 8.54, 1400000],
  ["Geneva", "جنيف", "Switzerland", "سويسرا", 46.204, 6.143, 600000],
  ["Stockholm", "ستوكهولم", "Sweden", "السويد", 59.329, 18.069, 1600000],
  ["Oslo", "أوسلو", "Norway", "النرويج", 59.913, 10.752, 1000000],
  ["Copenhagen", "كوبنهاغن", "Denmark", "الدنمارك", 55.676, 12.568, 1300000],
  ["Helsinki", "هلسنكي", "Finland", "فنلندا", 60.17, 24.938, 1300000],
  ["Warsaw", "وارسو", "Poland", "بولندا", 52.23, 21.012, 1800000],
  ["Prague", "براغ", "Czechia", "التشيك", 50.076, 14.438, 1300000],
  ["Athens", "أثينا", "Greece", "اليونان", 37.984, 23.728, 3100000],
  ["Istanbul", "إسطنبول", "Turkey", "تركيا", 41.013, 28.955, 15500000],
  ["Ankara", "أنقرة", "Turkey", "تركيا", 39.933, 32.86, 5700000],
  ["Moscow", "موسكو", "Russia", "روسيا", 55.756, 37.617, 12500000],
  ["Saint Petersburg", "سانت بطرسبرغ", "Russia", "روسيا", 59.939, 30.316, 5400000],
  ["Kyiv", "كييف", "Ukraine", "أوكرانيا", 50.45, 30.524, 2900000],
  ["New York", "نيويورك", "United States", "الولايات المتحدة", 40.713, -74.006, 18800000],
  ["Los Angeles", "لوس أنجلوس", "United States", "الولايات المتحدة", 34.052, -118.244, 12500000],
  ["Chicago", "شيكاغو", "United States", "الولايات المتحدة", 41.878, -87.63, 8900000],
  ["Houston", "هيوستن", "United States", "الولايات المتحدة", 29.76, -95.37, 7100000],
  ["Miami", "ميامي", "United States", "الولايات المتحدة", 25.762, -80.192, 6100000],
  ["San Francisco", "سان فرانسيسكو", "United States", "الولايات المتحدة", 37.775, -122.419, 3300000],
  ["Washington", "واشنطن", "United States", "الولايات المتحدة", 38.907, -77.037, 5400000],
  ["Boston", "بوسطن", "United States", "الولايات المتحدة", 42.36, -71.059, 4300000],
  ["Seattle", "سياتل", "United States", "الولايات المتحدة", 47.606, -122.332, 3400000],
  ["Toronto", "تورونتو", "Canada", "كندا", 43.653, -79.383, 6200000],
  ["Vancouver", "فانكوفر", "Canada", "كندا", 49.283, -123.121, 2600000],
  ["Montreal", "مونتريال", "Canada", "كندا", 45.502, -73.567, 4200000],
  ["Mexico City", "مكسيكو", "Mexico", "المكسيك", 19.433, -99.133, 21800000],
  ["Sao Paulo", "ساو باولو", "Brazil", "البرازيل", -23.551, -46.633, 22000000],
  ["Rio de Janeiro", "ريو دي جانيرو", "Brazil", "البرازيل", -22.907, -43.173, 13400000],
  ["Buenos Aires", "بوينس آيرس", "Argentina", "الأرجنتين", -34.604, -58.382, 15300000],
  ["Lima", "ليما", "Peru", "بيرو", -12.046, -77.043, 10700000],
  ["Bogota", "بوغوتا", "Colombia", "كولومبيا", 4.711, -74.072, 11000000],
  ["Santiago", "سانتياغو", "Chile", "تشيلي", -33.449, -70.669, 6800000],
  ["Cape Town", "كيب تاون", "South Africa", "جنوب أفريقيا", -33.925, 18.424, 4600000],
  ["Johannesburg", "جوهانسبرغ", "South Africa", "جنوب أفريقيا", -26.205, 28.05, 5800000],
  ["Nairobi", "نيروبي", "Kenya", "كينيا", -1.292, 36.822, 4700000],
  ["Lagos", "لاغوس", "Nigeria", "نيجيريا", 6.455, 3.394, 15400000],
  ["Accra", "أكرا", "Ghana", "غانا", 5.603, -0.187, 2500000],
  ["Addis Ababa", "أديس أبابا", "Ethiopia", "إثيوبيا", 9.025, 38.747, 5400000],
  ["Tokyo", "طوكيو", "Japan", "اليابان", 35.682, 139.759, 37400000],
  ["Osaka", "أوساكا", "Japan", "اليابان", 34.694, 135.502, 19100000],
  ["Seoul", "سيول", "South Korea", "كوريا الجنوبية", 37.567, 126.978, 25600000],
  ["Beijing", "بكين", "China", "الصين", 39.904, 116.407, 21500000],
  ["Shanghai", "شنغهاي", "China", "الصين", 31.23, 121.474, 27800000],
  ["Hong Kong", "هونغ كونغ", "China", "الصين", 22.32, 114.169, 7500000],
  ["Taipei", "تايبيه", "Taiwan", "تايوان", 25.038, 121.564, 2700000],
  ["Singapore", "سنغافورة", "Singapore", "سنغافورة", 1.352, 103.82, 5900000],
  ["Bangkok", "بانكوك", "Thailand", "تايلاند", 13.756, 100.502, 17500000],
  ["Kuala Lumpur", "كوالالمبور", "Malaysia", "ماليزيا", 3.139, 101.687, 8200000],
  ["Jakarta", "جاكرتا", "Indonesia", "إندونيسيا", -6.175, 106.827, 34500000],
  ["Manila", "مانيلا", "Philippines", "الفلبين", 14.599, 120.984, 13900000],
  ["Hanoi", "هانوي", "Vietnam", "فيتنام", 21.028, 105.854, 8000000],
  ["Mumbai", "مومباي", "India", "الهند", 19.076, 72.878, 20600000],
  ["Delhi", "دلهي", "India", "الهند", 28.614, 77.209, 32000000],
  ["Galway", "غالواي", "Ireland", "أيرلندا", 53.274, -9.049, 85000, ["غالوي", "جالواي"]],
  ["Brest", "بريست", "France", "فرنسا", 48.39, -4.486, 140000, ["برست"]],
  ["Nantes", "نانت", "France", "فرنسا", 47.218, -1.554, 320000],
  ["Bangalore", "بنغالور", "India", "الهند", 12.972, 77.594, 12700000],
  ["Kolkata", "كلكتا", "India", "الهند", 22.573, 88.364, 15100000],
  ["Karachi", "كراتشي", "Pakistan", "باكستان", 24.861, 67.01, 16100000],
  ["Lahore", "لاهور", "Pakistan", "باكستان", 31.55, 74.344, 13000000],
  ["Islamabad", "إسلام آباد", "Pakistan", "باكستان", 33.693, 73.068, 1100000],
  ["Dhaka", "دكا", "Bangladesh", "بنغلاديش", 23.811, 90.413, 22400000],
  ["Colombo", "كولومبو", "Sri Lanka", "سريلانكا", 6.927, 79.861, 2400000],
  ["Tehran", "طهران", "Iran", "إيران", 35.689, 51.389, 9500000],
  ["Mashhad", "مشهد", "Iran", "إيران", 36.26, 59.616, 3000000],
  ["Isfahan", "أصفهان", "Iran", "إيران", 32.654, 51.668, 2100000],
  ["Shiraz", "شيراز", "Iran", "إيران", 29.592, 52.584, 1900000],
  ["Kabul", "كابل", "Afghanistan", "أفغانستان", 34.555, 69.208, 4600000],
  ["Tashkent", "طشقند", "Uzbekistan", "أوزبكستان", 41.3, 69.24, 2600000],
  ["Baku", "باكو", "Azerbaijan", "أذربيجان", 40.41, 49.868, 2300000],
  ["Sydney", "سيدني", "Australia", "أستراليا", -33.869, 151.209, 5300000],
  ["Melbourne", "ملبورن", "Australia", "أستراليا", -37.814, 144.963, 5100000],
  ["Auckland", "أوكلاند", "New Zealand", "نيوزيلندا", -36.849, 174.763, 1700000],
  ["Reykjavik", "ريكيافيك", "Iceland", "آيسلندا", 64.147, -21.94, 230000],
];

/** Ranked label points from the bundled city index, without network lookups. */
export const mapCityPoints = SEEDS.map(([nameEn, name, , , lat, lon, population]) =>
  ({ nameEn, name, lat, lon, population })).sort((a, b) => b.population - a.population);

function fold(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640\u200c\u200d\u200e\u200f\ufeff]/g, "")
    .replace(/[أإآٱٲ]/g, "ا")
    .replace(/[ىيئىیېے]/g, "ي")
    .replace(/[كکڪ]/g, "ك")
    .replace(/[ةهھہە]/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/\s+/g, "");
}

export function normalizePlaceQuery(query: string): string {
  return query
    .normalize("NFKC")
    .trim()
    .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640\u200c\u200d\u200e\u200f\ufeff]/g, "")
    .replace(/[أإآٱٲ]/g, "ا")
    .replace(/[ىيئىیېے]/g, "ي")
    .replace(/[كکڪ]/g, "ك")
    .replace(/[ةهھہە]/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/\s+/g, " ");
}

export function searchLocal(query: string): Place[] {
  const [city, ...qualifiers] = query.split(/[,،]/);
  const q = fold(city ?? "");
  const countryQuery = fold(qualifiers.join(" "));
  if (q.length < 2) return [];
  const ranked = SEEDS.map((row) => {
    const [en, ar, country, countryAr, lat, lon, pop] = row;
    // Only actual city/settlement name aliases. Matching each city's
    // country caused unrelated rows for short Arabic queries.
    const fields = [en, ar, ...(row[7] ?? [])].map(fold);
    const stem = q.length > 2 ? q.slice(0, -1) : "";
    let score = 0;
    if (countryQuery && ![country, countryAr].some(name => fold(name).startsWith(countryQuery))) {
      return { row, score, pop, lat, lon };
    }
    for (const field of fields) {
      if (field === q) score = Math.max(score, 100);
      else if (field.startsWith(q)) score = Math.max(score, 80);
      else if (field.includes(q)) score = Math.max(score, 40);
      else if (stem && field.startsWith(stem) && field.length <= q.length && Math.abs(field.length - q.length) <= 1) score = Math.max(score, 70);
    }
    return { row, score, pop, lat, lon };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.pop - a.pop);
  return ranked.slice(0, 8).map(({ row }) => {
    const [en, ar, country, countryAr, lat, lon] = row;
    return {
      id: `${lat.toFixed(2)},${lon.toFixed(2)}`,
      name: ar,
      nameEn: en,
      aliases: row[7] ?? [],
      country: countryAr,
      countryEn: country,
      admin: "",
      lat,
      lon,
      primary: false,
    };
  });
}
