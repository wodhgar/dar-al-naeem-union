const PROJECT_ID = "dar-al-naeem-union";
const ALLOWED_ORIGIN = "https://wodhgar.github.io";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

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

async function verifyFirebaseToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token");

  const header = decodeJwtPart(parts[0]);
  const claims = decodeJwtPart(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("Invalid token header");

  const keysResponse = await fetch(FIREBASE_JWKS_URL, {
    cf: { cacheTtl: 3600, cacheEverything: true }
  });
  if (!keysResponse.ok) throw new Error("Could not retrieve signing keys");

  const keySet = await keysResponse.json();
  const jwk = keySet.keys.find(key => key.kid === header.kid);
  if (!jwk) throw new Error("Unknown signing key");

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signedData = new TextEncoder().encode(parts[0] + "." + parts[1]);
  const signature = decodeBase64Url(parts[2]);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    signature,
    signedData
  );
  if (!valid) throw new Error("Invalid token signature");

  const now = Math.floor(Date.now() / 1000);
  if (
    claims.aud !== PROJECT_ID ||
    claims.iss !== "https://securetoken.google.com/" + PROJECT_ID ||
    typeof claims.sub !== "string" ||
    !claims.sub ||
    claims.sub.length > 128 ||
    claims.exp <= now ||
    claims.iat > now + 60 ||
    claims.auth_time > now + 60
  ) {
    throw new Error("Invalid token claims");
  }

  return claims;
}

async function isAdmin(uid, token) {
  const url = "https://firestore.googleapis.com/v1/projects/" +
    PROJECT_ID + "/databases/(default)/documents/admins/" +
    encodeURIComponent(uid);

  const result = await fetch(url, {
    headers: { Authorization: "Bearer " + token }
  });
  if (!result.ok) return false;

  const document = await result.json();
  return document.fields?.role?.stringValue === "admin";
}

function validImageSignature(bytes, type) {
  if (type === "image/jpeg") {
    return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (type === "image/png") {
    return bytes.length > 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 &&
      bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a &&
      bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  if (type === "image/webp") {
    return bytes.length > 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  return false;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (origin && origin !== ALLOWED_ORIGIN) {
      return json({ success: false, error: "Origin not allowed" }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    if (request.method !== "POST") {
      return json({ success: false, error: "Method not allowed" }, 405);
    }

    if (!env.IMGBB_API_KEY) {
      return json({ success: false, error: "Image service is not configured" }, 500);
    }

    const contentType = request.headers.get("Content-Type") || "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
      return json({ success: false, error: "Expected multipart form data" }, 415);
    }

    const authorization = request.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) {
      return json({ success: false, error: "Authentication required" }, 401);
    }

    try {
      const token = authorization.slice(7).trim();
      const claims = await verifyFirebaseToken(token);
      if (!(await isAdmin(claims.sub, token))) {
        return json({ success: false, error: "Admin access denied" }, 403);
      }

      const form = await request.formData();
      const file = form.get("image") || form.get("file");
      if (!file || typeof file === "string" || typeof file.size !== "number") {
        return json({ success: false, error: "No image received" }, 400);
      }
      if (file.size < 1 || file.size > MAX_IMAGE_BYTES) {
        return json({ success: false, error: "Image must be 5 MB or smaller" }, 413);
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        return json({ success: false, error: "Only JPG, PNG and WebP images are allowed" }, 415);
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!validImageSignature(bytes, file.type)) {
        return json({ success: false, error: "Image content does not match its file type" }, 415);
      }

      const uploadForm = new FormData();
      uploadForm.append("image", new Blob([bytes], { type: file.type }), "union-image");

      const uploadUrl = new URL("https://api.imgbb.com/1/upload");
      uploadUrl.searchParams.set("key", env.IMGBB_API_KEY);
      const uploadResponse = await fetch(uploadUrl, { method: "POST", body: uploadForm });
      const uploadResult = await uploadResponse.json();

      if (!uploadResponse.ok || !uploadResult.success || !uploadResult.data?.url) {
        return json({ success: false, error: "Image host rejected the upload" }, 502);
      }

      return json({
        success: true,
        url: uploadResult.data.url,
        display_url: uploadResult.data.display_url || uploadResult.data.url
      });
    } catch (error) {
      return json({ success: false, error: "Upload authorization or processing failed" }, 500);
    }
  }
};
