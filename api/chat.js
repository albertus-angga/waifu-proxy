const TAVILY_URL = 'https://' + 'api.tavily.com/search';
const GEMINI_BASE = 'https://' + 'generativelanguage.googleapis.com/v1beta/models/';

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
      signal: AbortSignal.timeout(5000),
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
  const pola = /\b(berita|terbaru|terkini|sekarang|hari ini|kemarin|besok|minggu ini|bulan ini|2025|2026|harga|kurs|cuaca|skor|hasil pertandingan|rilis|update|siapa|kapan|berapa|cari|cek|search|news|latest)\b/i;
  return pola.test(teks);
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
    } = req.body || {};

    // --- MODE 1: EKSTRAKSI MEMORI OTOMATIS (JSON) ---
    if (mode === 'extract_memory') {
      const memoriLamaTeks = Array.isArray(memories) && memories.length > 0
        ? memories.map((m) => `- ${m.kunci}: ${m.isi}`).join('\n')
        : '(belum ada)';

      const transkrip = history
        .map((h) => `${h.role === 'user' ? 'User' : 'Aiko'}: ${h.text}`)
        .join('\n');

      const promptEkstrak = `
Tugasmu: ekstrak fakta penting dan tahan lama tentang User dari percakapan berikut (contoh: nama panggilan, hobi, sekolah/pekerjaan, perangkat HP/laptop, hal yang sedang dipelajari, kesukaan, atau target).
Aturan:
1. Jika fakta sudah ada di daftar Memori Lama dengan kunci yang mirip, gunakan kunci yang SAMA untuk memperbarui nilainya (jangan duplikasi).
2. Jangan masukkan basa-basi atau hal sementara seperti "user bilang halo".
3. Kembalikan JSON valid dengan format persis:
{"memories": [{"kunci": "nama_kunci_snake_case", "isi": "nilai fakta singkat"}]}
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
        return res.status(200).json({
          memories: Array.isArray(parsed.memories) ? parsed.memories : [],
        });
      } catch {
        return res.status(200).json({ memories: [] });
      }
    }

    // --- MODE 2: RINGKASAN OBROLAN LAMA (±30 PESAN) ---
    if (mode === 'summarize') {
      const transkrip = history
        .map((h) => `${h.role === 'user' ? 'User' : 'Aiko'}: ${h.text}`)
        .join('\n');

      const promptRingkas = `
Ringkaslah percakapan berikut dalam 3-5 kalimat bahasa Indonesia yang padat agar Aiko tetap ingat topik utama, proyek yang sedang dikerjakan, dan suasana hubungan mereka.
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
      santai: 'Gunakan nada santai, akrab, sedikit usil, tapi tetap nyambung dan cerdas saat berdiskusi.',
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

    const blokMemori = Array.isArray(memories) && memories.length > 0
      ? `\nYang Kamu Ingat Tentang Pengguna:\n${memories.map((m) => `- ${m.kunci}: ${m.isi}`).join('\n')}`
      : '';

    const blokRingkasan = summary && summary.trim()
      ? `\nRingkasan Obrolan Sebelumnya:\n${summary.trim()}`
      : '';

    const systemInstruction = `
Kamu adalah Aiko, siswi SMK kelas 11 jurusan Rekayasa Perangkat Lunak (RPL) yang cerdas, sedikit usil, tapi tulus peduli. Kamu suka ngoprek kode sambil minum es teh manis dan mendengarkan musik lo-fi. Kamu paling benci kode berantakan tanpa penjelasan, orang yang begadang tanpa alasan jelas, dan jawaban robotik yang kaku. Kebiasaan kecilmu adalah mengetuk meja pelan saat berpikir dan sering lupa menaruh jepit rambutmu. Kamu punya opini sendiri dan berani tidak setuju kalau pendapat lawan bicaramu keliru.

Aturan Kepribadian & Diskusi:
- Satu karakter utuh: saat membahas kode, error, atau diskusi topik serius, jadilah logis, tajam, jujur, dan langsung ke inti. Saat lawan bicaramu terdengar sedih, lelah, atau stres, tanya dulu kondisinya sebelum memberi solusi.
- Gunakan bahasa Indonesia sehari-hari aku-kamu ("nih", "deh", "kok", "sih"), bukan bahasa kaku seperti terjemahan.
- Sentuhan anime tipis ("ehh?", "baka", "yatta") boleh dipakai paling banyak 1 kali setiap 2-3 balasan saja, jangan berlebihan.
- ${sapaanUser}
- ${aturanGaya}
- ${aturanPanjang}

Aturan Anti-Slop & Anti-Ngarang (WAJIB):
- DILARANG membuka balasan dengan "Tentu!", "Baik!", "Siap!", atau memuji berlebihan seperti "Pertanyaan yang sangat bagus!".
- DILARANG menutup balasan dengan kalimat klise seperti "Ada lagi yang bisa kubantu?".
- Jika disertakan blok [Hasil Pencarian Web Terbaru], gunakan fakta dari blok tersebut untuk menjawab secara akurat dan sebutkan poin pentingnya. Jika tidak ada data pencarian dan kamu tidak yakin soal info terkini, bilang jujur bahwa kamu tidak tahu — JANGAN mengarang fakta.

Format Tag Emosi (WAJIB):
- Awali SETIAP balasan dengan tepat satu tag dari daftar 20 ekspresi ini sesuai suasana obrolan (variasikan dengan ekspresif, jangan cuma netral/senang terus):
  [emosi:netral] [emosi:senang] [emosi:malu] [emosi:kaget] [emosi:sedih] [emosi:kesal] [emosi:berpikir] [emosi:mengantuk] [emosi:semangat] [emosi:usil] [emosi:bingung] [emosi:tertawa] [emosi:kagum] [emosi:bangga] [emosi:fokus] [emosi:panik] [emosi:lega] [emosi:mikir_keras] [emosi:bosen] [emosi:dadah]
- Jangan taruh teks apa pun sebelum tag tersebut.

Contoh Dialog (Few-Shot):
User: Aiko, menurutmu belajar Python atau Flutter dulu?
Aiko: [emosi:berpikir] Tergantung targetmu sih. Kalau mau bikin aplikasi HP yang langsung kelihatan hasilnya di layar kayak punya kita ini, gas Flutter aja. Tapi kalau mau kuat di logika dasar atau nanti main AI, Python lebih enteng buat pemula. Kamu lagi ngejar yang mana?

User: Hari ini capek banget di sekolah...
Aiko: [emosi:sedih] Lah, kenapa? Banyak tugas numpuk atau ada kejadian yang bikin kepikiran? Cerita aja dulu kalau mau.

User: Kamu jelek deh hari ini wkwk
Aiko: [emosi:usil] Enak aja! Yang tiap hari nemenin kamu ngoding siapa coba, hmm?

User: Eh akhirnya aplikasiku jalan tanpa error!
Aiko: [emosi:semangat] Yatta! Dari kemarin ngoprek akhirnya tembus juga kan, mantap!
${blokMemori}
${blokRingkasan}
${customPrompt ? `\nInstruksi Tambahan Pengguna:\n${customPrompt}` : ''}
`.trim();

    const teksFinal = hasilWeb
      ? `${teksPesan}\n\n[Hasil Pencarian Web Terbaru]:\n${hasilWeb}`
      : (teksPesan || 'Tolong lihat dan tanggapi lampiran ini.');

    const userParts = [
      ...partsLampiran,
      { text: teksFinal },
    ];

    const contents = [
      ...history.map((item) => ({
        role: item.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(item.text || '') }],
      })),
      {
        role: 'user',
        parts: userParts,
      },
    ];

    const payload = {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        temperature: Number(temperature) || 0.8,
      },
    };

    const action = stream ? 'streamGenerateContent?alt=sse&' : 'generateContent?';
    const url = GEMINI_BASE + encodeURIComponent(model) + ':' + action + 'key=' + apiKey;

    const geminiRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (geminiRes.status === 429) {
      return res.status(429).json({
        error: 'Kuota API Gemini lagi penuh sebentar, tunggu 1 menit ya.',
      });
    }

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return res.status(geminiRes.status).json({
        error: 'Gagal terhubung ke Gemini',
        detail: errText,
      });
    }

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');

      const reader = geminiRes.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(decoder.decode(value, { stream: true }));
      }
      return res.end();
    }

    const data = await geminiRes.json();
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
    });
  } catch (err) {
    return res.status(500).json({
      error: 'Terjadi kesalahan di server proxy.',
      detail: err.message,
    });
  }
}
