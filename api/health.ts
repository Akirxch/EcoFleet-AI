interface MinimalRequest {
  method?: string;
}

interface MinimalResponse {
  status: (code: number) => MinimalResponse;
  json: (body: unknown) => void;
}

export default function handler(req: MinimalRequest, res: MinimalResponse) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const backendConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0,
  );

  res.status(200).json({
    backendConfigured,
    service: 'FleetPulso Backend API',
  });
}
