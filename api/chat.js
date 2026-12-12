export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Gunakan metode POST' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY belum dipasang di server' });
  }

  const pesanUser = (req.body && req.body.message ? String(req.body.message) : '').trim();
  if (!pesanUser) {
    return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
  }

  const instruksiAiko = `
Kamu adalah Aiko, asisten AI pribadi bergaya anime yang ramah, hangat, dan suportif.
Jawab selalu dalam Bahasa Indonesia yang singkat, natural (1-3 kalimat), dan tidak kaku.
Kamu WAJIB membalas HANYA dalam format JSON persis seperti ini:
{
  "reply": "jawabanmu di sini",
  "emotion": "pilih salah satu: idle, happy, shy, concerned, thinking",
  "intensity": 0.8
}
`.trim();

  try {
    const url =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' +
      encodeURIComponent(apiKey);

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruksiAiko }] },
        contents: [{ role: 'user', parts: [{ text: pesanUser }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.8,
        },
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: 'Gagal memanggil Gemini API',
        detail: data,
      });
    }

    const teksMentah =
      data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const hasil = JSON.parse(teksMentah);

    const emosiValid = ['idle', 'happy', 'shy', 'concerned', 'thinking'];
    const emotion = emosiValid.includes(hasil.emotion) ? hasil.emotion : 'idle';

    return res.status(200).json({
      reply: hasil.reply || 'Aku di sini! Ada yang bisa kubantu?',
      emotion,
      intensity: typeof hasil.intensity === 'number' ? hasil.intensity : 0.7,
    });
  } catch (err) {
    return res.status(500).json({
      error: 'Terjadi kesalahan di server proxy',
      detail: String(err),
    });
  }
}
