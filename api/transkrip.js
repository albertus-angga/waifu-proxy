function ekstrakVideoId(input) {
  const teks = String(input || '').trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(teks)) return teks;

  const pola = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/,
  ];

  for (const r of pola) {
    const cocok = teks.match(r);
    if (cocok && cocok[1]) return cocok[1];
  }
  return null;
}

function bersihkanTeks(teks) {
  return String(teks || '')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function ambilOembed(videoId) {
  try {
    const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { judul: '', channel: '' };
    const data = await res.json();
    return {
      judul: String(data.title || '').trim(),
      channel: String(data.author_name || '').trim(),
    };
  } catch {
    return { judul: '', channel: '' };
  }
}

async function ambilTracksInnertube(videoId) {
  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
            hl: 'id',
            gl: 'ID',
          },
        },
        videoId,
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) return [];
    const data = await res.json();
    const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    return Array.isArray(tracks) ? tracks : [];
  } catch {
    return [];
  }
}

async function ambilTracksHtml(videoId) {
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=id`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) return [];
    const html = await res.text();
    const cocokTracks = html.match(/"captionTracks":(\[.*?\])/);
    if (!cocokTracks || !cocokTracks[1]) return [];
    const tracks = JSON.parse(cocokTracks[1]);
    return Array.isArray(tracks) ? tracks : [];
  } catch {
    return [];
  }
}

async function ambilTranskrip(videoId) {
  try {
    let tracks = await ambilTracksInnertube(videoId);
    if (tracks.length === 0) {
      tracks = await ambilTracksHtml(videoId);
    }
    if (tracks.length === 0) return [];

    const pilihan =
      tracks.find((t) => t.languageCode === 'id') ||
      tracks.find((t) => t.languageCode === 'en') ||
      tracks[0];

    if (!pilihan || !pilihan.baseUrl) return [];

    const urlObj = new URL(pilihan.baseUrl);
    urlObj.searchParams.set('fmt', 'json3');

    const resSub = await fetch(urlObj.toString(), { signal: AbortSignal.timeout(8000) });
    if (!resSub.ok) return [];

    const dataSub = await resSub.json();
    const events = Array.isArray(dataSub.events) ? dataSub.events : [];

    const hasil = [];
    for (const ev of events) {
      if (!Array.isArray(ev.segs)) continue;
      const gabungan = bersihkanTeks(ev.segs.map((s) => s.utf8 || '').join(''));
      if (!gabungan) continue;

      hasil.push({
        mulaiDetik: Math.floor((ev.tStartMs || 0) / 1000),
        durasiDetik: Math.max(1, Math.floor((ev.dDurationMs || 3000) / 1000)),
        teks: gabungan,
      });
    }
    return hasil;
  } catch {
    return [];
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const urlInput = req.method === 'GET' ? req.query?.url : req.body?.url;
  const videoId = ekstrakVideoId(urlInput);

  if (!videoId) {
    return res.status(400).json({ error: 'Link atau ID YouTube tidak valid.' });
  }

  const [info, transkrip] = await Promise.all([
    ambilOembed(videoId),
    ambilTranskrip(videoId),
  ]);

  return res.status(200).json({
    videoId,
    judul: info.judul,
    channel: info.channel,
    adaTranskrip: transkrip.length > 0,
    transkrip,
  });
}
