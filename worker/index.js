const PROJECT_ID = "dar-al-naeem-union";
const ALLOWED_ORIGIN = "https://wodhgar.github.io";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

function json(data, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
      "Cache-Control": "no-store"
    }
  });
}
function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}
function decodeJwtPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}
function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function verifyFirebaseToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token");
  const header = decodeJwtPart(parts[0]);
  const claims = decodeJwtPart(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("Invalid token header");
  const keysResponse = await fetch(FIREBASE_JWKS_URL, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!keysResponse.ok) throw new Error("Could not retrieve signing keys");
  const keySet = await keysResponse.json();
  const jwk = keySet.keys.find(key => key.kid === header.kid);
  if (!jwk) throw new Error("Unknown signing key");
  const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const signedData = new TextEncoder().encode(parts[0] + "." + parts[1]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, decodeBase64Url(parts[2]), signedData);
  const now = Math.floor(Date.now() / 1000);
  if (!valid || claims.aud !== PROJECT_ID ||
      claims.iss !== "https://securetoken.google.com/" + PROJECT_ID ||
      typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128 ||
      claims.exp <= now || claims.iat > now + 60 || claims.auth_time > now + 60) {
    throw new Error("Invalid token claims");
  }
  return claims;
}
function pemBytes(pem) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  return Uint8Array.from(atob(body), c => c.charCodeAt(0));
}
async function serviceAccessToken(env) {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) throw new Error("Service account secret is not configured");
  const account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (account.project_id !== PROJECT_ID || !account.client_email || !account.private_key) {
    throw new Error("Invalid Firebase service account configuration");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = base64Url(new TextEncoder().encode(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: GOOGLE_TOKEN_URL,
    iat: now,
    exp: now + 3600
  })));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey("pkcs8", pemBytes(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = unsigned + "." + base64Url(new Uint8Array(signature));
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Google service authentication failed");
  return data.access_token;
}
async function firestoreRequest(accessToken, path, options = {}) {
  const response = await fetch("https://firestore.googleapis.com/v1/projects/" + PROJECT_ID +
    "/databases/(default)/documents/" + path, {
      ...options,
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("Firestore request failed: " + response.status);
  return body;
}
async function aggregatePoll(pollId, uid, env) {
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(pollId)) throw new Error("Invalid poll ID");
  const token = await serviceAccessToken(env);
  const pollPath = "polls/" + encodeURIComponent(pollId);
  const poll = await firestoreRequest(token, pollPath);
  if (poll.fields?.status?.stringValue !== "active") throw new Error("Poll is not active");
  const ownVote = await fetch("https://firestore.googleapis.com/v1/projects/" + PROJECT_ID +
    "/databases/(default)/documents/" + pollPath + "/votes/" + encodeURIComponent(uid), {
      headers: { Authorization: "Bearer " + token }
    });
  if (!ownVote.ok) throw new Error("A recorded vote is required");
  const ownVoteDocument = await ownVote.json();
  const lastUpdate = Date.parse(poll.fields?.resultsUpdatedAt?.timestampValue || "");
  const ownVoteTime = Date.parse(ownVoteDocument.createTime || "");
  if (Number.isFinite(lastUpdate) && Number.isFinite(ownVoteTime) && ownVoteTime <= lastUpdate) {
    return {
      totalVotes: Number(poll.fields?.totalVotes?.integerValue || 0),
      resultCounts: (poll.fields?.resultCounts?.arrayValue?.values || []).map(value => Number(value.integerValue || 0))
    };
  }
  const options = poll.fields?.options?.arrayValue?.values || [];
  if (options.length < 2 || options.length > 8) throw new Error("Poll options are invalid");
  const queryUrl = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID +
    "/databases/(default)/documents/" + pollPath + ":runQuery";
  const queryResponse = await fetch(queryUrl, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "votes" }] } })
  });
  if (!queryResponse.ok) throw new Error("Could not aggregate poll votes");
  const rows = await queryResponse.json();
  const counts = Array(options.length).fill(0);
  for (const row of rows) {
    const value = row.document?.fields?.optionIndex?.integerValue;
    const index = Number(value);
    if (Number.isInteger(index) && index >= 0 && index < counts.length) counts[index]++;
  }
  const total = counts.reduce((sum, value) => sum + value, 0);
  const fields = {
    totalVotes: { integerValue: String(total) },
    resultCounts: { arrayValue: { values: counts.map(value => ({ integerValue: String(value) })) } },
    resultsUpdatedAt: { timestampValue: new Date().toISOString() }
  };
  const updateUrl = new URL("https://firestore.googleapis.com/v1/projects/" + PROJECT_ID +
    "/databases/(default)/documents/" + pollPath);
  for (const field of Object.keys(fields)) updateUrl.searchParams.append("updateMask.fieldPaths", field);
  const saved = await fetch(updateUrl, {
    method: "PATCH",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ fields })
  });
  if (!saved.ok) throw new Error("Could not save public poll results");
  return { totalVotes: total, resultCounts: counts };
}
function validImageSignature(bytes, type) {
  if (type === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (type === "image/webp") return bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (origin && origin !== ALLOWED_ORIGIN) return json({ success: false, error: "Origin not allowed" }, 403);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Max-Age": "86400", "Vary": "Origin"
      }});
    }
    const url = new URL(request.url);
    if (url.pathname === "/poll-results") {
      if (request.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
      const authorization = request.headers.get("Authorization") || "";
      if (!authorization.startsWith("Bearer ")) return json({ success: false, error: "Authentication required" }, 401);
      try {
        const claims = await verifyFirebaseToken(authorization.slice(7).trim());
        const body = await request.json();
        const result = await aggregatePoll(String(body.pollId || ""), claims.sub, env);
        return json({ success: true, ...result });
      } catch (error) {
        const message = String(error?.message || "");
        const status = message.includes("required") ? 403 : message.includes("not active") ? 409 : 500;
        return json({ success: false, error: status === 500 ? "Poll results service is not configured or failed" : message }, status);
      }
    }
    if (request.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
    if (!env.IMGBB_API_KEY) return json({ success: false, error: "Image service is not configured" }, 500);
    const contentType = request.headers.get("Content-Type") || "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data")) return json({ success: false, error: "Expected multipart form data" }, 415);
    const authorization = request.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) return json({ success: false, error: "Authentication required" }, 401);
    try {
      const claims = await verifyFirebaseToken(authorization.slice(7).trim());
      const adminUrl = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/admins/" + encodeURIComponent(claims.sub);
      const adminResponse = await fetch(adminUrl, { headers: { Authorization: "Bearer " + authorization.slice(7).trim() } });
      if (!adminResponse.ok) return json({ success: false, error: "Admin access denied" }, 403);
      const adminDocument = await adminResponse.json();
      if (adminDocument.fields?.role?.stringValue !== "admin") return json({ success: false, error: "Admin access denied" }, 403);
      const form = await request.formData();
      const file = form.get("image") || form.get("file");
      if (!file || typeof file === "string" || typeof file.size !== "number") return json({ success: false, error: "No image received" }, 400);
      if (file.size < 1 || file.size > MAX_IMAGE_BYTES) return json({ success: false, error: "Image must be 5 MB or smaller" }, 413);
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return json({ success: false, error: "Only JPG, PNG and WebP images are allowed" }, 415);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!validImageSignature(bytes, file.type)) return json({ success: false, error: "Image content does not match its file type" }, 415);
      const uploadForm = new FormData();
      uploadForm.append("image", new Blob([bytes], { type: file.type }), "union-image");
      const uploadUrl = new URL("https://api.imgbb.com/1/upload");
      uploadUrl.searchParams.set("key", env.IMGBB_API_KEY);
      const uploadResponse = await fetch(uploadUrl, { method: "POST", body: uploadForm });
      const uploadResult = await uploadResponse.json();
      if (!uploadResponse.ok || !uploadResult.success || !uploadResult.data?.url) return json({ success: false, error: "Image host rejected the upload" }, 502);
      return json({ success: true, url: uploadResult.data.url, display_url: uploadResult.data.display_url || uploadResult.data.url });
    } catch (error) {
      return json({ success: false, error: "Upload authorization or processing failed" }, 500);
    }
  }
};