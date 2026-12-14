// Fixture dev-only untuk pengujian worst-case UI lewat ?data=worst|empty|one.
// Bentuknya persis respons API dashboard. Nilai dipilih dari katalog
// worst-case yang realistis: judul marketplace panjang dengan emoji di awal,
// nama Vietnam dan RTL, string tanpa spasi, nama kosong dan satu huruf,
// duplikat identik, harga dan hitungan ekstrem, serta teks yang harus
// dirender literal. Fixture ini tidak pernah menyentuh MongoDB.

function trendPoints(count, mode) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const year = 2015 + Math.floor(i / 12);
    const month = String((i % 12) + 1).padStart(2, "0");
    const reviewCount = mode === "one" ? 1 : ((i * 7919) % 9999991) + 1;
    const lowRating =
      mode === "one" ? 0 : i % 3 === 0 ? reviewCount : i % 3 === 1 ? Math.round(reviewCount / 2) : 0;
    points.push({
      period: `${year}-${month}`,
      reviewCount,
      lowRating,
      avgRating: mode === "one" ? 5 : 1 + ((i * 37) % 40) / 10,
      lowRatingShare: reviewCount > 0 ? Math.round((lowRating / reviewCount) * 10000) / 100 : 0,
    });
  }
  return points;
}

const worstTopProducts = [
  {
    productId: 1,
    productName:
      "🦊 Fox Sepatu Lari Pria Wanita Ringan Breathable Mesh Running Shoes Sneakers Kasual Harian Olahraga Outdoor Gym Lari Pagi Sore Malam Keren Original Terlaris Promo Gratis Ongkir Bisa COD Bayar Ditempat Sepatu Lari Terbaru 2025",
    category: "elektronik",
    label: "Elektronik",
    priceIdr: 999999999999,
    reviewCount: 999999999,
    avgRating: 5,
    positiveShare: 100,
    lowRatingShare: 100,
  },
  {
    productId: 2,
    productName: "Đặng Thị Ngọc Hân — Kem dưỡng ẩm da mặt Đắk Lắk chống nắng SPF50+ chính hãng 100%",
    category: "kecantikan",
    label: "Kecantikan",
    priceIdr: null,
    reviewCount: 888888888,
    avgRating: 1,
    positiveShare: 0,
    lowRatingShare: 100,
  },
  {
    productId: 3,
    productName: "نور الهدى عبد الرحمن حذاء رياضي مخصص للجري لمسافات طويلة مقاس كبير",
    category: "elektronik",
    label: "Elektronik",
    priceIdr: 1234567890123,
    reviewCount: 777777777,
    avgRating: 3.5,
    positiveShare: 50,
    lowRatingShare: 50,
  },
  {
    productId: 4,
    productName: "J",
    category: "kesehatan",
    label: "Kesehatan",
    priceIdr: 0,
    reviewCount: 1,
    avgRating: 1,
    positiveShare: 0,
    lowRatingShare: 100,
  },
  {
    productId: 5,
    productName: "",
    category: "rumah_tangga",
    label: "Rumah Tangga",
    priceIdr: null,
    reviewCount: 0,
    avgRating: 0,
    positiveShare: 0,
    lowRatingShare: 0,
  },
  {
    productId: 6,
    productName: "Q3-Board-Deck-FINAL-revised-v12-approved-by-legal-IMG_20250914_183022_HDR_portrait_edited_edited.HEIC.png",
    category: "komputer_laptop",
    label: "Komputer & Laptop",
    priceIdr: 999999999,
    reviewCount: 666666666,
    avgRating: 2.5,
    positiveShare: 10,
    lowRatingShare: 90,
  },
  {
    productId: 7,
    productName: "Rak Susun Serbaguna",
    category: "rumah_tangga",
    label: "Rumah Tangga",
    priceIdr: 23900,
    reviewCount: 555555555,
    avgRating: 4.5,
    positiveShare: 80,
    lowRatingShare: 20,
  },
  {
    productId: 8,
    productName: "Rak Susun Serbaguna",
    category: "rumah_tangga",
    label: "Rumah Tangga",
    priceIdr: 24900,
    reviewCount: 444444444,
    avgRating: 4.4,
    positiveShare: 79,
    lowRatingShare: 21,
  },
  {
    productId: 9,
    productName: "Line one\nLine two product",
    category: "perawatan_tubuh",
    label: "Perawatan Tubuh",
    priceIdr: 15000,
    reviewCount: 2,
    avgRating: 2,
    positiveShare: 0,
    lowRatingShare: 100,
  },
  {
    productId: 10,
    productName: "<script>alert(1)</script> &amp; **bold**",
    category: "fashion_pria",
    label: "Fashion Pria",
    priceIdr: 75000,
    reviewCount: 3,
    avgRating: 3,
    positiveShare: 33.33,
    lowRatingShare: 66.67,
  },
];

