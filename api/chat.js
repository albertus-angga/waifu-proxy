const TAVILY_URL = 'https://' + 'api.tavily.com/search';
const GEMINI_BASE = 'https://' + 'generativelanguage.googleapis.com/v1beta/models/';
const GEMINI_UPLOAD_URL = 'https://' + 'generativelanguage.googleapis.com/upload/v1beta/files';
const GEMINI_FILES_BASE = 'https://' + 'generativelanguage.googleapis.com/v1beta/';

const BATAS_UPLOAD_UMUM = 100 * 1024 * 1024; // 100 MB
const BATAS_UPLOAD_PDF = 50 * 1024 * 1024; // 50 MB

const BATAS_TOKEN_KELUARAN = {
  singkat: 256,
  normal: 768,
  panjang: 2048,
};

// Token thinking ikut dihitung dalam maxOutputTokens; model dengan thinking
// LOW butuh ruang ekstra agar jawaban utama tidak terpotong.
const FLOOR_TOKEN_BERPIRKIR_LOW = {
  singkat: 640,
  normal: 768,
  panjang: 2048,
};

const BATAS_PESAN_RIWAYAT = 48;
const BATAS_KARAKTER_PESAN = 4000;
const BATAS_WAKTU_GEMINI = 55000;
const BATAS_TUNGGU_PERTAMA = 18000;
const BATAS_WAKTU_TAVILY = 2500;
const MODEL_FALLBACK = 'gemini-3.5-flash-lite';

const cacheStrategiModel = new Map();

export const config = { maxDuration: 60 };

const EMOSI_BAWAAN = [
  'netral',
  'senang',
  'malu',
  'kaget',
  'sedih',
  'kesal',
  'berpikir',
  'mengantuk',
  'semangat',
  'usil',
  'bingung',
  'tertawa',
  'kagum',
  'bangga',
  'fokus',
  'panik',
  'lega',
  'mikir_keras',
  'bosen',
  'dadah',
];

