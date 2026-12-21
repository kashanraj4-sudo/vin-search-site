export async function handler(event) {
  const vin = (event.queryStringParameters?.vin || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-HJ-NPR-Z0-9]/g, '');

  if (vin.length !== 17) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Invalid VIN' }),
    };
  }

  const useMock = process.env.MOCK_MODE !== 'false';
  if (useMock) {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'mock',
        report: {
          vin,
          title_status: 'Clean / Verify Brands',
          brand_flags: [
            {
              brand: 'No salvage reported in sample',
              state: 'US',
              date: '2025-01-01',
              source: 'Demo Feed',
            },
          ],
          market_value: {
            trade_in: '$14,200',
            private_party: '$16,800',
            dealer_retail: '$19,400',
            note: 'Sample estimate — replace with real valuation provider.',
          },
          auction_photos: [
            {
              url: 'https://placehold.co/600x400/1e293b/ffffff?text=Front+Left+Angle',
              caption: 'Sample Lot #A-104 (Front Left)',
              date: '2024-08-12',
            },
            {
              url: 'https://placehold.co/600x400/334155/ffffff?text=Rear+Quarter+View',
              caption: 'Sample Lot #A-104 (Rear View)',
              date: '2024-08-12',
            },
          ],
        },
      }),
    };
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const providerKey = process.env.VEHICLE_DATA_API_KEY;

  if (!supabaseUrl || !serviceKey || !providerKey) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Missing server env vars' }),
    };
  }

  // 1. Check Supabase cache
  const cacheRes = await fetch(
    `${supabaseUrl}/rest/v1/vehicle_reports?vin=eq.${vin}&select=*`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    }
  );
  const cached = await cacheRes.json();
  if (Array.isArray(cached) && cached[0]) {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'cache', report: cached[0] }),
    };
  }

  // 2. Call commercial provider server-side
  const apiRes = await fetch(`https://api.example-provider.com/v1/vin/${vin}`, {
    headers: { Authorization: `Bearer ${providerKey}` },
  });
  if (!apiRes.ok) {
    return {
      statusCode: 502,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Provider fetch failed' }),
    };
  }
  const raw = await apiRes.json();

  const payload = {
    vin,
    title_status: raw.titleStatus || 'Unknown',
    brand_flags: raw.brands || [],
    liens: raw.liens || [],
    market_value: raw.valuation || {},
    auction_photos: raw.photos || [],
    provider_name: 'configured-provider',
    fetched_at: new Date().toISOString(),
  };

  // 3. Save in Supabase cache
  await fetch(`${supabaseUrl}/rest/v1/vehicle_reports`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify(payload),
  });

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: 'live', report: payload }),
  };
}
