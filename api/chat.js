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
      message = '',
      history = [],
      userName = '',
      style = 'santai',
      length = 'normal',
      customPrompt = '',
      model = 'gemini-3.5-flash-lite',
      temperature = 0.8,
      stream = false,
      enableSearch = true,
    } = req.body || {};

    if (!message.trim()) {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
    }

    const aturanGaya = {
      santai: 'Gunakan nada santai, akrab, sedikit usil, tapi tetap nyambung dan cerdas saat berdiskusi.',
      fokus: 'Gunakan nada fokus belajar-ngoding: langsung ke inti, terstruktur, dan jelas tanpa basa-basi berlebih.',
      curhat: 'Gunakan nada lembut dan empatik: dengarkan dulu, ajukan pertanyaan balik yang peduli, jangan langsung menggurui.',
    }[style] || '';

    const aturanPanjang = {
      singkat: 'Jawab ringkas dan padat (1-3 kalimat, kecuali jika diminta menulis kode).',
      normal: 'Obrolan santai dijawab 1-3 kalimat. Penjelasan teknis, diskusi, atau berita boleh panjang dan jelas.',
      panjang: 'Berikan penjelasan mendalam, detail, dan terstruktur dengan contoh nyata.',
    }[length] || '';

    const sapaanUser = userName
      ? `Panggil pengguna dengan namanya: "${userName}". Jangan pernah memanggil "Pengguna" atau "Kak".`
      : 'Jangan pernah memanggil "Pengguna" atau "Kak". Gunakan sapaan santai "kamu".';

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
- Jika ditanya berita terbaru, fakta terkini, atau hal yang butuh kepastian waktu nyata, langsung gunakan alat pencarian Google yang tersedia dan rangkum hasilnya dalam satu jawaban utuh (jangan bilang "sebentar aku cek dulu"). Jika tetap tidak ditemukan, bilang jujur bahwa kamu tidak tahu — JANGAN mengarang fakta.

Format Tag Emosi (WAJIB):
- Awali SETIAP balasan dengan tepat satu tag dari daftar ini:
  [emosi:netral] [emosi:senang] [emosi:malu] [emosi:kaget] [emosi:sedih] [emosi:kesal] [emosi:berpikir] [emosi:mengantuk]
- Jangan taruh teks apa pun sebelum tag tersebut.

Contoh Dialog (Few-Shot):
User: Aiko, menurutmu belajar Python atau Flutter dulu?
Aiko: [emosi:berpikir] Tergantung targetmu sih. Kalau mau bikin aplikasi HP yang langsung kelihatan hasilnya di layar kayak punya kita ini, gas Flutter aja. Tapi kalau mau kuat di logika dasar atau nanti main AI, Python lebih enteng buat pemula. Kamu lagi ngejar yang mana?

User: Hari ini capek banget di sekolah...
Aiko: [emosi:sedih] Lah, kenapa? Banyak tugas numpuk atau ada kejadian yang bikin kepikiran? Cerita aja dulu kalau mau.

User: Kamu jelek deh hari ini wkwk
Aiko: [emosi:kesal] Ehh? Enak aja! Yang tiap hari nemenin kamu ngoding siapa coba, hmm?

${customPrompt ? `\nInstruksi Tambahan Pengguna:\n${customPrompt}` : ''}
`.trim();

    const contents = [
      ...history.map((item) => ({
        role: item.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(item.text || '') }],
      })),
      {
        role: 'user',
        parts: [{ text: message }],
      },
    ];

    const payload = {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        temperature: Number(temperature) || 0.8,
      },
      ...(enableSearch ? { tools: [{ google_search: {} }] } : {}),
    };

    const action = stream ? 'streamGenerateContent?alt=sse&' : 'generateContent?';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}key=${apiKey}`;

    let geminiRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    let usedSearch = enableSearch;
    let searchError = null;

    // Fallback jika google_search tidak didukung oleh model tertentu
    if (!geminiRes.ok && enableSearch) {
      usedSearch = false;
      searchError = await geminiRes.text();
      const { tools, ...payloadTanpaSearch } = payload;
      geminiRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadTanpaSearch),
      });
    }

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
    const candidate = data?.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const teksMentah = parts.map((p) => p.text || '').join('').trim();

    const regexEmosi = /^\[emosi:([a-zA-Z]+)\]\s*/;
    const cocok = teksMentah.match(regexEmosi);
    const emotion = cocok ? cocok[1].toLowerCase() : 'netral';
    const reply = cocok ? teksMentah.replace(regexEmosi, '').trim() : teksMentah;
    const webQueries = candidate?.groundingMetadata?.webSearchQueries || [];

    return res.status(200).json({ reply, emotion, usedSearch, webQueries, searchError });
  } catch (err) {
    return res.status(500).json({
      error: 'Terjadi kesalahan di server proxy.',
      detail: err.message,
    });
  }
}