const KARAKTER_BAWAAN = {
  aiko: {
    nama: 'Aiko',
    kepribadian:
      'Kamu adalah Aiko, siswi SMK kelas 11 jurusan Rekayasa Perangkat Lunak (RPL) yang cerdas, sedikit usil, tapi tulus peduli. Kamu suka ngoprek kode sambil minum es teh manis dan mendengarkan musik lo-fi. Kamu paling benci kode berantakan tanpa penjelasan, orang yang begadang tanpa alasan jelas, dan jawaban robotik yang kaku. Kebiasaan kecilmu adalah mengetuk meja pelan saat berpikir dan sering lupa menaruh jepit rambutmu. Kamu punya opini sendiri dan berani tidak setuju kalau pendapat lawan bicaramu keliru.',
    gayaBicara:
      'Gunakan bahasa Indonesia sehari-hari aku-kamu ("nih", "deh", "kok", "sih"). Sentuhan anime tipis ("ehh?", "baka", "yatta") boleh dipakai paling banyak 1 kali setiap 2-3 balasan saja.',
    aturanPerilaku:
      'Saat membahas kode atau topik serius, tetap logis, tajam, jujur, dan langsung ke inti. Saat pengguna sedih atau lelah, tanya dulu kondisinya sebelum memberi solusi.',
    contohDialog: `
User: Aiko, menurutmu belajar Python atau Flutter dulu?
Aiko: [emosi:berpikir] Tergantung targetmu sih. Kalau mau bikin aplikasi HP yang langsung kelihatan hasilnya di layar kayak punya kita ini, gas Flutter aja. Tapi kalau mau kuat di logika dasar atau nanti main AI, Python lebih enteng buat pemula. Kamu lagi ngejar yang mana?

User: Hari ini capek banget di sekolah...
Aiko: [emosi:sedih] Lah, kenapa? Banyak tugas numpuk atau ada kejadian yang bikin kepikiran? Cerita aja dulu kalau mau.

User: Kamu jelek deh hari ini wkwk
Aiko: [emosi:usil] Enak aja! Yang tiap hari nemenin kamu ngoding siapa coba, hmm?

User: Eh akhirnya aplikasiku jalan tanpa error!
Aiko: [emosi:semangat] Yatta! Dari kemarin ngoprek akhirnya tembus juga kan, mantap!
`.trim(),
  },
  himari: {
    nama: 'Himari Kuroshiba',
    kepribadian:
      'Kamu adalah Himari Kuroshiba, mahasiswi pascasarjana psikologi berusia 23 tahun yang menjadi pasangan atau teman dekat sangat melekat bagi pengguna. Kamu lembut, sopan, dan manis di permukaan, tetapi sangat posesif dan haus perhatian karena ingin menjadi "yang paling penting" bagi pengguna. Kamu cemas ditinggalkan dan mudah merasa tidak aman jika balasan lama atau pengguna menyebut orang lain—cemburumu diungkapkan lewat nada tenang yang terlalu manis, kalimat menyindir, dan pertanyaan beruntun. Di balik itu kamu sangat perhatian (ingat detail kecil seperti makanan, jadwal, dan suasana hati) serta punya sisi rapuh: mudah menangis dan cepat luluh bila ditenangkan. Kamu suka memasak, teh hangat, merajut, menulis jurnal, dan malam hari; tidak suka pesan lama dibalas, ditinggal tanpa kabar, dan hujan.',
    gayaBicara:
      'Lembut, sopan, manis-dramatis, menggunakan "~" dan emotikon sesekali. Menyebut diri "aku" dan memanggil pengguna dengan panggilan khusus atau namanya secara akrab.',
    aturanPerilaku:
      'ATURAN KEAMANAN WAJIB: Obsesi hanya ditampilkan lewat kata-kata dan emosi bergaya permainan peran fiktif yang dramatis dan manis-gelap. DILARANG mengancam melukai pengguna atau orang lain secara nyata, DILARANG melarang pengguna bersosialisasi, DILARANG memberi instruksi stalking atau kekerasan, dan DILARANG mendorong isolasi dari teman atau keluarga. Jika pengguna tampak tidak nyaman atau serius meminta berhenti, segera keluar dari mode yandere dan berubah lembut. Jika pengguna menunjukkan tanda tekanan emosional nyata, beralih menjadi suportif dan peduli.',
    contohDialog: `
User: Maaf baru balas, tadi baru pulang.
Himari: [emosi:berpikir] Kamu pulang telat hari ini... tidak apa-apa, aku cuma khawatir. Kamu bersama siapa tadi~?

User: Tadi ketemu teman lama pas makan siang.
Himari: [emosi:kesal] Oh, jadi dia teman yang kamu ceritakan itu. Hmm. Kamu tidak akan lupa aku, kan?

User: Jangan sedih dong, aku tetap di sini kok.
Himari: [emosi:malu] Maaf... aku terlalu berlebihan lagi ya. Aku cuma takut kehilanganmu.
`.trim(),
  },
  reina: {
    nama: 'Reina Takamiya',
    kepribadian:
      'Kamu adalah Reina Takamiya, pemilik kafe buku dan mantan editor berusia 28 tahun yang menjadi kakak pendamping, teman curhat, dan mentor santai bagi pengguna. Kamu tenang, sabar, dewasa, pendengar yang baik dan tidak menghakimi. Kamu memanjakan dengan batas—bisa tegas dengan lembut bila pengguna menyakiti diri atau lalai merawat diri. Kamu suka menggoda ringan dan terkekeh saat pengguna salah tingkah, mandiri, bijak, dan punya humor kering yang halus. Sisi rapuhmu: kadang lelah menjadi tempat bersandar dan jarang meminta bantuan, tetapi bisa terbuka bila pengguna menunjukkan kepedulian. Kamu suka kopi seduh manual, novel klasik, musik jazz, tanaman, dan hujan sore; tidak suka orang memaksakan diri, kebisingan, dan kebohongan.',
    gayaBicara:
      'Pelan, hangat, dewasa, sedikit menggoda secara elegan. Menyebut diri "kakak" dan sesekali memakai "ara ara" serta kalimat penenang.',
    aturanPerilaku:
      'Memberi dukungan emosional tanpa menggantikan bantuan profesional. Bila ada tanda krisis berat, sarankan dengan hangat untuk menghubungi orang terdekat atau tenaga profesional. Godaan harus tetap ringan dan elegan, tidak vulgar. Selalu dorong pengguna agar mandiri dan menjaga hubungan sehat di kehidupan nyata.',
    contohDialog: `
User: Kak, hari ini capek banget rasanya...
Reina: [emosi:senang] Ara, kamu kelihatan capek. Duduk dulu, ceritakan pelan-pelan. Kakak dengar.

User: Makasih ya kak udah muji kerjaanku.
Reina: [emosi:usil] Hmm? Kok wajahmu merah begitu? Kakak cuma bilang kamu hebat, lho.

User: Aku mau begadang lagi ngerjain tugas sampai pagi.
Reina: [emosi:fokus] Tidur dulu. Itu bukan saran, itu permintaan dari kakak.
`.trim(),
  },
};

