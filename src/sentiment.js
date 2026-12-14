// Sentimen review berbasis leksikon Bahasa Indonesia.
// Metode rule-based yang transparan: skor = jumlah kata positif dikurangi
// kata negatif, dengan penanganan negasi sederhana ("tidak bagus" dihitung
// negatif). Bukan model machine learning, jadi setiap label bisa dijelaskan
// kata per kata. Leksikon disengaja kecil dan umum dipakai di review
// e-commerce Indonesia sehari-hari.

const POSITIVE = new Set([
  "bagus", "baik", "mantap", "puas", "sesuai", "aman", "cepat", "awet",
  "original", "legit", "keren", "terbaik", "rekomendasi", "recommended",
  "nyaman", "rapi", "bersih", "halus", "lembut", "kuat", "berkualitas",
  "murah", "hemat", "ramah", "responsif", "teliti", "berhasil", "bermanfaat",
  "membantu", "suka", "senang", "bahagia", "percayakan", "terpercaya",
  "rekomen", "wangi", "enak", "sedap", "fresh", "segar", "lengkap",
  "tepat", "sesuai", "asli", "premium", "oke", "ok", "good", "great",
  "love", "recommended", "best", "worth", "worthit",
  "ori", "gercep", "mantul", "mantap", "berfungsi",
]);

const NEGATIVE = new Set([
  "buruk", "jelek", "kecewa", "kecewakan", "rusak", "cacat", "lecet",
  "penyok", "baret", "salah", "keliru", "lambat", "lama", "lemot",
  "tidaklengkap", "kurang", "mengecewakan", "menyesal", "nyesal",
  "bohong", "tipu", "penipuan", "palsu", "kw", "abal", "murahan",
  "kasar", "kotor", "bau", "apes", "parah", "payah", "bobrok",
  "lecek", "sobek", "pecah", "retak", "bocor", "basi", "busuk",
  "rugi", "mahal", "pelit", "cuek", "judes", "sombong", "tidakramah",
  "ketipu", "tertipu", "zonk", "kecewa", "sedih", "marah", "kesal",
  "lelet", "mengecewakan",
]);

const NEGATORS = new Set([
  "tidak", "tdk", "bukan", "jangan", "kurang", "belum", "tak",
  "gak", "nggak", "ga", "ndak", "enggak",
]);

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((tok) => {
      // Kata ulang utuh seperti "suka-suka" diperlakukan sebagai satu token
      // dan tidak dinilai, supaya tidak terhitung dua kali sebagai positif.
      if (!tok.includes("-")) return true;
      const parts = tok.split("-").filter(Boolean);
      return !(parts.length > 1 && parts.every((p) => p === parts[0]));
    })
    .flatMap((tok) =>
      tok
        .split("-")
        .filter(Boolean)
        // Huruf memanjang khas chat ("bagusss", "mantappp") dirapatkan
        // supaya bentuk dasarnya bisa dikenali leksikon.
        .map((part) => part.replace(/(.)\1{2,}/g, "$1")),
    );
}

// Mengembalikan { score, label, posHits, negHits }.
// Label: "positif" | "negatif" | "campuran" (hit positif sama dengan
// negatif) | "tanpa-hit" (teks ada kata, tapi tidak ada kata leksikon)
// | null (teks kosong atau hanya simbol/emoji, tidak bisa dinilai).
// Negasi membalik hit: "tidak bagus" dihitung sebagai hit negatif.
export function analyzeSentiment(text) {
  const tokens = tokenize(text);
  if (tokens.length === 0) {
    return { score: 0, label: null, posHits: 0, negHits: 0 };
  }
  let posHits = 0;
  let negHits = 0;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    let value = 0;
    if (POSITIVE.has(tok)) value = 1;
    else if (NEGATIVE.has(tok)) value = -1;
    if (value === 0) continue;
    const prev = tokens[i - 1];
    if (prev && NEGATORS.has(prev)) value = -value;
    if (value > 0) posHits++;
    else negHits++;
  }
  const score = posHits - negHits;
  let label;
  if (posHits === 0 && negHits === 0) label = "tanpa-hit";
  else if (posHits === negHits) label = "campuran";
  else label = score > 0 ? "positif" : "negatif";
  return { score, label, posHits, negHits };
}