const worstByCategory = [
  {
    category: "elektronik",
    label: "Elektronik",
    reviewCount: 999999999,
    avgRating: 1.5,
    avgSentimentScore: -2.5,
    positiveShare: 0,
    lowRatingShare: 100,
  },
  {
    category: "perawatan_tubuh",
    label: "Perawatan Tubuh Dan Wajah Anak Bayi Premium Sekali Pakai",
    reviewCount: 888888888,
    avgRating: 5,
    avgSentimentScore: 3.5,
    positiveShare: 100,
    lowRatingShare: 0,
  },
  {
    category: "kesehatan",
    label: "Kesehatan",
    reviewCount: 1,
    avgRating: 5,
    avgSentimentScore: 1,
    positiveShare: 100,
    lowRatingShare: 0,
  },
];

const worstFilters = {
  categories: worstByCategory.map((c) => ({
    slug: c.category,
    label: c.label,
    reviews: c.reviewCount,
    products: 999999999,
  })),
  years: ["2015", "2016", "2025", "2099"],
};

const emptyFilters = { categories: [], years: [] };

const zeroSummary = {
  totalReviews: 0,
  reviewsWithText: 0,
  sentimentClassified: 0,
  distinctProducts: 0,
  avgRating: 0,
  positiveShare: 0,
  negativeTextShare: 0,
  avgSentimentScore: 0,
  lowRatingReviews: 0,
  lowRatingShare: 0,
  sellerResponseRate: 0,
};

export function getFixtureData(mode) {
  if (mode === "worst") {
    return {
      health: {
        ok: true,
        products: 999999999,
        reviews: 999999999999,
        latestReviewDate: "2025-11-28T13:56:20.000Z",
      },
      filters: worstFilters,
      summary: {
        totalReviews: 999999999999,
        reviewsWithText: 0,
        sentimentClassified: 0,
        distinctProducts: 1,
        avgRating: 5,
        positiveShare: 0,
        negativeTextShare: 0,
        avgSentimentScore: 0,
        lowRatingReviews: 999999999999,
        lowRatingShare: 100,
        sellerResponseRate: 0,
      },
      byCategory: worstByCategory,
      trendPoints: trendPoints(132, "worst"),
      topProducts: worstTopProducts,
      badReasons: {
        totalLowRating: 476543210,
        reasons: [
          { reason: "Benachrichtigungseinstellungen", count: 200000000, share: 41.97 },
          {
            reason:
              "🦊 Kualitas barang bermasalah sekali dan pengirimannya sangat lambat sampai paket datang dalam keadaan rusak parah tidak bisa dipakai sama sekali",
            count: 199999999,
            share: 41.97,
          },
          { reason: "", count: 1, share: 0 },
          { reason: "Pengiriman lama", count: 1, share: 0 },
        ],
      },
    };
  }
  if (mode === "empty") {
    return {
      health: { ok: true, products: 0, reviews: 0, latestReviewDate: null },
      filters: emptyFilters,
      summary: { ...zeroSummary },
      byCategory: [],
      trendPoints: [],
      topProducts: [],
      badReasons: { totalLowRating: 0, reasons: [] },
    };
  }
  if (mode === "one") {
    const product = {
      productId: 42,
      productName: "J",
      category: "elektronik",
      label: "Elektronik",
      priceIdr: null,
      reviewCount: 1,
      avgRating: 5,
      positiveShare: 100,
      lowRatingShare: 0,
    };
    return {
      health: { ok: true, products: 1, reviews: 1, latestReviewDate: "2025-01-01T00:00:00.000Z" },
      filters: {
        categories: [{ slug: "elektronik", label: "Elektronik", reviews: 1, products: 1 }],
        years: ["2025"],
      },
      summary: {
        totalReviews: 1,
        reviewsWithText: 1,
        sentimentClassified: 1,
        distinctProducts: 1,
        avgRating: 5,
        positiveShare: 100,
        negativeTextShare: 0,
        avgSentimentScore: 1,
        lowRatingReviews: 0,
        lowRatingShare: 0,
        sellerResponseRate: 100,
      },
      byCategory: [
        {
          category: "elektronik",
          label: "Elektronik",
          reviewCount: 1,
          avgRating: 5,
          avgSentimentScore: 1,
          positiveShare: 100,
          lowRatingShare: 0,
        },
      ],
      trendPoints: trendPoints(1, "one"),
      topProducts: [product],
      badReasons: {
        totalLowRating: 1,
        reasons: [{ reason: "Pengiriman lama", count: 1, share: 100 }],
      },
    };
  }
  return null;
}
