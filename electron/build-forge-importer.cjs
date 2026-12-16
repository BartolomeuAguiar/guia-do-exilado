'use strict';
/**
 * Safe allowlisted URL resolver for PoE 2 Build Forge inside Electron.
 * Fetches build share links (Mobalytics, poe2.ninja/poe.ninja, Maxroll, pobb.in,
 * pob.codes, poe2db.tw) from the main process to bypass browser CORS restrictions
 * while strictly blocking non-allowlisted hosts (SSRF protection).
 */

const ALLOWED_IMPORT_HOSTS = new Set([
  'maxroll.gg',
  'www.maxroll.gg',
  'planners.maxroll.gg',
  'poe.ninja',
  'www.poe.ninja',
  'poe2.ninja',
  'www.poe2.ninja',
  'mobalytics.gg',
  'www.mobalytics.gg',
  'pobb.in',
  'www.pobb.in',
  'pob.codes',
  'www.pob.codes',
  'poe2db.tw',
  'www.poe2db.tw',
]);

const MAX_IMPORT_BYTES = 4 * 1024 * 1024;
const IMPORT_TIMEOUT_MS = 12000;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function validateImportUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, error: 'URL inválida.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Apenas URLs http/https são aceitas.' };
  }
  const host = (parsed.hostname || '').toLowerCase();
  if (!ALLOWED_IMPORT_HOSTS.has(host)) {
    return {
      ok: false,
      error: `Domínio '${host}' não está na lista permitida (mobalytics.gg, poe2.ninja/poe.ninja, maxroll.gg, pobb.in, pob.codes, poe2db.tw).`,
    };
  }
  return { ok: true, parsed, host };
}

async function fetchAllowlistedText(url, accept = 'text/plain,application/json,text/html,*/*') {
  const check = validateImportUrl(url);
  if (!check.ok) throw new Error(check.error);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMPORT_TIMEOUT_MS);
  try {
    const resp = await fetch(check.parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: accept,
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    // Validate final URL after redirects against allowlist
    if (resp.url) {
      const redirCheck = validateImportUrl(resp.url);
      if (!redirCheck.ok) {
        return { status: 403, body: '' };
      }
    }
    const buf = await resp.arrayBuffer();
    if (buf.byteLength > MAX_IMPORT_BYTES) {
      throw new Error('Resposta excedeu o limite seguro de 4 MB.');
    }
    const body = Buffer.from(buf).toString('utf8');
    return { status: resp.status, body };
  } finally {
    clearTimeout(timer);
  }
}

function extractPobCodeFromText(text) {
  const stripped = String(text || '').trim();
  if (/^[A-Za-z0-9_+/\-=\s]{80,}$/.test(stripped) && (stripped.startsWith('eN') || stripped.startsWith('eJ'))) {
    return stripped.replace(/\s+/g, '');
  }
  const matches = [...String(text || '').matchAll(/(?<![A-Za-z0-9_-])(e[NJ][A-Za-z0-9_\-+/=]{120,})/g)].map(
    (m) => m[1]
  );
  if (matches.length) {
    matches.sort((a, b) => b.length - a.length);
    return matches[0];
  }
  return null;
}

