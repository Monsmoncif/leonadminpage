export type UaePlaceCategory = "Airport" | "Hotel" | "Mall" | "Residence" | "Area" | "Office";

export interface DeliveryLocationSuggestion {
  name: string;
  area: string;
  category: UaePlaceCategory;
  fullAddress: string;
  source?: "curated" | "ai";
  keywords?: string[];
}

export const CURATED_UAE_LOCATIONS: DeliveryLocationSuggestion[] = [
  // Airports
  {
    name: "Dubai International Airport (DXB) — Terminal 1",
    area: "Al Garhoud, Dubai, UAE",
    category: "Airport",
    fullAddress: "Dubai International Airport (DXB) — Terminal 1, Dubai",
    source: "curated",
    keywords: ["dxb", "t1", "terminal 1", "airport", "مطار دبي", "مبنى 1"],
  },
  {
    name: "Dubai International Airport (DXB) — Terminal 2",
    area: "Al Garhoud, Dubai, UAE",
    category: "Airport",
    fullAddress: "Dubai International Airport (DXB) — Terminal 2, Dubai",
    source: "curated",
    keywords: ["dxb", "t2", "terminal 2", "flydubai", "airport", "مطار دبي", "مبنى 2"],
  },
  {
    name: "Dubai International Airport (DXB) — Terminal 3",
    area: "Emirates Terminal, Al Garhoud, Dubai, UAE",
    category: "Airport",
    fullAddress: "Dubai International Airport (DXB) — Terminal 3, Dubai",
    source: "curated",
    keywords: ["dxb", "t3", "terminal 3", "emirates", "airport", "مطار دبي", "مبنى 3"],
  },
  {
    name: "Al Maktoum International Airport (DWC)",
    area: "Dubai South, Dubai, UAE",
    category: "Airport",
    fullAddress: "Al Maktoum International Airport (DWC), Dubai South",
    source: "curated",
    keywords: ["dwc", "dubai south", "vip terminal", "jetex", "مطار آل مكتوم"],
  },
  {
    name: "Zayed International Airport (AUH) — Terminal A",
    area: "Abu Dhabi, UAE",
    category: "Airport",
    fullAddress: "Zayed International Airport (AUH) — Terminal A, Abu Dhabi",
    source: "curated",
    keywords: ["auh", "abu dhabi airport", "مطار أبوظبي"],
  },
  {
    name: "Sharjah International Airport (SHJ)",
    area: "Sharjah, UAE",
    category: "Airport",
    fullAddress: "Sharjah International Airport (SHJ), Sharjah",
    source: "curated",
    keywords: ["shj", "sharjah airport", "مطار الشارقة"],
  },

  // Iconic Luxury Hotels in Dubai
  {
    name: "Burj Al Arab Jumeirah",
    area: "Umm Suqeim 3, Jumeirah St, Dubai",
    category: "Hotel",
    fullAddress: "Burj Al Arab Jumeirah, Umm Suqeim, Dubai",
    source: "curated",
    keywords: ["burj al arab", "jumeirah", "برج العرب"],
  },
  {
    name: "Atlantis, The Palm",
    area: "Crescent Rd, Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "Atlantis The Palm, Crescent Rd, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["atlantis", "palm", "أتلانتس", "النخلة"],
  },
  {
    name: "Atlantis The Royal",
    area: "Crescent Rd, Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "Atlantis The Royal, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["atlantis royal", "palm", "أتلانتس رويال"],
  },
  {
    name: "Armani Hotel Dubai (Burj Khalifa)",
    area: "1 Sheikh Mohammed bin Rashid Blvd, Downtown Dubai",
    category: "Hotel",
    fullAddress: "Armani Hotel Dubai, Burj Khalifa, Downtown Dubai",
    source: "curated",
    keywords: ["armani", "burj khalifa", "downtown", "برج خليفة", "أرماني"],
  },
  {
    name: "Address Downtown",
    area: "Sheikh Mohammed bin Rashid Blvd, Downtown Dubai",
    category: "Hotel",
    fullAddress: "Address Downtown, Downtown Dubai",
    source: "curated",
    keywords: ["address downtown", "العنوان وسط المدينة"],
  },
  {
    name: "Address Sky View",
    area: "Sheikh Mohammed bin Rashid Blvd, Downtown Dubai",
    category: "Hotel",
    fullAddress: "Address Sky View, Downtown Dubai",
    source: "curated",
    keywords: ["address sky view", "skyview", "downtown"],
  },
  {
    name: "Address Beach Resort",
    area: "Al Mamsha St, JBR, Dubai Marina",
    category: "Hotel",
    fullAddress: "Address Beach Resort, JBR, Dubai",
    source: "curated",
    keywords: ["address beach", "jbr", "marina"],
  },
  {
    name: "Address Dubai Marina",
    area: "Al Marsa St, Dubai Marina",
    category: "Hotel",
    fullAddress: "Address Dubai Marina, Dubai Marina",
    source: "curated",
    keywords: ["address marina", "marina mall"],
  },
  {
    name: "FIVE Palm Jumeirah Hotel",
    area: "No. 1 Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "FIVE Palm Jumeirah Hotel, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["five palm", "5 palm", "فايف النخلة"],
  },
  {
    name: "FIVE Jumeirah Village (JVC)",
    area: "Jumeirah Village Circle, Dubai",
    category: "Hotel",
    fullAddress: "FIVE Jumeirah Village, JVC, Dubai",
    source: "curated",
    keywords: ["five jvc", "jumeirah village"],
  },
  {
    name: "FIVE LUXE JBR",
    area: "The Walk, Jumeirah Beach Residence (JBR), Dubai",
    category: "Hotel",
    fullAddress: "FIVE LUXE JBR, The Walk, JBR, Dubai",
    source: "curated",
    keywords: ["five luxe", "jbr"],
  },
  {
    name: "Bvlgari Resort Dubai",
    area: "Jumeirah Bay Island, Jumeirah 2, Dubai",
    category: "Hotel",
    fullAddress: "Bvlgari Resort Dubai, Jumeirah Bay Island, Dubai",
    source: "curated",
    keywords: ["bulgari", "bvlgari", "jumeirah bay", "بولغاري"],
  },
  {
    name: "Four Seasons Resort Dubai at Jumeirah Beach",
    area: "Jumeirah Beach Rd, Jumeirah 2, Dubai",
    category: "Hotel",
    fullAddress: "Four Seasons Resort Dubai, Jumeirah Beach, Dubai",
    source: "curated",
    keywords: ["four seasons", "jumeirah", "فور سيزونز"],
  },
  {
    name: "Four Seasons Hotel Dubai DIFC",
    area: "Gate Village Building 9, DIFC, Dubai",
    category: "Hotel",
    fullAddress: "Four Seasons Hotel DIFC, Gate Village, Dubai",
    source: "curated",
    keywords: ["four seasons difc", "difc"],
  },
  {
    name: "Mandarin Oriental Jumeira, Dubai",
    area: "Jumeirah Beach Rd, Jumeirah 1, Dubai",
    category: "Hotel",
    fullAddress: "Mandarin Oriental Jumeira, Jumeirah 1, Dubai",
    source: "curated",
    keywords: ["mandarin oriental", "jumeirah"],
  },
  {
    name: "The Ritz-Carlton, Dubai (JBR)",
    area: "The Walk, JBR, Dubai Marina",
    category: "Hotel",
    fullAddress: "The Ritz-Carlton Dubai, The Walk, JBR, Dubai",
    source: "curated",
    keywords: ["ritz carlton", "jbr", "ريتز كارلتون"],
  },
  {
    name: "The Ritz-Carlton, DIFC",
    area: "Gate Village, DIFC, Dubai",
    category: "Hotel",
    fullAddress: "The Ritz-Carlton, DIFC, Dubai",
    source: "curated",
    keywords: ["ritz difc", "difc"],
  },
  {
    name: "One&Only Royal Mirage",
    area: "King Salman Bin Abdulaziz Al Saud St, Dubai Marina",
    category: "Hotel",
    fullAddress: "One&Only Royal Mirage, Al Sufouh, Dubai",
    source: "curated",
    keywords: ["one and only", "royal mirage"],
  },
  {
    name: "One&Only The Palm",
    area: "West Crescent, Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "One&Only The Palm, West Crescent, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["one and only palm", "west crescent"],
  },
  {
    name: "W Dubai — The Palm",
    area: "West Crescent, Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "W Dubai — The Palm, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["w dubai", "w palm"],
  },
  {
    name: "W Dubai — Mina Seyahi",
    area: "King Salman Bin Abdulaziz Al Saud St, Dubai Marina",
    category: "Hotel",
    fullAddress: "W Dubai — Mina Seyahi, Dubai Marina",
    source: "curated",
    keywords: ["w mina seyahi", "marina"],
  },
  {
    name: "Waldorf Astoria Dubai Palm Jumeirah",
    area: "Crescent East, Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "Waldorf Astoria, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["waldorf", "palm"],
  },
  {
    name: "SLS Dubai Hotel & Residences",
    area: "Marasi Dr, Business Bay, Dubai",
    category: "Hotel",
    fullAddress: "SLS Dubai Hotel & Residences, Business Bay, Dubai",
    source: "curated",
    keywords: ["sls", "business bay"],
  },
  {
    name: "JW Marriott Marquis Hotel Dubai",
    area: "Sheikh Zayed Rd, Business Bay, Dubai",
    category: "Hotel",
    fullAddress: "JW Marriott Marquis Hotel, Business Bay, Dubai",
    source: "curated",
    keywords: ["jw marriott", "marquis", "business bay"],
  },
  {
    name: "Rixos Premium Dubai JBR",
    area: "The Walk, JBR, Dubai",
    category: "Hotel",
    fullAddress: "Rixos Premium Dubai, JBR, Dubai",
    source: "curated",
    keywords: ["rixos", "jbr", "ريكسوس"],
  },
  {
    name: "Raffles The Palm Dubai",
    area: "West Crescent, Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "Raffles The Palm, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["raffles", "palm"],
  },
  {
    name: "Palace Downtown",
    area: "Sheikh Mohammed bin Rashid Blvd, Downtown Dubai",
    category: "Hotel",
    fullAddress: "Palace Downtown, Downtown Dubai",
    source: "curated",
    keywords: ["palace downtown", "بالاس"],
  },
  {
    name: "Sofitel Dubai Downtown",
    area: "Sheikh Zayed Rd, Downtown Dubai",
    category: "Hotel",
    fullAddress: "Sofitel Dubai Downtown, Sheikh Zayed Rd, Dubai",
    source: "curated",
    keywords: ["sofitel", "downtown"],
  },
  {
    name: "Sofitel Dubai The Palm",
    area: "East Crescent Rd, Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "Sofitel Dubai The Palm, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["sofitel palm", "palm"],
  },
  {
    name: "Fairmont The Palm",
    area: "Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "Fairmont The Palm, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["fairmont", "palm"],
  },
  {
    name: "The St. Regis Downtown Dubai",
    area: "Marasi Dr, Business Bay, Dubai",
    category: "Hotel",
    fullAddress: "The St. Regis Downtown Dubai, Marasi Dr, Dubai",
    source: "curated",
    keywords: ["st regis", "saint regis", "downtown"],
  },
  {
    name: "The St. Regis Dubai, The Palm",
    area: "Nakheel Mall, Palm Jumeirah, Dubai",
    category: "Hotel",
    fullAddress: "The St. Regis Dubai, The Palm, Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["st regis palm", "nakheel"],
  },
  {
    name: "Kempinski Hotel Mall of the Emirates",
    area: "Sheikh Zayed Rd, Al Barsha 1, Dubai",
    category: "Hotel",
    fullAddress: "Kempinski Hotel Mall of the Emirates, Al Barsha, Dubai",
    source: "curated",
    keywords: ["kempinski", "moe", "mall of the emirates"],
  },
  {
    name: "Grosvenor House, Dubai Marina",
    area: "Al Emreef St, Dubai Marina",
    category: "Hotel",
    fullAddress: "Grosvenor House, Dubai Marina, Dubai",
    source: "curated",
    keywords: ["grosvenor", "marina"],
  },
  {
    name: "Banyan Tree Dubai (Bluewaters Island)",
    area: "Bluewaters Island, Dubai",
    category: "Hotel",
    fullAddress: "Banyan Tree Dubai, Bluewaters Island, Dubai",
    source: "curated",
    keywords: ["banyan tree", "caesars", "bluewaters"],
  },

  // Malls & Landmarks
  {
    name: "Dubai Mall — Fashion Avenue Valet",
    area: "Financial Centre Rd, Downtown Dubai",
    category: "Mall",
    fullAddress: "Dubai Mall (Fashion Avenue), Downtown Dubai",
    source: "curated",
    keywords: ["dubai mall", "fashion avenue", "دبي مول"],
  },
  {
    name: "Mall of the Emirates",
    area: "Sheikh Zayed Rd, Al Barsha 1, Dubai",
    category: "Mall",
    fullAddress: "Mall of the Emirates, Al Barsha, Dubai",
    source: "curated",
    keywords: ["moe", "mall of the emirates", "مول الإمارات"],
  },
  {
    name: "Dubai Marina Mall",
    area: "Sheikh Zayed Rd, Dubai Marina",
    category: "Mall",
    fullAddress: "Dubai Marina Mall, Dubai Marina",
    source: "curated",
    keywords: ["marina mall", "دبي مارينا مول"],
  },
  {
    name: "City Walk Dubai",
    area: "Al Wasl, Dubai",
    category: "Mall",
    fullAddress: "City Walk, Al Wasl, Dubai",
    source: "curated",
    keywords: ["city walk", "al wasl", "سيتي ووك"],
  },

  // Popular Delivery Districts & Residences
  {
    name: "Dubai Marina — Marina Walk",
    area: "Dubai Marina, Dubai, UAE",
    category: "Area",
    fullAddress: "Dubai Marina (Marina Walk), Dubai",
    source: "curated",
    keywords: ["marina", "دبي مارينا"],
  },
  {
    name: "Jumeirah Beach Residence (JBR) — The Walk",
    area: "JBR, Dubai Marina, UAE",
    category: "Area",
    fullAddress: "JBR The Walk, Dubai",
    source: "curated",
    keywords: ["jbr", "the walk", "جي بي آر"],
  },
  {
    name: "Downtown Dubai — Burj Khalifa Blvd",
    area: "Downtown Dubai, UAE",
    category: "Area",
    fullAddress: "Downtown Dubai, Sheikh Mohammed bin Rashid Blvd, Dubai",
    source: "curated",
    keywords: ["downtown", "وسط مدينة دبي", "داون تاون"],
  },
  {
    name: "Business Bay",
    area: "Business Bay, Dubai, UAE",
    category: "Area",
    fullAddress: "Business Bay, Dubai",
    source: "curated",
    keywords: ["business bay", "الخليج التجاري"],
  },
  {
    name: "DIFC — Gate Village",
    area: "Dubai International Financial Centre, Dubai",
    category: "Area",
    fullAddress: "DIFC Gate Village, Dubai",
    source: "curated",
    keywords: ["difc", "gate village", "gate avenue"],
  },
  {
    name: "Palm Jumeirah — Golden Mile / Shoreline",
    area: "Palm Jumeirah, Dubai, UAE",
    category: "Residence",
    fullAddress: "Palm Jumeirah, Dubai",
    source: "curated",
    keywords: ["palm jumeirah", "shoreline", "golden mile", "نخلة جميرا"],
  },
  {
    name: "Bluewaters Island Residences",
    area: "Bluewaters Island, Dubai, UAE",
    category: "Residence",
    fullAddress: "Bluewaters Island, Dubai",
    source: "curated",
    keywords: ["bluewaters", "ain dubai", "بلوواترز"],
  },
  {
    name: "Dubai Hills Estate",
    area: "Al Khail Rd, Dubai, UAE",
    category: "Residence",
    fullAddress: "Dubai Hills Estate, Dubai",
    source: "curated",
    keywords: ["dubai hills", "دبي هيلز"],
  },
  {
    name: "Jumeirah Village Circle (JVC)",
    area: "JVC, Dubai, UAE",
    category: "Residence",
    fullAddress: "Jumeirah Village Circle (JVC), Dubai",
    source: "curated",
    keywords: ["jvc", "قرية جميرا الدائرية"],
  },
  {
    name: "Jumeirah Lakes Towers (JLT)",
    area: "JLT, Dubai, UAE",
    category: "Residence",
    fullAddress: "Jumeirah Lakes Towers (JLT), Dubai",
    source: "curated",
    keywords: ["jlt", "أبراج بحيرات جميرا"],
  },
  {
    name: "Dubai Creek Harbour",
    area: "Ras Al Khor, Dubai, UAE",
    category: "Residence",
    fullAddress: "Dubai Creek Harbour, Dubai",
    source: "curated",
    keywords: ["creek harbour", "خور دبي"],
  },
  {
    name: "Emaar Beachfront",
    area: "Dubai Harbour, Dubai, UAE",
    category: "Residence",
    fullAddress: "Emaar Beachfront, Dubai Harbour, Dubai",
    source: "curated",
    keywords: ["emaar beachfront", "dubai harbour"],
  },
  {
    name: "Yas Island, Abu Dhabi",
    area: "Yas Island, Abu Dhabi, UAE",
    category: "Area",
    fullAddress: "Yas Island, Abu Dhabi",
    source: "curated",
    keywords: ["yas island", "abu dhabi", "جزيرة ياس", "أبوظبي"],
  },
  {
    name: "Leon Car Rental Showroom (Main Office)",
    area: "19D Street, Al Quoz Industrial Area 3, Dubai",
    category: "Office",
    fullAddress: "Leon Car Rental Showroom, Al Quoz Industrial Area 3, Dubai",
    source: "curated",
    keywords: ["leon", "showroom", "office", "al quoz", "المعرض", "المكتب"],
  },
];