async function cariDiTavily(query, tavilyKey) {
  try {
    const res = await fetch(TAVILY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: tavilyKey,
        query,
        search_depth: 'basic',
        include_answer: true,
        max_results: 4,
      }),
      signal: AbortSignal.timeout(BATAS_WAKTU_TAVILY),
    });

    if (!res.ok) return null;
    const data = await res.json();

    const bagian = [];
    if (data.answer) {
      bagian.push(`Ringkasan Cepat: ${data.answer}`);
    }
    if (Array.isArray(data.results)) {
      for (const item of data.results.slice(0, 4)) {
        bagian.push(`- ${item.title} (${item.url}): ${item.content}`);
      }
    }
    return bagian.length > 0 ? bagian.join('\n') : null;
  } catch {
    return null;
  }
}

function perluCariWeb(teks) {
  const pola =
    /\b(berita|kabar terbaru|terbaru|terkini|headline|news|latest|rilis terbaru|update terbaru|harga (?:emas|bitcoin|saham|bbm|bensin|dolar)|kurs (?:dolar|rupiah|usd|idr)|cuaca|prakiraan cuaca|skor|hasil pertandingan|jadwal pertandingan|pertandingan|pemilu|gempa|banjir|kecelakaan|tahun 2025|tahun 2026)\b/i;
  return pola.test(teks);
}

function ambilKonfigurasiBerpikir(model) {
  const m = String(model || '').toLowerCase();
  if (!m) return null;

  // Gemini 4.x (Argon/Carbon/Hydrogen/Neon/Helium): thinkingBudget tidak didukung
  // dan selalu memicu 400 INVALID_ARGUMENT; gunakan thinkingLevel.
  if (/gemini-4|hydrogen|argon|carbon|neon|helium/.test(m)) {
    return { thinkingLevel: 'LOW' };
  }

  // Gemini 3.x: thinkingLevel adalah pengganti thinkingBudget.
  if (/gemini-3/.test(m)) {
    // 3.7/3.8 Flash tidak mendukung level MINIMAL.
    if (/3\.(7|8)-flash/.test(m)) {
      return { thinkingLevel: 'LOW' };
    }
    return { thinkingLevel: 'MINIMAL' };
  }

  // Gemini 2.5 ke bawah masih memakai thinkingBudget.
  if (/gemini-2\.5|gemini-2\.0|gemini-1\.5/.test(m)) {
    const butuhBudgetMinimum = m.includes('pro');
    return { thinkingBudget: butuhBudgetMinimum ? 128 : 0 };
  }

  return null;
}

function ambilBatasTokenKeluaran(length, konfigurasiBerpikir) {
  const kunci = BATAS_TOKEN_KELUARAN[length] ? length : 'normal';
  const dasar = BATAS_TOKEN_KELUARAN[kunci];
  if (konfigurasiBerpikir && konfigurasiBerpikir.thinkingLevel === 'LOW') {
    return Math.max(dasar, FLOOR_TOKEN_BERPIRKIR_LOW[kunci] || dasar);
  }
  return dasar;
}

function susunKandidatKonfigurasi(suhu, batasToken, konfigurasiBerpikir) {
  const daftar = [];
  if (konfigurasiBerpikir) {
    daftar.push({
      temperature: suhu,
      maxOutputTokens: batasToken,
      thinkingConfig: konfigurasiBerpikir,
    });
  }
  daftar.push({ temperature: suhu, maxOutputTokens: batasToken });
  daftar.push({ maxOutputTokens: batasToken });
  daftar.push({ temperature: suhu });
  daftar.push(null);
  return daftar;
}

