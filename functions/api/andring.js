const FEL = new Set(['finns inte', 'fel plats', 'fel info', 'annat']);

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function text(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

async function readBody(request) {
  const type = request.headers.get('content-type') || '';
  if (type.includes('application/json')) return await request.json();
  const form = await request.formData();
  const data = {};
  form.forEach((value, key) => {
    data[key] = typeof value === 'string' ? value : '';
  });
  return data;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

export async function onRequestPost(context) {
  let body;
  try {
    body = await readBody(context.request);
  } catch (error) {
    return json(400, { ok: false, error: 'Kunde inte läsa formuläret.' });
  }

  if (text(body['bot-field'] || body.honeypot, 200)) {
    return json(200, { ok: true });
  }

  const bana = text(body.bana_namn || body.bana, 200);
  const ort = text(body.ort || body.kommun, 120);
  const fel = text(body.fel, 40);
  const beskrivning = text(body.beskrivning || body.meddelande, 2000);
  const epost = text(body.epost || body.email, 200);
  const banaId = text(body.bana_id, 120);
  const lat = text(body.lat, 32);
  const lng = text(body.lng, 32);

  if (!bana) return json(400, { ok: false, error: 'Banan saknas.' });
  if (!FEL.has(fel)) return json(400, { ok: false, error: 'Välj vad som inte stämmer.' });
  if (epost && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epost)) {
    return json(400, { ok: false, error: 'E-postadressen ser inte giltig ut.' });
  }

  const apiKey = context.env && context.env.RESEND_API_KEY;
  if (!apiKey) return json(500, { ok: false, error: 'Mejlet kunde inte skickas just nu.' });

  const lines = [
    'Bana: ' + bana,
    banaId ? 'Id: ' + banaId : '',
    ort ? 'Ort: ' + ort : '',
    lat && lng ? 'Koordinater: ' + lat + ', ' + lng : '',
    'Fel: ' + fel,
    beskrivning ? 'Beskrivning: ' + beskrivning : 'Beskrivning: (ingen)',
    epost ? 'Avsändare: ' + epost : 'Avsändare: (ingen e-post)',
  ].filter(Boolean);

  const html = '<p>' + lines.map(escapeHtml).join('<br>') + '</p>';
  const subject = 'Ändringsförslag: ' + bana + (ort ? ' · ' + ort : '');

  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Boulebanor.se <hej@mitis.se>',
        to: ['hej@mitis.se'],
        subject,
        html,
        text: lines.join('\n'),
        reply_to: epost || undefined,
      }),
    });
  } catch (error) {
    return json(500, { ok: false, error: 'Mejlet kunde inte skickas just nu.' });
  }

  if (!response.ok) return json(500, { ok: false, error: 'Mejlet kunde inte skickas just nu.' });
  return json(200, { ok: true });
}
