/**
 * Interpreta o Backlog.md (formato do VmaisAgent) sem alterar o conteúdo:
 *   ## Grupo            → grupo (Pendentes, Épico..., Concluídos)
 *   ### Subgrupo        → subgrupo (Bugs, Fase 1..., etc.)
 *   - [ ] / [x] / [~]   → tarefa (pendente / concluída / pausada)
 *     `BL-001` **Título** — descrição ... *Adicionado em AAAA-MM-DD.*
 */

export type Status = 'pendente' | 'pausado' | 'concluido';

export interface Tarefa {
  slug: string;
  codigo: string | null;
  titulo: string;
  descricao: string;
  status: Status;
  grupo: string;
  subgrupo: string | null;
  adicionado: string | null;
  concluido: string | null;
  versao: string | null;
}

export interface Subgrupo {
  titulo: string | null;
  tarefas: Tarefa[];
}

export interface Grupo {
  id: string;
  titulo: string;
  texto: string[];
  subgrupos: Subgrupo[];
}

export interface Backlog {
  titulo: string;
  introducao: string[];
  proximoCodigo: string | null;
  grupos: Grupo[];
  tarefas: Tarefa[];
}

const RE_TAREFA = /^\s*[-*]\s+\[( |x|X|~)\]\s+(.*)$/;
const RE_CODIGO = /^`(BL-\d+)`\s*/;
const RE_TITULO = /^\*\*(.+?)\*\*\s*(?:[—–-]\s*)?/;

export function slugify(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/`|\*/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function dataApos(texto: string, re: RegExp): string | null {
  const m = texto.match(re);
  return m ? m[1] : null;
}

export function interpretarBacklog(md: string): Backlog {
  const linhas = md.replace(/\r\n?/g, '\n').split('\n');
  const backlog: Backlog = { titulo: 'Backlog', introducao: [], proximoCodigo: null, grupos: [], tarefas: [] };
  const slugsUsados = new Set<string>();

  let grupo: Grupo | null = null;
  let subgrupo: Subgrupo | null = null;
  let ultima: Tarefa | null = null;

  const novoSubgrupo = (titulo: string | null) => {
    if (!grupo) return null;
    const s: Subgrupo = { titulo, tarefas: [] };
    grupo.subgrupos.push(s);
    return s;
  };

  for (const linha of linhas) {
    const t = linha.trim();

    if (/^#\s+/.test(t)) {
      backlog.titulo = t.replace(/^#\s+/, '');
      ultima = null;
      continue;
    }
    if (/^##\s+/.test(t)) {
      const titulo = t.replace(/^##\s+/, '');
      grupo = { id: slugify(titulo), titulo, texto: [], subgrupos: [] };
      backlog.grupos.push(grupo);
      subgrupo = null;
      ultima = null;
      continue;
    }
    if (/^###\s+/.test(t)) {
      subgrupo = novoSubgrupo(t.replace(/^###\s+/, ''));
      ultima = null;
      continue;
    }

    const m = linha.match(RE_TAREFA);
    if (m) {
      if (!grupo) continue;
      if (!subgrupo) subgrupo = novoSubgrupo(null);
      let resto = m[2].trim();

      const mc = resto.match(RE_CODIGO);
      const codigo = mc ? mc[1] : null;
      if (mc) resto = resto.slice(mc[0].length);

      const mt = resto.match(RE_TITULO);
      const titulo = mt ? mt[1] : resto;
      const descricao = mt ? resto.slice(mt[0].length) : '';

      const marca = m[1].toLowerCase();
      const status: Status =
        marca === 'x' ? 'concluido' : marca === '~' || /pausad|adiad/i.test(subgrupo?.titulo ?? '') ? 'pausado' : 'pendente';

      let slug = codigo ?? slugify(titulo).slice(0, 70).replace(/-+$/, '');
      if (slugsUsados.has(slug)) {
        let n = 2;
        while (slugsUsados.has(`${slug}-${n}`)) n++;
        slug = `${slug}-${n}`;
      }
      slugsUsados.add(slug);

      const tudo = `${titulo} ${descricao}`;
      const tarefa: Tarefa = {
        slug,
        codigo,
        titulo,
        descricao,
        status,
        grupo: grupo.titulo,
        subgrupo: subgrupo?.titulo ?? null,
        adicionado:
          dataApos(tudo, /(?:Adicionado|Criado|Desmembrado[^*]*?)\s+(?:e concluído\s+)?em (\d{4}-\d{2}-\d{2})/i),
        concluido: dataApos(tudo, /(?:Concluído|concluído|Entrou|Decisão)[^*]*?em (\d{4}-\d{2}-\d{2})/),
        versao: dataApos(tudo, /\((v\d+)[^)]*\)/),
      };
      subgrupo!.tarefas.push(tarefa);
      backlog.tarefas.push(tarefa);
      ultima = tarefa;
      continue;
    }

    if (!t) {
      continue;
    }

    // Linha de continuação indentada de uma tarefa.
    if (ultima && /^\s{2,}/.test(linha)) {
      ultima.descricao += `\n${t}`;
      continue;
    }

    ultima = null;
    const mp = t.match(/^\*\*Próximo código disponível:\*\*\s*`?([^`\s]+)`?/i);
    if (mp) {
      backlog.proximoCodigo = mp[1];
      continue;
    }
    if (/^-{3,}$/.test(t)) continue;
    if (grupo) grupo.texto.push(t);
    else backlog.introducao.push(t);
  }

  // Remove subgrupos vazios.
  for (const g of backlog.grupos) g.subgrupos = g.subgrupos.filter((s) => s.tarefas.length > 0 || s.titulo);
  return backlog;
}

const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Markdown inline (código, negrito, itálico) → HTML, com o HTML original escapado. */
export function inlineHtml(texto: string): string {
  const codigos: string[] = [];
  let s = texto.replace(/`([^`]+)`/g, (_, c) => {
    codigos.push(`<code>${escapar(c)}</code>`);
    return `\u0000${codigos.length - 1}\u0000`;
  });
  s = escapar(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\w*])\*(?!\s)(.+?)(?<!\s)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/\n/g, '<br />');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => codigos[Number(i)]);
}

/** Texto puro para a busca. */
export function textoPuro(texto: string): string {
  return texto.replace(/[`*]/g, '').replace(/\s+/g, ' ').trim();
}

/** AAAA-MM-DD → dd/mm/aaaa */
export function dataBr(iso: string | null): string {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

export const ROTULO_STATUS: Record<Status, string> = {
  pendente: 'Pendente',
  pausado: 'Pausado / adiado',
  concluido: 'Concluído',
};

export const CLASSE_STATUS: Record<Status, string> = {
  pendente: 'pend',
  pausado: 'warn',
  concluido: 'ok',
};
