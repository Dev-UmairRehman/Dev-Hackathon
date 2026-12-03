export interface GoogleDriveTokenData {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
  scope?: string;
  userEmail?: string;
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
}

export function isGoogleDriveConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function getGoogleOAuthUrl(origin: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI || `${origin}/api/google-drive/callback`;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: [
      "https://www.googleapis.com/auth/drive.readonly",
      "https://www.googleapis.com/auth/userinfo.email",
    ].join(" "),
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForTokens(
  code: string,
  origin: string
): Promise<GoogleDriveTokenData> {
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI || `${origin}/api/google-drive/callback`;

  const body = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google OAuth token exchange failed: ${errText}`);
  }

  const json = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope?: string;
  };

  let userEmail: string | undefined;
  try {
    const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${json.access_token}` },
    });
    if (userRes.ok) {
      const userJson = (await userRes.json()) as { email?: string };
      userEmail = userJson.email;
    }
  } catch {
    // Non-fatal
  }

  return {
    access_token: json.access_token,
    refresh_token: json.refresh_token,
    expires_at: Date.now() + (json.expires_in - 60) * 1000,
    scope: json.scope,
    userEmail,
  };
}

export async function refreshGoogleAccessToken(
  tokenData: GoogleDriveTokenData
): Promise<GoogleDriveTokenData> {
  if (Date.now() < tokenData.expires_at) {
    return tokenData;
  }
  if (!tokenData.refresh_token) {
    throw new Error("Google Drive session expired. Please reconnect Google Drive.");
  }

  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
    refresh_token: tokenData.refresh_token,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error("Failed to refresh Google Drive token.");
  }

  const json = (await res.json()) as { access_token: string; expires_in: number };
  return {
    ...tokenData,
    access_token: json.access_token,
    expires_at: Date.now() + (json.expires_in - 60) * 1000,
  };
}

export async function listDriveDocuments(accessToken: string): Promise<DriveFileSummary[]> {
  const query = encodeURIComponent(
    "trashed = false and (mimeType = 'application/pdf' or mimeType = 'application/vnd.google-apps.document' or mimeType = 'text/plain' or mimeType contains 'image/')"
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&pageSize=30&fields=files(id,name,mimeType,size,modifiedTime)&orderBy=modifiedTime%20desc`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive API error: ${errText}`);
  }

  const data = (await res.json()) as { files?: DriveFileSummary[] };
  return data.files || [];
}

export async function downloadDriveFile(
  accessToken: string,
  file: DriveFileSummary
): Promise<{ text: string; base64?: string; mimeType: string; sizeBytes: number }> {
  // Google Docs must be exported as plain text or PDF
  if (file.mimeType === "application/vnd.google-apps.document") {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) {
      throw new Error(`Failed to export Google Doc ${file.name}`);
    }
    const text = await res.text();
    return {
      text,
      mimeType: "text/plain",
      sizeBytes: Buffer.byteLength(text, "utf8"),
    };
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) {
    throw new Error(`Failed to download Drive file ${file.name}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (file.mimeType.startsWith("text/")) {
    const text = buffer.toString("utf8");
    return {
      text,
      mimeType: file.mimeType,
      sizeBytes: buffer.length,
    };
  }

  return {
    text: `[Binary file synced from Google Drive: ${file.name} (${file.mimeType})]`,
    base64: buffer.toString("base64"),
    mimeType: file.mimeType,
    sizeBytes: buffer.length,
  };
}
