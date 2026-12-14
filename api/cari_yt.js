function parseDurasiDetik(teksDurasi) {
  const bagian = String(teksDurasi || '')
    .split(':')
    .map((n) => parseInt(n, 10))
    .filter((n) => !Number.isNaN(n));

  if (bagian.length === 2) return bagian[0] * 60 + bagian[1];
  if (bagian.length === 3) return bagian[0] * 3600 + bagian[1] * 60 + bagian[2];
  return 0;
}

function ekstrakVideoDariData(data) {
  const hasil = [];
  const sections =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents
      ?.sectionListRenderer?.contents;

  if (!Array.isArray(sections)) return hasil;

  for (const sec of sections) {
    const items = sec?.itemSectionRenderer?.contents;
    if (!Array.isArray(items)) continue;

    for (const item of items) {
      const v = item?.videoRenderer;
      if (!v || !v.videoId) continue;

      const judul = v.title?.runs?.map((r) => r.text).join('') || '';
      const channel = v.ownerText?.runs?.map((r) => r.text).join('') || '';
      const durasiTeks = v.lengthText?.simpleText || '';
      const thumbs = v.thumbnail?.thumbnails;
      const thumbnail =
        Array.isArray(thumbs) && thumbs.length > 0
          ? thumbs[thumbs.length - 1].url
          : '';

      if (!judul || !durasiTeks) continue;

      hasil.push({
        videoId: v.videoId,
        judul: judul.trim(),
        channel: channel.trim(),
        durasiTeks: durasiTeks.trim(),
        durasiDetik: parseDurasiDetik(durasiTeks),
        thumbnail,
      });

      if (hasil.length >= 3) return hasil;
    }
  }
  return hasil;
}

async function cariViaInnertube(query) {
  try {
    const res = await fetch(
      'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'WEB',
              clientVersion: '2.20241201.00.00',
              hl: 'id',
              gl: 'ID',
            },
          },
          query,
        }),
        signal: AbortSignal.timeout(7000),
      }
    );

    if (!res.ok) return [];
    const data = await res.json();
    return ekstrakVideoDariData(data);
  } catch {
    return [];
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const query = String(
    req.method === 'GET' ? req.query?.q || '' : req.body?.q || ''
  ).trim();

  if (!query) {
    return res.status(400).json({ error: 'Kata kunci pencarian kosong.' });
  }

  const daftar = await cariViaInnertube(query);
  return res.status(200).json({
    ketemu: daftar.length > 0,
    hasil: daftar,
  });
}