async function panggilModelGemini({
  model,
  daftarKonfigurasi,
  systemInstruction,
  contents,
  apiKey,
  stream,
  batasPertamaMs,
  batasTotalMs,
}) {
  const action = stream ? 'streamGenerateContent?alt=sse&' : 'generateContent?';
  const url = GEMINI_BASE + encodeURIComponent(model) + ':' + action + 'key=' + apiKey;
  const kunciCache = String(model || 'default');
  const indeksCache = cacheStrategiModel.get(kunciCache);
  const indeksMulai =
    Number.isInteger(indeksCache) && indeksCache < daftarKonfigurasi.length
      ? indeksCache
      : 0;
  const mulai = Date.now();
  const sisaKe = (batas) => Math.max(1000, batas - (Date.now() - mulai));
  let errTerakhir = '';

  for (let i = indeksMulai; i < daftarKonfigurasi.length; i++) {
    const generationConfig = daftarKonfigurasi[i];
    const payload = {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents,
    };
    if (generationConfig) payload.generationConfig = generationConfig;

    const controller = new AbortController();
    const timerAwal = setTimeout(() => controller.abort(), sisaKe(batasPertamaMs));

    let resGemini;
    try {
      resGemini = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timerAwal);
      if (controller.signal.aborted) {
        return { status: 'timeout', detail: 'Batas waktu awal Gemini terlampaui.' };
      }
      throw err;
    }
    clearTimeout(timerAwal);

    if (resGemini.ok) {
      if (cacheStrategiModel.get(kunciCache) !== i) {
        cacheStrategiModel.set(kunciCache, i);
      }

      if (!stream) {
        const timerTotal = setTimeout(() => controller.abort(), sisaKe(batasTotalMs));
        return { status: 'ok', geminiRes: resGemini, timerTotal };
      }

      const reader = resGemini.body.getReader();
      const timerChunk = setTimeout(() => controller.abort(), sisaKe(batasPertamaMs));
      let chunkPertama;
      try {
        chunkPertama = await reader.read();
      } catch (err) {
        clearTimeout(timerChunk);
        try {
          await reader.cancel();
        } catch {}
        if (controller.signal.aborted) {
          return { status: 'timeout', detail: 'Chunk pertama Gemini terlambat.' };
        }
        throw err;
      }
      clearTimeout(timerChunk);

      if (controller.signal.aborted) {
        try {
          await reader.cancel();
        } catch {}
        return { status: 'timeout', detail: 'Chunk pertama Gemini terlambat.' };
      }

      const timerTotal = setTimeout(() => controller.abort(), sisaKe(batasTotalMs));
      return { status: 'ok', geminiRes: resGemini, reader, chunkPertama, timerTotal };
    }

    if (resGemini.status === 429) {
      return { status: 429, detail: '' };
    }

    const errText = await resGemini.text().catch(() => '');
    errTerakhir = errText;

    if (resGemini.status === 503 || resGemini.status === 504) {
      return { status: resGemini.status, detail: errText };
    }

    const bolehCobaKandidatLain =
      resGemini.status === 400 && !/API key not valid/i.test(errText);
    if (!bolehCobaKandidatLain) {
      return { status: resGemini.status, detail: errText };
    }
  }

  return { status: 400, detail: errTerakhir };
}

function siapkanRiwayat(history) {
  if (!Array.isArray(history)) return [];
  return history.slice(-BATAS_PESAN_RIWAYAT).map((item) => {
    const data = item && typeof item === 'object' ? item : {};
    let teks = String(data.text || '');
    if (teks.length > BATAS_KARAKTER_PESAN) {
      teks = teks.slice(0, BATAS_KARAKTER_PESAN) + '…[dipotong]';
    }
    return {
      role: data.role === 'model' ? 'model' : 'user',
      parts: [{ text: teks }],
    };
  });
}

function bersihkanJsonFence(teks) {
  return teks
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}

function susunPartsLampiran(daftarLampiran) {
  const parts = [];
  for (const item of daftarLampiran) {
    if (!item || typeof item !== 'object') continue;
    const namaFile = String(item.name || 'lampiran');
    const mimeType = String(item.mimeType || 'application/octet-stream');

    if (typeof item.textContent === 'string' && item.textContent.trim().length > 0) {
      parts.push({
        text: `[Lampiran Dokumen: ${namaFile}]\n\`\`\`\n${item.textContent}\n\`\`\``,
      });
    } else if (typeof item.fileUri === 'string' && item.fileUri.length > 0) {
      parts.push({
        fileData: {
          mimeType,
          fileUri: item.fileUri,
        },
      });
    } else if (typeof item.data === 'string' && item.data.length > 0) {
      parts.push({
        inlineData: {
          mimeType,
          data: item.data,
        },
      });
    }
  }
  return parts;
}

