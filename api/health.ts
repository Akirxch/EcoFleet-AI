interface MinimalRequest {
  method?: string;
}

interface MinimalResponse {
  status: (code: number) => MinimalResponse;
  json: (body: unknown) => void;
}

function resolveHealthStatus(): {
  backendConfigured: boolean;
  mode: 'vertex-ai' | 'vertex-ai-invalid' | 'ai-studio' | 'unconfigured';
  location?: string;
} {
  const rawServiceAccount = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  const envProject = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'global';

  if (rawServiceAccount) {
    try {
      const jsonText = rawServiceAccount.startsWith('{')
        ? rawServiceAccount
        : Buffer.from(rawServiceAccount, 'base64').toString('utf8');
      const parsed = JSON.parse(jsonText) as {
        project_id?: unknown;
        client_email?: unknown;
        private_key?: unknown;
      };
      const project = envProject || (typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '');
      const valid =
        typeof parsed.client_email === 'string' &&
        typeof parsed.private_key === 'string' &&
        project.length > 0;

      return valid
        ? { backendConfigured: true, mode: 'vertex-ai', location }
        : { backendConfigured: false, mode: 'vertex-ai-invalid', location };
    } catch {
      return { backendConfigured: false, mode: 'vertex-ai-invalid', location };
    }
  }

  const hasGeminiKey = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0,
  );
  if (hasGeminiKey) {
    return { backendConfigured: true, mode: 'ai-studio' };
  }

  return { backendConfigured: false, mode: 'unconfigured' };
}

export default function handler(req: MinimalRequest, res: MinimalResponse) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const status = resolveHealthStatus();

  res.status(200).json({
    ...status,
    service: 'FleetPulso Backend API',
  });
}
