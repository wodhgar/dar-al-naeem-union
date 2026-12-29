const PROJECT_ID = "dar-al-naeem-union";
const ALLOWED_ORIGIN = "https://wodhgar.github.io";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const FIRESTORE_ROOT = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents";
const VOTE_API_PATHS = new Set(["/polls/vote", "/polls/results"]);
let serviceTokenCache = null;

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
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function encodeTextBase64Url(value) {
  return base64Url(new TextEncoder().encode(value));
}
function pemBytes(pem) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  return Uint8Array.from(atob(body), c => c.charCodeAt(0));
}
async function serviceAccessToken(env) {
  if (serviceTokenCache && serviceTokenCache.expiresAt > Date.now() + 60000) return serviceTokenCache.token;
  if (!env.FIREBASE_SERVICE_ACCOUNT) throw new Error("Service account is not configured");
  const account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  if (!account.client_email || !account.private_key || !account.token_uri) throw new Error("Invalid service account configuration");
  const now = Math.floor(Date.now() / 1000);
  const header = encodeTextBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = encodeTextBase64Url(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: account.token_uri,
    iat: now,
    exp: now + 3600
  }));
  const signingInput = header + "." + claims;
  const key = await crypto.subtle.importKey(
    "pkcs8", pemBytes(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput));
  const assertion = signingInput + "." + base64Url(new Uint8Array(signature));
  const response = await fetch(account.token_uri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("Service account token exchange failed");
  serviceTokenCache = { token: result.access_token, expiresAt: Date.now() + Number(result.expires_in || 3600) * 1000 };
  return result.access_token;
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
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, decodeBase64Url(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!valid) throw new Error("Invalid token signature");
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== PROJECT_ID || claims.iss !== "https://securetoken.google.com/" + PROJECT_ID ||
      typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128 ||
      !Number.isFinite(claims.exp) || !Number.isFinite(claims.iat) || !Number.isFinite(claims.auth_time) ||
      claims.exp <= now || claims.iat > now + 60 || claims.auth_time > now + 60 || claims.auth_time > claims.iat) throw new Error("Invalid token claims");
  return claims;
}
async function isAdmin(uid, token) {
  const response = await fetch(FIRESTORE_ROOT + "/admins/" + encodeURIComponent(uid), { headers: { Authorization: "Bearer " + token } });
  if (!response.ok) return false;
  const document = await response.json();
  return document.fields?.role?.stringValue === "admin";
}
function validImageSignature(bytes, type) {
  if (type === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (type === "image/webp") return bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}
function firestoreValue(value) {
  if (value.stringValue !== undefined) return value.stringValue;
  if (value.integerValue !== undefined) return Number(value.integerValue);
  if (value.booleanValue !== undefined) return value.booleanValue;
  if (value.timestampValue !== undefined) return value.timestampValue;
  if (value.arrayValue) return (value.arrayValue.values || []).map(firestoreValue);
  if (value.mapValue) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([k,v]) => [k, firestoreValue(v)]));
  return null;
}
function decodeDocument(document) {
  return Object.fromEntries(Object.entries(document.fields || {}).map(([k,v]) => [k, firestoreValue(v)]));
}
function intValue(n) { return { integerValue: String(n) }; }
function stringValue(s) { return { stringValue: String(s) }; }
function timestampValue(d) { return { timestampValue: d.toISOString() }; }
async function firestoreRequest(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: "Bearer " + token, ...(options.headers || {}) }
  });
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch {}
  if (!response.ok) {
    const error = new Error(data.error?.status || "Firestore request failed");
    error.status = response.status;
    throw error;
  }
  return data;
}
async function getDocument(path, token, transaction) {
  const url = new URL(FIRESTORE_ROOT + "/" + path);
  if (transaction) url.searchParams.set("transaction", transaction);
  try { return await firestoreRequest(url.toString(), token); }
  catch (e) { if (e.status === 404) return null; throw e; }
}
async function beginTransaction(token) {
  const result = await firestoreRequest(FIRESTORE_ROOT + ":beginTransaction", token, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ options: { readWrite: {} } })
  });
  return result.transaction;
}
async function commitTransaction(token, transaction, writes) {
  return firestoreRequest(FIRESTORE_ROOT + ":commit", token, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transaction, writes })
  });
}
function pollTimeState(poll) {
  const now = Date.now();
  const start = poll.startAt ? Date.parse(poll.startAt) : 0;
  const end = poll.endAt ? Date.parse(poll.endAt) : Infinity;
  if (poll.startAt && !Number.isFinite(start)) return "invalid";
  if (poll.endAt && !Number.isFinite(end)) return "invalid";
  if (start > now) return "not-started";
  if (end < now) return "ended";
  return "open";
}
function validPollOptions(options) {
  return Array.isArray(options) && options.length >= 2 && options.length <= 8 &&
    options.every(option => typeof option === "string" && option.trim().length > 0 && option.length <= 200);
}
async function legacyVoteCounts(pollId, poll, token) {
  const stored = Array.isArray(poll.voteCounts) ? poll.voteCounts : null;
  if (stored && stored.length === (poll.options || []).length &&
      stored.every(n => Number.isSafeInteger(Number(n)) && Number(n) >= 0)) return stored.map(Number);
  const counts = (poll.options || []).map(() => 0);
  let pageToken = "";
  do {
    const url = new URL(FIRESTORE_ROOT + "/polls/" + encodeURIComponent(pollId) + "/votes");
    url.searchParams.set("pageSize", "1000");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const page = await firestoreRequest(url.toString(), token);
    for (const vote of page.documents || []) {
      const index = Number(vote.fields?.optionIndex?.integerValue);
      if (Number.isInteger(index) && index >= 0 && index < counts.length) counts[index]++;
    }
    pageToken = page.nextPageToken || "";
  } while (pageToken);
  return counts;
}
function validCounts(counts, optionLength) {
  return Array.isArray(counts) && counts.length === optionLength &&
    counts.every(n => Number.isSafeInteger(Number(n)) && Number(n) >= 0);
}
async function pollResults(pollId, uid, token) {
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(pollId)) return { error: "Invalid poll ID", status: 400 };
  const pollPath = "polls/" + encodeURIComponent(pollId);
  const resultPath = "pollResults/" + encodeURIComponent(pollId);
  const votePath = pollPath + "/votes/" + encodeURIComponent(uid);
  for (let attempt = 0; attempt < 3; attempt++) {
    const transaction = await beginTransaction(token);
    const pollDoc = await getDocument(pollPath, token, transaction);
    const resultDoc = await getDocument(resultPath, token, transaction);
    const voteDoc = await getDocument(votePath, token, transaction);
    if (!pollDoc) return { error: "Poll not found", status: 404 };
    const poll = decodeDocument(pollDoc);
    if (poll.status !== "active") return { error: "Poll is not active", status: 409 };
    if (pollTimeState(poll) !== "open") return { error: "Poll is not currently open", status: 409 };
    if (!validPollOptions(poll.options)) return { error: "Poll options are invalid", status: 409 };
    const own = voteDoc ? decodeDocument(voteDoc) : null;
    const privateData = resultDoc ? decodeDocument(resultDoc) : null;
    const needsMigration = !privateData || !validCounts(privateData.counts, poll.options.length) ||
      Object.prototype.hasOwnProperty.call(poll, "voteCounts") ||
      Object.prototype.hasOwnProperty.call(poll, "totalVotes");
    let counts = privateData && validCounts(privateData.counts, poll.options.length)
      ? privateData.counts.map(Number)
      : await legacyVoteCounts(pollId, poll, token);
    if (needsMigration) {
      const resultName = FIRESTORE_ROOT + "/" + resultPath;
      const writes = [];
      if (!privateData || !validCounts(privateData.counts, poll.options.length)) {
        const migratedFields = {
          counts: { arrayValue: { values: counts.map(intValue) } },
          totalVotes: intValue(counts.reduce((x,y) => x+y, 0)),
          updatedAt: timestampValue(new Date())
        };
        writes.push(privateData
          ? { update: { name: resultName, fields: migratedFields }, updateMask: { fieldPaths: ["counts", "totalVotes", "updatedAt"] } }
          : { update: { name: resultName, fields: migratedFields }, currentDocument: { exists: false } });
      }
      if (Object.prototype.hasOwnProperty.call(poll, "voteCounts") || Object.prototype.hasOwnProperty.call(poll, "totalVotes")) {
        writes.push({ update: { name: FIRESTORE_ROOT + "/" + pollPath, fields: {} },
          updateMask: { fieldPaths: ["voteCounts", "totalVotes"] } });
      }
      try { await commitTransaction(token, transaction, writes); }
      catch (error) {
        if (attempt < 2 && ["ABORTED", "FAILED_PRECONDITION", "ALREADY_EXISTS"].includes(error.message)) continue;
        throw error;
      }
    }
    if (poll.showResults === false && !own) return { success: true, hasVoted: false, resultsHidden: true };
    return { success: true, hasVoted: !!own, optionIndex: own ? Number(own.optionIndex) : null,
      counts, totalVotes: counts.reduce((x,y) => x+y, 0) };
  }
  return { error: "Could not migrate poll results", status: 409 };
}
async function handlePollApi(request, env, path, claims) {
  const body = await request.json();
  const pollId = String(body.pollId || "");
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(pollId)) return json({ success: false, error: "معرّف الاستطلاع غير صحيح." }, 400);
  const uid = claims.sub;
  const token = await serviceAccessToken(env);
  if (path === "/polls/results") {
    const result = await pollResults(pollId, uid, token);
    return json(result, result.status || 200);
  }
  const optionIndex = Number(body.optionIndex);
  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 7) return json({ success: false, error: "الخيار المحدد غير صحيح." }, 400);
  const pollPath = "polls/" + encodeURIComponent(pollId);
  const votePath = pollPath + "/votes/" + encodeURIComponent(uid);
  const resultPath = "pollResults/" + encodeURIComponent(pollId);
  for (let attempt = 0; attempt < 4; attempt++) {
    const transaction = await beginTransaction(token);
    const pollDoc = await getDocument(pollPath, token, transaction);
    const voteDoc = await getDocument(votePath, token, transaction);
    const resultDoc = await getDocument(resultPath, token, transaction);
    if (!pollDoc) return json({ success: false, error: "الاستطلاع غير موجود." }, 404);
    const poll = decodeDocument(pollDoc);
    if (poll.status !== "active") return json({ success: false, error: "الاستطلاع غير نشط أو تم إيقافه." }, 409);
    const timing = pollTimeState(poll);
    if (timing === "not-started") return json({ success: false, error: "لم يبدأ التصويت بعد." }, 409);
    if (timing !== "open") return json({ success: false, error: "انتهى وقت التصويت أو بيانات الموعد غير صحيحة." }, 409);
    const options = Array.isArray(poll.options) ? poll.options : [];
    if (!validPollOptions(options)) return json({ success: false, error: "خيارات الاستطلاع غير صحيحة." }, 409);
    if (optionIndex >= options.length) return json({ success: false, error: "الخيار المحدد غير موجود." }, 400);
    if (voteDoc) return json({ success: false, error: "سبق لهذا الحساب التصويت في هذا الاستطلاع." }, 409);
    const existingResult = resultDoc ? decodeDocument(resultDoc) : null;
    const counts = existingResult && validCounts(existingResult.counts, options.length)
      ? existingResult.counts.map(Number)
      : await legacyVoteCounts(pollId, poll, token);
    counts[optionIndex] = (Number(counts[optionIndex]) || 0) + 1;
    const total = counts.reduce((a,b) => a+b, 0);
    const resultName = FIRESTORE_ROOT + "/" + resultPath;
    const voteName = FIRESTORE_ROOT + "/" + votePath;
    const resultFields = {
      counts: { arrayValue: { values: counts.map(intValue) } },
      totalVotes: intValue(total),
      updatedAt: timestampValue(new Date())
    };
    const resultWrite = resultDoc
      ? { update: { name: resultName, fields: resultFields }, updateMask: { fieldPaths: ["counts", "totalVotes", "updatedAt"] } }
      : { update: { name: resultName, fields: resultFields }, currentDocument: { exists: false } };
    const writes = [resultWrite,
      { update: { name: voteName, fields: {
        uid: stringValue(uid), optionIndex: intValue(optionIndex), createdAt: timestampValue(new Date())
      } }, currentDocument: { exists: false } }
    ];
    if (Object.prototype.hasOwnProperty.call(poll, "voteCounts") || Object.prototype.hasOwnProperty.call(poll, "totalVotes")) {
      writes.push({ update: { name: FIRESTORE_ROOT + "/" + pollPath, fields: {} },
        updateMask: { fieldPaths: ["voteCounts", "totalVotes"] } });
    }
    try {
      await commitTransaction(token, transaction, writes);
      return json({ success: true, message: "تم تسجيل صوتك.", hasVoted: true, optionIndex, counts, totalVotes: total });
    } catch (error) {
      if (attempt < 3 && ["ABORTED", "FAILED_PRECONDITION", "ALREADY_EXISTS"].includes(error.message)) continue;
      if (error.message === "ALREADY_EXISTS" || error.message === "FAILED_PRECONDITION") return json({ success: false, error: "سبق لهذا الحساب التصويت أو تغيّرت حالة الاستطلاع." }, 409);
      throw error;
    }
  }
  return json({ success: false, error: "تعذر إتمام التصويت الآن. حاول مرة أخرى." }, 409);
}
async function handleImageUpload(request, env, token, claims) {
  if (!env.IMGBB_API_KEY) return json({ success: false, error: "Image service is not configured" }, 500);
  if (!(await isAdmin(claims.sub, token))) return json({ success: false, error: "Admin access denied" }, 403);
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
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (origin && origin !== ALLOWED_ORIGIN) return json({ success: false, error: "Origin not allowed" }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN, "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400", "Vary": "Origin"
    }});
    if (request.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
    const authorization = request.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) return json({ success: false, error: "Authentication required" }, 401);
    const token = authorization.slice(7).trim();
    const path = new URL(request.url).pathname;
    const contentType = request.headers.get("Content-Type") || "";
    try {
      const claims = await verifyFirebaseToken(token).catch(error => {
        const unavailable = error instanceof TypeError || error.message === "Could not retrieve signing keys";
        throw Object.assign(new Error(error.message || "Token verification failed"), { authStatus: unavailable ? 503 : 401 });
      });
      if (contentType.toLowerCase().startsWith("multipart/form-data")) return await handleImageUpload(request, env, token, claims);
      if (!contentType.toLowerCase().includes("application/json") || !VOTE_API_PATHS.has(path)) return json({ success: false, error: "Unsupported request" }, 415);
      return await handlePollApi(request, env, path, claims);
    } catch (error) {
      if (error.authStatus) return json({ success: false, error: error.authStatus === 401 ? "رمز الدخول غير صالح أو منتهي الصلاحية." : "تعذر التحقق من الهوية مؤقتاً. حاول لاحقاً." }, error.authStatus);
      return json({ success: false, error: "تعذر تنفيذ الطلب. تحقق من إعدادات العامل وصلاحيات قاعدة البيانات." }, 500);
    }
  }
};