export const POPULAR_DEFAULT_UAE_LOCATIONS: DeliveryLocationSuggestion[] = [
  CURATED_UAE_LOCATIONS[2], // DXB Terminal 3
  CURATED_UAE_LOCATIONS[0], // DXB Terminal 1
  CURATED_UAE_LOCATIONS[8], // Atlantis The Royal
  CURATED_UAE_LOCATIONS[10], // Address Downtown
  CURATED_UAE_LOCATIONS[14], // FIVE Palm Jumeirah
  CURATED_UAE_LOCATIONS[41], // Dubai Mall
  CURATED_UAE_LOCATIONS[45], // Dubai Marina
  CURATED_UAE_LOCATIONS[46], // JBR
];

function norm(s: string) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function matchCuratedUaeLocations(query: string, limit = 6): DeliveryLocationSuggestion[] {
  const q = norm(query);
  if (!q) return POPULAR_DEFAULT_UAE_LOCATIONS.slice(0, limit);

  const tokens = q.split(" ").filter(Boolean);
  const scored: Array<{ item: DeliveryLocationSuggestion; score: number }> = [];

  for (const item of CURATED_UAE_LOCATIONS) {
    const nameN = norm(item.name);
    const areaN = norm(item.area);
    const kwN = norm((item.keywords || []).join(" "));
    const fullN = `${nameN} ${areaN} ${kwN}`;

    if (!tokens.every((t) => fullN.includes(t))) continue;

    let score = 10;
    if (nameN.startsWith(q)) score += 100;
    else if (nameN.includes(q)) score += 50;
    else if (kwN.includes(q)) score += 35;
    else if (areaN.includes(q)) score += 20;

    scored.push({ item, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item);
}
