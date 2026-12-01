import type { AstroCookies } from 'astro';

const MULTIPLICADOR = 987321;
const FUSO = 'America/Cuiaba';
const COOKIE_NOME = 'vmais_bl_k';

function partesDataNoFuso(data: Date): { dia: number; mes: number; ano: number } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const partes = fmt.formatToParts(data);
  const get = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value ?? 0);
  return { dia: get('day'), mes: get('month'), ano: get('year') };
}

/** Fórmula: (dia + mês + ano) × 987321 */
export function calcularChave(dia: number, mes: number, ano: number): string {
  return String((dia + mes + ano) * MULTIPLICADOR);
}

/** Retorna as chaves válidas: hoje e ontem no fuso America/Cuiaba (UTC-4). */
export function chavesValidas(agora = new Date()): string[] {
  const hoje = partesDataNoFuso(agora);
  const ontemDate = new Date(agora.getTime() - 24 * 60 * 60 * 1000);
  const ontem = partesDataNoFuso(ontemDate);
  const cHoje = calcularChave(hoje.dia, hoje.mes, hoje.ano);
  const cOntem = calcularChave(ontem.dia, ontem.mes, ontem.ano);
  return cHoje === cOntem ? [cHoje] : [cHoje, cOntem];
}

/**
 * Extrai o valor da chave na query string.
 * Aceita `?2013127519` (formato principal) e também `?chave=2013127519` / `?k=2013127519`.
 */
function extrairChaveUrl(url: URL): string | null {
  const raw = url.search.replace(/^\?/, '').trim();
  if (!raw) return null;

  // Caso principal: ?2013127519 (apenas dígitos, opcionalmente seguido de outros params)
  for (const [k, v] of url.searchParams.entries()) {
    if (/^\d+$/.test(k) && v === '') return k;
    if ((k === 'chave' || k === 'k' || k === 'key') && /^\d+$/.test(v)) return v;
  }

  if (/^\d+$/.test(raw)) return raw;
  return null;
}

export function validarAcessoBacklog(
  url: URL,
  cookies: AstroCookies,
  agora = new Date()
): { autorizado: boolean; viaUrl: boolean } {
  const validas = chavesValidas(agora);
  const chaveUrl = extrairChaveUrl(url);

  if (chaveUrl && validas.includes(chaveUrl)) {
    cookies.set(COOKIE_NOME, chaveUrl, {
      httpOnly: true,
      sameSite: 'lax',
      secure: url.protocol === 'https:',
      path: '/backlog',
      maxAge: 60 * 60 * 12, // 12 horas
    });
    return { autorizado: true, viaUrl: true };
  }

  // Se o usuário passou uma chave na URL, mas ela está errada, recusa mesmo que tenha cookie antigo.
  if (chaveUrl) {
    return { autorizado: false, viaUrl: true };
  }

  const chaveCookie = cookies.get(COOKIE_NOME)?.value;
  if (chaveCookie && validas.includes(chaveCookie)) {
    return { autorizado: true, viaUrl: false };
  }

  return { autorizado: false, viaUrl: false };
}
