/* Tiny Supabase REST client (no SDK). Friends can only INSERT pending rows and READ approved rows.
   The owner logs in on admin.html; the session token is kept in localStorage on that browser only. */
(() => {
  const C = window.SHUBHLIST_CONFIG || {}, base = (C.supabaseUrl || "").replace(/\/$/, ""), key = C.supabaseKey || "";
  const enabled = !!(base && key), AK = "shubhlist.admin", CACHE = "shubhlist.cloudcache";
  const hdr = (tok, extra) => ({ apikey: key, Authorization: "Bearer " + (tok || key), "Content-Type": "application/json", ...extra });
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (_) { return null; } };
  const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };

  async function rest(path, { method = "GET", body, tok, prefer } = {}) {
    const r = await fetch(base + "/rest/v1/" + path, { method, headers: hdr(tok, prefer ? { Prefer: prefer } : {}), body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error((await r.text().catch(() => "")) || r.status);
    return r.status === 204 ? null : r.json().catch(() => null);
  }
  async function auth(path, body) {
    const r = await fetch(base + "/auth/v1/" + path, { method: "POST", headers: hdr(), body: JSON.stringify(body) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error_description || j.msg || "Login failed"); return j;
  }
  const saveSession = j => { const s = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000, email: j.user?.email }; write(AK, s); return s; };

  const Cloud = {
    enabled, cachedApproved: () => read(CACHE) || [],
    async fetchApproved() { const rows = await rest("items?status=eq.approved&select=*&order=created_at.asc"); write(CACHE, rows); return rows; },
    async submit(item) { await rest("items", { method: "POST", body: item, prefer: "return=minimal" }); },
    async login(email, password) { return saveSession(await auth("token?grant_type=password", { email, password })); },
    logout() { write(AK, null); },
    async token() { // returns a valid admin access token or null
      const s = read(AK); if (!s) return null; if (Date.now() < s.exp) return s.access;
      try { return saveSession(await auth("token?grant_type=refresh_token", { refresh_token: s.refresh })).access; } catch (_) { write(AK, null); return null; }
    },
    isAdmin: () => { const s = read(AK); return !!(s && Date.now() < s.exp + 3600e3); },
    async adminList(status) { return rest(`items?status=eq.${status}&select=*&order=created_at.desc`, { tok: await Cloud.token() }); },
    async adminAdd(item) { return rest("items", { method: "POST", body: item, tok: await Cloud.token(), prefer: "return=representation" }); },
    async adminUpdate(id, patch) { await rest("items?id=eq." + id, { method: "PATCH", body: patch, tok: await Cloud.token(), prefer: "return=minimal" }); },
    async adminDelete(id) { await rest("items?id=eq." + id, { method: "DELETE", tok: await Cloud.token(), prefer: "return=minimal" }); }
  };
  window.Cloud = Cloud;
})();