async function resolveImportUrl(rawUrl, depth = 0) {
  if (depth > 2) {
    return { ok: false, status: 422, code: 'REDIRECT_LIMIT', error: 'Limite de redirecionamentos excedido.' };
  }
  const check = validateImportUrl(rawUrl);
  if (!check.ok) {
    return { ok: false, status: 403, code: 'HOST_NOT_ALLOWED', error: check.error };
  }
  const { parsed, host } = check;
  const pathname = parsed.pathname || '/';

  // 1. pobb.in/<id>
  if (host.endsWith('pobb.in')) {
    const m = pathname.match(/^\/([A-Za-z0-9_-]+)(?:\/raw)?\/?$/);
    if (!m) {
      return { ok: false, status: 400, code: 'INVALID_URL', error: 'URL pobb.in sem ID de build.' };
    }
    try {
      const { status, body } = await fetchAllowlistedText(`https://pobb.in/${m[1]}/raw`);
      const code = status === 200 ? extractPobCodeFromText(body) : null;
      if (code) return { ok: true, kind: 'pob_code', source: 'pobb.in', payload: code };
      return {
        ok: false,
        status: 502,
        code: 'FETCH_FAILED',
        source: 'pobb.in',
        error: `Não foi possível baixar o código de pobb.in (HTTP ${status}).`,
        hint: 'Abra o link no navegador, copie o código PoB (Copy) e cole diretamente no campo acima.',
      };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        code: 'FETCH_FAILED',
        source: 'pobb.in',
        error: String(err?.message || err),
        hint: 'Copie o código PoB bruto no site e cole diretamente aqui.',
      };
    }
  }

  // 2. pob.codes/<id>
  if (host.endsWith('pob.codes')) {
    const m = pathname.match(/^\/([A-Za-z0-9_-]+)/);
    if (m) {
      for (const cand of [`https://pob.codes/${m[1]}/raw`, parsed.toString()]) {
        try {
          const { status, body } = await fetchAllowlistedText(cand);
          const code = status === 200 ? extractPobCodeFromText(body) : null;
          if (code) return { ok: true, kind: 'pob_code', source: 'pob.codes', payload: code };
        } catch {
          // try next
        }
      }
    }
    return {
      ok: false,
      status: 502,
      code: 'FETCH_FAILED',
      source: 'pob.codes',
      error: 'Não foi possível obter o código de pob.codes.',
      hint: 'Copie o código PoB bruto no site e cole diretamente aqui.',
    };
  }

  // 3. poe.ninja / poe2.ninja
  if (host.endsWith('poe.ninja') || host.endsWith('poe2.ninja')) {
    const mPob = pathname.match(/^\/(?:poe2\/)?pob\/(?:raw\/)?([A-Za-z0-9_-]+)/);
    if (mPob) {
      const pobId = mPob[1];
      for (const rawTarget of [
        `https://poe.ninja/poe2/pob/raw/${pobId}`,
        `https://poe2.ninja/pob/raw/${pobId}`,
      ]) {
        try {
          const { status, body } = await fetchAllowlistedText(rawTarget);
          const code = status === 200 ? extractPobCodeFromText(body) : null;
          if (code) return { ok: true, kind: 'pob_code', source: 'poe2.ninja', payload: code };
        } catch {
          // try next
        }
      }
      return {
        ok: false,
        status: 502,
        code: 'CLOUDFLARE_OR_DYNAMIC',
        source: 'poe2.ninja',
        error: 'poe2.ninja recusou o download direto do link PoB.',
        hint: "Na página do poe2.ninja, clique em 'Copy PoB' no topo da página do personagem e cole o código (eN...) aqui.",
      };
    }

    const mChar = pathname.match(/^\/(?:poe2\/)?(?:builds|profile)\/([^/]+)\/character\/([^/]+)\/([^/?#]+)/);
    if (mChar) {
      try {
        const { status, body } = await fetchAllowlistedText(parsed.toString());
        const code = status === 200 ? extractPobCodeFromText(body) : null;
        if (code) return { ok: true, kind: 'pob_code', source: 'poe2.ninja', payload: code };
      } catch {
        // fallback below
      }
      return {
        ok: false,
        status: 422,
        code: 'CLOUDFLARE_OR_DYNAMIC',
        source: 'poe2.ninja',
        error: 'Perfis dinâmicos do poe2.ninja exigem copiar o código PoB (ou link poe.ninja/poe2/pob/...).',
        hint: "Na página do personagem no poe2.ninja, clique em 'PoB' / 'Copy' no canto superior direito e cole o código (eN...) aqui.",
      };
    }

    return {
      ok: false,
      status: 400,
      code: 'UNSUPPORTED_PATH',
      source: 'poe2.ninja',
      error: 'Formato de link do poe2.ninja não reconhecido.',
      hint: 'Use um link poe.ninja/poe2/pob/<id> ou cole o código PoB copiado da página do personagem.',
    };
  }

  // 4. Maxroll (PoB host + PoE2Planner)
  if (host.endsWith('maxroll.gg')) {
    const mPob = pathname.match(/^\/poe2\/pob\/([A-Za-z0-9_-]+)/);
    if (mPob) {
      const pobId = mPob[1];
      for (const cand of [
        `https://maxroll.gg/poe2/api/pob/${pobId}`,
        `https://planners.maxroll.gg/profiles/poe2/pob/${pobId}`,
        `https://maxroll.gg/poe2/pob/${pobId}`,
      ]) {
        try {
          const { status, body } = await fetchAllowlistedText(cand);
          const code = status === 200 ? extractPobCodeFromText(body) : null;
          if (code) return { ok: true, kind: 'pob_code', source: 'maxroll', payload: code };
        } catch {
          // try next
        }
      }
      return {
        ok: false,
        status: 502,
        code: 'CLOUDFLARE_OR_DYNAMIC',
        source: 'maxroll',
        error: 'Não foi possível extrair automaticamente o PoB do Maxroll.',
        hint: "Na página maxroll.gg/poe2/pob, clique em 'Copy Code' (ou 'Download .build') e cole/solte aqui.",
      };
    }

    const mPlan = pathname.match(/^\/poe2\/planner\/([A-Za-z0-9_-]+)/);
    if (mPlan) {
      const planId = mPlan[1];
      for (const cand of [
        `https://planners.maxroll.gg/profiles/poe2/${planId}`,
        `https://planners.maxroll.gg/profiles/load/poe2/${planId}`,
      ]) {
        try {
          const { status, body } = await fetchAllowlistedText(cand, 'application/json,*/*');
          if (status === 200 && body.trimStart().startsWith('{')) {
            return { ok: true, kind: 'maxroll_planner', source: 'maxroll', payload: JSON.parse(body) };
          }
        } catch {
          // try next
        }
      }
      return {
        ok: false,
        status: 502,
        code: 'CLOUDFLARE_OR_DYNAMIC',
        source: 'maxroll',
        error: 'O Maxroll Planner não retornou o perfil JSON diretamente.',
        hint: "No Maxroll PoE2Planner, exporte como 'PoB Code' ou '.build file' e cole/solte aqui.",
      };
    }

    try {
      const { status, body } = await fetchAllowlistedText(parsed.toString());
      if (status === 200) {
        const code = extractPobCodeFromText(body);
        if (code) return { ok: true, kind: 'pob_code', source: 'maxroll', payload: code };
        const mEmbed = body.match(/https:\/\/maxroll\.gg\/poe2\/(?:pob|planner)\/[A-Za-z0-9_-]+/);
        if (mEmbed) return resolveImportUrl(mEmbed[0], depth + 1);
      }
    } catch {
      // fallback below
    }
    return {
      ok: false,
      status: 422,
      code: 'CLOUDFLARE_OR_DYNAMIC',
      source: 'maxroll',
      error: 'Guia do Maxroll não expôs um código PoB direto no HTML.',
      hint: "Abra a seção 'Build Planner / PoB' do guia no Maxroll, copie o código PoB (ou baixe o arquivo .build) e cole aqui.",
    };
  }

  // 5. Mobalytics
  if (host.endsWith('mobalytics.gg')) {
    try {
      const { status, body } = await fetchAllowlistedText(parsed.toString());
      if (status === 200) {
        const code = extractPobCodeFromText(body);
        if (code) return { ok: true, kind: 'pob_code', source: 'mobalytics', payload: code };
        const mPobLink = body.match(
          /https:\/\/(?:pobb\.in|maxroll\.gg\/poe2\/pob|poe\.ninja\/poe2\/pob)\/[A-Za-z0-9_-]+/
        );
        if (mPobLink) {
          const res = await resolveImportUrl(mPobLink[0], depth + 1);
          if (res.ok) return { ...res, source: 'mobalytics' };
        }
        const mNext = body.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
        if (mNext) {
          const code2 = extractPobCodeFromText(mNext[1]);
          if (code2) return { ok: true, kind: 'pob_code', source: 'mobalytics', payload: code2 };
        }
      }
    } catch {
      // fallback below
    }
    return {
      ok: false,
      status: 422,
      code: 'CLOUDFLARE_OR_DYNAMIC',
      source: 'mobalytics',
      error: 'Mobalytics carrega variantes dinamicamente / usa proteção anti-bot na página web.',
      hint: "Na página do guia no Mobalytics, clique em 'Path of Building Code → Copy Code' (ou 'Build Planner Export → Download Build File' .build) e cole/solte aqui!",
    };
  }

  // 6. poe2db.tw
  if (host.endsWith('poe2db.tw')) {
    try {
      const { status, body } = await fetchAllowlistedText(parsed.toString());
      const code = status === 200 ? extractPobCodeFromText(body) : null;
      if (code) return { ok: true, kind: 'pob_code', source: 'poe2db', payload: code };
    } catch {
      // fallback below
    }
    return {
      ok: false,
      status: 422,
      code: 'FETCH_FAILED',
      source: 'poe2db',
      error: 'Não foi encontrado um código PoB2 embutido neste link do poe2db.tw.',
      hint: 'Exporte o código PoB2 ou o arquivo .build e cole aqui.',
    };
  }

  return { ok: false, status: 400, code: 'UNSUPPORTED', error: 'URL não suportada.' };
}

module.exports = {
  ALLOWED_IMPORT_HOSTS,
  validateImportUrl,
  resolveImportUrl,
};