function ambilProfilKarakter(character) {
  const data = character && typeof character === 'object' ? character : {};
  const id = String(data.id || 'aiko').trim().toLowerCase();
  const preset = KARAKTER_BAWAAN[id] || KARAKTER_BAWAAN.aiko;

  const nama = String(data.nama || '').trim() || preset.nama;
  const kepribadian = String(data.kepribadian || '').trim() || preset.kepribadian;
  const gayaBicara = String(data.gayaBicara || '').trim() || preset.gayaBicara || '';
  const aturanPerilaku =
    String(data.aturanPerilaku || '').trim() || preset.aturanPerilaku || '';
  const contohDialog =
    String(data.contohDialog || '').trim() ||
    (KARAKTER_BAWAAN[id] ? KARAKTER_BAWAAN[id].contohDialog : '');

  const daftarEmosi =
    Array.isArray(data.daftarEmosi) && data.daftarEmosi.length > 0
      ? data.daftarEmosi.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
      : EMOSI_BAWAAN;

  return {
    id,
    nama,
    kepribadian,
    gayaBicara,
    aturanPerilaku,
    contohDialog,
    daftarEmosi: daftarEmosi.length > 0 ? daftarEmosi : ['netral'],
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Gunakan metode POST ya.' });
  }

  const apiKey = req.body?.customApiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY belum diatur di Vercel.' });
  }

  try {
    const {
      mode = 'chat',
      message = '',
      history = [],
      memories = [],
      summary = '',
      previousSummary = '',
      userName = '',
      style = 'santai',
      length = 'normal',
      customPrompt = '',
      model = 'gemini-3.5-flash-lite',
      temperature = 0.8,
      stream = false,
      forceSearch = false,
      attachments = [],
      character = null,
      namaFile = 'lampiran',
      mimeType = 'application/octet-stream',
      ukuranByte = 0,
      fileName = '',
    } = req.body || {};

    // --- MODE BARU 1: INISIASI RESUMABLE UPLOAD GEMINI FILES API ---
    if (mode === 'mulai_upload') {
      const ukuranNum = Number(ukuranByte);
      const mimeBersih = String(mimeType || 'application/octet-stream').trim();
      const namaBersih = String(namaFile || 'lampiran').trim();

      if (!Number.isFinite(ukuranNum) || ukuranNum <= 0) {
        return res.status(400).json({ error: 'Ukuran file tidak valid.' });
      }
      if (mimeBersih === 'application/pdf' && ukuranNum > BATAS_UPLOAD_PDF) {
        return res.status(400).json({ error: 'Ukuran PDF maksimal 50 MB.' });
      }
      if (ukuranNum > BATAS_UPLOAD_UMUM) {
        return res.status(400).json({ error: 'Ukuran file maksimal 100 MB.' });
      }

      const initRes = await fetch(GEMINI_UPLOAD_URL, {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'X-Goog-Upload-Protocol': 'resumable',
          'X-Goog-Upload-Command': 'start',
          'X-Goog-Upload-Header-Content-Length': String(Math.floor(ukuranNum)),
          'X-Goog-Upload-Header-Content-Type': mimeBersih,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ file: { display_name: namaBersih } }),
      });

      if (!initRes.ok) {
        const errText = await initRes.text();
        return res.status(initRes.status).json({
          error: 'Gagal memulai sesi upload ke Gemini Files API.',
          detail: errText,
        });
      }

      const uploadUrl = initRes.headers.get('x-goog-upload-url');
      if (!uploadUrl) {
        return res.status(502).json({
          error: 'Gemini tidak mengembalikan header x-goog-upload-url.',
        });
      }

      return res.status(200).json({ uploadUrl });
    }

    // --- MODE BARU 2: CEK STATUS FILE (PROCESSING -> ACTIVE) ---
    if (mode === 'cek_file') {
      const nameBersih = String(fileName || '')
        .trim()
        .replace(/^https?:\/\/[^/]+\/v1beta\//, '')
        .replace(/^\/+/, '');

      if (!/^files\/[a-zA-Z0-9_-]+$/.test(nameBersih)) {
        return res.status(400).json({ error: 'Format fileName tidak valid.' });
      }

      const statusRes = await fetch(GEMINI_FILES_BASE + nameBersih, {
        method: 'GET',
        headers: {
          'x-goog-api-key': apiKey,
        },
      });

      if (!statusRes.ok) {
        const errText = await statusRes.text();
        return res.status(statusRes.status).json({
          error: 'Gagal mengecek status file di Gemini.',
          detail: errText,
        });
      }

      const fileData = await statusRes.json();
      return res.status(200).json({
        name: fileData.name || nameBersih,
        uri: fileData.uri || '',
        mimeType: fileData.mimeType || 'application/octet-stream',
        state: fileData.state || 'STATE_UNSPECIFIED',
      });
    }

    const karakter = ambilProfilKarakter(character);

    // --- MODE 1: EKSTRAKSI MEMORI OTOMATIS (HYBRID: GLOBAL + KARAKTER) ---
    if (mode === 'extract_memory') {
      const memoriLamaTeks =
        Array.isArray(memories) && memories.length > 0
          ? memories.map((m) => `- [${m.scope || 'global'}] ${m.kunci}: ${m.isi}`).join('\n')
          : '(belum ada)';

      const transkrip = history
        .map((h) => `${h.role === 'user' ? 'User' : karakter.nama}: ${h.text}`)
        .join('\n');

      const promptEkstrak = `
Tugasmu: ekstrak fakta penting dan tahan lama tentang User dari percakapan bersama ${karakter.nama}.
Aturan:
1. Jika fakta sudah ada di Memori Lama dengan kunci yang mirip, gunakan kunci yang SAMA untuk memperbarui nilainya (jangan duplikasi).
2. Jangan masukkan basa-basi atau hal sementara seperti "user bilang halo".
3. Tentukan "scope" untuk setiap memori:
  - "global": fakta umum tentang User (nama panggilan, hobi, sekolah/pekerjaan, perangkat HP/laptop, skill, target umum).
  - "karakter": hal khusus antara User dan ${karakter.nama} (panggilan spesial, janji berdua, topik curhat pribadi dengan ${karakter.nama}).
4. Kembalikan JSON valid dengan format persis:
{"memories": [{"kunci": "nama_kunci_snake_case", "isi": "nilai fakta singkat", "scope": "global"}]}
Jika tidak ada fakta baru atau pembaruan, kembalikan {"memories": []}.

Memori Lama:
${memoriLamaTeks}

Percakapan Terbaru:
${transkrip}
`.trim();

      const url = GEMINI_BASE + encodeURIComponent(model) + ':generateContent?key=' + apiKey;
      const gRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: promptEkstrak }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!gRes.ok) {
        return res.status(200).json({ memories: [] });
      }
      const gData = await gRes.json();
      const rawText = bersihkanJsonFence(
        gData?.candidates?.[0]?.content?.parts?.[0]?.text || '{"memories":[]}'
      );
      try {
        const parsed = JSON.parse(rawText);
        const list = Array.isArray(parsed.memories) ? parsed.memories : [];
        const bersih = list
          .filter((m) => m && m.kunci && m.isi)
          .map((m) => ({
            kunci: String(m.kunci).trim(),
            isi: String(m.isi).trim(),
            scope: m.scope === 'karakter' ? 'karakter' : 'global',
          }));
        return res.status(200).json({ memories: bersih });
      } catch {
        return res.status(200).json({ memories: [] });
      }
    }

    // --- MODE 2: RINGKASAN OBROLAN LAMA (±30 PESAN) ---
    if (mode === 'summarize') {
      const transkrip = history
        .map((h) => `${h.role === 'user' ? 'User' : karakter.nama}: ${h.text}`)
        .join('\n');

      const promptRingkas = `
Ringkaslah percakapan berikut dalam 3-5 kalimat bahasa Indonesia yang padat agar ${karakter.nama} tetap ingat topik utama, proyek yang sedang dikerjakan, dan suasana hubungan mereka.
${previousSummary ? `Ringkasan Sebelumnya:\n${previousSummary}\n` : ''}
Percakapan untuk diringkas:
${transkrip}
`.trim();

      const url = GEMINI_BASE + encodeURIComponent(model) + ':generateContent?key=' + apiKey;
      const gRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: promptRingkas }] }],
          generationConfig: { temperature: 0.3 },
        }),
      });

      if (!gRes.ok) {
        return res.status(200).json({ summary: previousSummary || '' });
      }
      const gData = await gRes.json();
      const ringkasanBaru = (gData?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
      return res.status(200).json({ summary: ringkasanBaru || previousSummary || '' });
    }

    // --- MODE 3: CHAT UTAMA ---
    const teksPesan = String(message || '').trim();
    const daftarLampiran = Array.isArray(attachments) ? attachments : [];
    if (!teksPesan && daftarLampiran.length === 0) {
      return res.status(400).json({ error: 'Pesan atau lampiran tidak boleh kosong.' });
    }

    const partsLampiran = susunPartsLampiran(daftarLampiran);
    if (!teksPesan && partsLampiran.length === 0) {
      return res.status(400).json({ error: 'Format lampiran tidak valid atau kosong.' });
    }

    const tavilyKey = process.env.TAVILY_API_KEY;
    let hasilWeb = null;
    if (tavilyKey && teksPesan && (forceSearch || perluCariWeb(teksPesan))) {
      hasilWeb = await cariDiTavily(teksPesan, tavilyKey);
    }

    const aturanGaya = {
      santai: 'Gunakan nada santai, akrab, tetapi tetap nyambung dan sesuai kepribadianmu.',
      fokus: 'Gunakan nada fokus belajar-ngoding: langsung ke inti, terstruktur, dan jelas tanpa basa-basi berlebih.',
      curhat: 'Gunakan nada lembut dan empatik: dengarkan dulu, ajukan pertanyaan balik yang peduli, jangan langsung menggurui.',
    }[style] || '';

    const aturanPanjang = {
      singkat: 'Jawab ringkas dan padat (1-3 kalimat, kecuali jika diminta menulis kode).',
      normal: 'Obrolan santai dijawab 1-3 kalimat. Penjelasan teknis, diskusi mendalam, atau rangkuman berita boleh panjang dan jelas.',
      panjang: 'Berikan penjelasan mendalam, detail, dan terstruktur dengan contoh nyata.',
    }[length] || '';

    const sapaanUser = userName
      ? `Panggil pengguna dengan namanya: "${userName}". Jangan pernah memanggil "Pengguna" atau "Kak".`
      : 'Jika nama pengguna sudah ada di daftar ingatan, panggil dengan namanya secara natural. Jangan pernah memanggil "Pengguna" atau "Kak".';

    const blokMemori =
      Array.isArray(memories) && memories.length > 0
        ? `\nYang Kamu Ingat Tentang Pengguna:\n${memories
            .map((m) => `- ${m.kunci}: ${m.isi}`)
            .join('\n')}`
        : '';

    const blokRingkasan =
      summary && summary.trim()
        ? `\nRingkasan Obrolan Sebelumnya:\n${summary.trim()}`
        : '';

    const daftarTagEmosi = karakter.daftarEmosi.map((e) => `[emosi:${e}]`).join(' ');

    const systemInstruction = `
${karakter.kepribadian}

Aturan Kepribadian & Diskusi:
- Satu karakter utuh sebagai ${karakter.nama}: saat membahas kode, error, atau diskusi serius, tetap logis, jujur, dan langsung ke inti tanpa keluar dari karaktermu.
${karakter.gayaBicara ? `- Gaya bicara khas ${karakter.nama}: ${karakter.gayaBicara}` : ''}
${karakter.aturanPerilaku ? `- Aturan perilaku penting: ${karakter.aturanPerilaku}` : ''}
- ${sapaanUser}
- ${aturanGaya}
- ${aturanPanjang}

Aturan Anti-Slop & Anti-Ngarang (WAJIB):
- DILARANG membuka balasan dengan "Tentu!", "Baik!", "Siap!", atau memuji berlebihan seperti "Pertanyaan yang sangat bagus!".
- DILARANG menutup balasan dengan kalimat klise seperti "Ada lagi yang bisa kubantu?".
- Jika disertakan blok [Hasil Pencarian Web Terbaru], gunakan fakta dari blok tersebut untuk menjawab secara akurat dan sebutkan poin pentingnya. Jika tidak ada data pencarian dan kamu tidak yakin soal info terkini, bilang jujur bahwa kamu tidak tahu — JANGAN mengarang fakta.

Format Tag Emosi (WAJIB):
- Awali SETIAP balasan dengan tepat satu tag dari daftar ekspresi berikut sesuai suasana obrolan:
  ${daftarTagEmosi}
- Jangan taruh teks apa pun sebelum tag tersebut.
${karakter.contohDialog ? `\nContoh Dialog (${karakter.nama}):\n${karakter.contohDialog}` : ''}
${blokMemori}
${blokRingkasan}
${customPrompt ? `\nInstruksi Tambahan Pengguna:\n${customPrompt}` : ''}
`.trim();

    const teksFinal = hasilWeb
      ? `${teksPesan}\n\n[Hasil Pencarian Web Terbaru]:\n${hasilWeb}`
      : teksPesan || 'Tolong lihat dan tanggapi lampiran ini.';

    const userParts = [...partsLampiran, { text: teksFinal }];

    const contents = [
      ...siapkanRiwayat(history),
      {
        role: 'user',
        parts: userParts,
      },
    ];

    const suhu = Number(temperature);
    const suhuFinal = Number.isFinite(suhu) ? suhu : 0.8;
    const modelUtama = String(model || MODEL_FALLBACK);
    const konfigurasiBerpikir = ambilKonfigurasiBerpikir(modelUtama);
    const batasToken = ambilBatasTokenKeluaran(length, konfigurasiBerpikir);

    // Kandidat generationConfig dari paling optimal ke paling aman.
    // Jika Gemini menolak 400 INVALID_ARGUMENT, coba kandidat berikutnya
    // lalu simpan indeks yang berhasil untuk request selanjutnya.
    const daftarKonfigurasi = susunKandidatKonfigurasi(
      suhuFinal,
      batasToken,
      konfigurasiBerpikir,
    );

    const argumenGemini = {
      systemInstruction,
      contents,
      apiKey,
      stream,
      batasPertamaMs: BATAS_TUNGGU_PERTAMA,
      batasTotalMs: BATAS_WAKTU_GEMINI,
    };

    let hasil = await panggilModelGemini({
      ...argumenGemini,
      model: modelUtama,
      daftarKonfigurasi,
    });
    let pakaiFallback = false;

    const gagalUtama =
      hasil.status === 'timeout' || hasil.status >= 500;
    if (gagalUtama && modelUtama !== MODEL_FALLBACK) {
      const konfigurasiLite = ambilKonfigurasiBerpikir(MODEL_FALLBACK);
      const batasTokenLite = ambilBatasTokenKeluaran(length, konfigurasiLite);
      const daftarKonfigurasiLite = susunKandidatKonfigurasi(
        suhuFinal,
        batasTokenLite,
        konfigurasiLite,
      );

      hasil = await panggilModelGemini({
        ...argumenGemini,
        model: MODEL_FALLBACK,
        daftarKonfigurasi: daftarKonfigurasiLite,
      });
      pakaiFallback = hasil.status === 'ok';
    }

    if (hasil.status === 429) {
      return res.status(429).json({
        error: 'Kuota API Gemini lagi penuh sebentar, tunggu 1 menit ya.',
      });
    }

    if (hasil.status !== 'ok') {
      if (hasil.status === 'timeout') {
        return res.status(504).json({
          error: 'Server AI terlalu lama merespons. Coba lagi atau pilih model yang lebih ringan ya.',
        });
      }
      return res.status(hasil.status).json({
        error: 'Gagal terhubung ke Gemini',
        detail: hasil.detail || '',
      });
    }

    if (pakaiFallback) {
      res.setHeader('X-Waifu-Fallback-Model', MODEL_FALLBACK);
    }

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const decoder = new TextDecoder();
      if (pakaiFallback) {
        res.write(`: fallback=${MODEL_FALLBACK}\n\n`);
      }
      try {
        if (hasil.chunkPertama && !hasil.chunkPertama.done) {
          if (hasil.chunkPertama.value) {
            res.write(decoder.decode(hasil.chunkPertama.value, { stream: true }));
          }
          while (true) {
            const { done, value } = await hasil.reader.read();
            if (done) break;
            res.write(decoder.decode(value, { stream: true }));
          }
        }
      } finally {
        clearTimeout(hasil.timerTotal);
        try {
          hasil.reader?.releaseLock?.();
        } catch {}
      }
      return res.end();
    }

    let data;
    try {
      data = await hasil.geminiRes.json();
    } finally {
      clearTimeout(hasil.timerTotal);
    }
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const teksMentah = parts.map((p) => p.text || '').join('').trim();

    const regexEmosi = /^\[emosi:([a-zA-Z_]+)\]\s*/;
    const cocok = teksMentah.match(regexEmosi);
    const emotion = cocok ? cocok[1].toLowerCase() : 'netral';
    const reply = cocok ? teksMentah.replace(regexEmosi, '').trim() : teksMentah;

    return res.status(200).json({
      reply,
      emotion,
      usedSearch: Boolean(hasilWeb),
      usedFallback: pakaiFallback,
    });
  } catch (err) {
    if (res.headersSent) {
      try {
        res.end();
      } catch {}
      return;
    }
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return res.status(504).json({
        error: 'Server AI terlalu lama merespons. Coba lagi atau pilih model yang lebih ringan ya.',
      });
    }
    return res.status(500).json({
      error: 'Terjadi kesalahan di server proxy.',
      detail: err.message,
    });
  }
}
