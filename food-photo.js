// 5.4.8. Photo interpretation ends at the existing ResolveRequest boundary.
// No image storage, upload endpoint, nutrient arithmetic or food writes here.
(function (root) {
  'use strict';
  const units = new Set(['cup', 'tbsp', 'tsp', 'slice', 'piece', 'bowl', 'scoop', 'handful']);
  function requests(result) {
    if (!result || !Array.isArray(result.items) || result.items.length > 10) {
      throw new Error('Invalid meal');
    }
    return result.items.map(item => {
      if (!item || typeof item.query !== 'string' || item.query.length > 80 ||
          /[<>\x00-\x1f]/.test(item.query) || !item.query.trim() ||
          !(item.quantity === null || (Number.isFinite(item.quantity) && item.quantity > 0 && item.quantity <= 100)) ||
          ![item.unsure, item.mixed].every(flag => flag === undefined || typeof flag === 'boolean') ||
          !(item.unit === null || units.has(item.unit))) throw new Error('Invalid food');
      const query = item.query.trim();
      // Image guesses must never masquerade as a stated weight or brand.
      // No readable portion: look up one plain serving and make the member set it.
      const quantity = item.quantity === null ? 1 : item.quantity;
      const unit = item.quantity === null ? null : item.unit;
      const text = [item.quantity, unit, query].filter(Boolean).join(' ');
      return { text, query, quantity, unit, grams: null, brand: null };
    });
  }

  async function prepare(file) {
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        !(file.size > 0 && file.size <= 12 * 1024 * 1024)) throw new Error('Unsupported photo');
    const image = await createImageBitmap(file);
    try {
      if (!image.width || !image.height || image.width * image.height > 50000000) {
        throw new Error('Invalid dimensions');
      }
      const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      // Re-encode pixels only. Never pass original bytes, EXIF or filename on.
      const jpeg = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.82));
      if (!jpeg || jpeg.type !== 'image/jpeg' || !jpeg.size || jpeg.size > 1500000) {
        throw new Error('Image conversion failed');
      }
      return jpeg;
    } finally { image.close(); }
  }

  async function review(jpeg, analyze, resolveMeal, signal) {
    if (signal.aborted) return null;
    const result = await analyze(jpeg, signal);
    if (signal.aborted) return null;
    const items = requests(result);
    if (!items.length) return Object.assign([], result.photo === 'unclear' ? { unclear: true } : {});
    const rows = await resolveMeal(items, items.map(x => x.text).join(', '), null);
    if (signal.aborted) return null;
    if (!Array.isArray(rows) || rows.length !== items.length) throw new Error('Incomplete review');
    return rows.map((row, i) => checked(row, doubts(result.items[i], result.photo)));
  }

  // What the photo left open. Null when nothing was.
  function doubts(item, photo) {
    const d = { food: item.unsure === true || photo === 'unclear', size: item.quantity === null, mixed: item.mixed === true };
    return d.food || d.size || d.mixed ? d : null;
  }

  // Guesses a photo must not turn into a quiet match. The shared engine is
  // unchanged: typed text can carry a brand or a size that a picture cannot.
  // `row.settle` lists what the member must confirm before anything is saved.
  // `picked` means the member chose this food themselves from a list.
  function checked(row, open, picked) {
    if (!row) return row;
    if (!row.food) return open ? Object.assign({}, row, { photo: open }) : row;
    // No brand was read, so a branded product is an identity guess. The member
    // searches for it or removes it.
    if (row.food.brand && !picked) return { parsed: row.parsed, unmatched: true };
    // "1 banana" with no known size would show 100 g as if it were measured.
    const sizeUnknown = !!row.parsed && !row.parsed.unit && !row.matchedUnit && row.serving_description === '100 g';
    const settle = [];
    if (open && open.food && !picked) settle.push('food');
    if (sizeUnknown || row.unitUnresolved || (open && open.size)) settle.push('size');
    if (!settle.length && !open) return row;
    return Object.assign({}, row, sizeUnknown && { sizeUnknown }, settle.length && { settle }, open && { photo: open });
  }
  // After the member answers a question about a photo item, the same rules apply.
  const recheck = (before, row, picked) => checked(row, before.photo || null, picked === true);
  const settled = row => !row.settle || !row.settle.length;

  // Transport for the page's `photoAnalyzer`. Creating it grants nothing: the
  // server decides membership, limits and whether the feature is on. The page
  // leaves it disconnected until launch is approved.
  //
  // session() resolves to { userId, accessToken } for the signed-in member. The
  // account is fixed when the analyzer is created, so a photo can never be sent
  // under an account that signed in later. One tap is one request, never repeated.
  function createAnalyzer({ endpoint, userId, session, send, newId }) {
    return async function analyze(jpeg, signal) {
      const s = await session();
      if (!userId || !s || s.userId !== userId || !s.accessToken) throw new Error('Signed out');
      const bytes = new Uint8Array(await jpeg.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
      if (signal.aborted) return null;
      const res = await send(endpoint, {
        method: 'POST', signal, cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.accessToken },
        body: JSON.stringify({ feature: 'photo', requestId: newId(), image: btoa(binary) })
      });
      if (!res.ok) throw new Error('Photo analysis ' + res.status);
      const body = await res.json();
      return body && body.proposal;
    };
  }

  const api = { requests, prepare, review, recheck, settled, createAnalyzer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FoodPhoto = api;
})(typeof window !== 'undefined' ? window : globalThis);
