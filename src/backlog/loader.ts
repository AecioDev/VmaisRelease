import fs from 'node:fs';
import { interpretarBacklog, type Backlog } from './parser';

const CAMINHO_LOCAL = process.env.VMAIS_BACKLOG_PATH || 'D:\\NetMake\\VmaisAgent\\Backlog.md';

/**
 * Lê o Backlog.md direto do disco local (sempre atualizado).
 * Na Vercel (process.env.VERCEL) ou quando o arquivo não existe, marca como indisponível
 * para que nenhuma rota /backlog seja gerada no build de produção.
 */
export function carregarBacklog(): { backlog: Backlog; disponivel: boolean } {
  if (process.env.VERCEL || !fs.existsSync(CAMINHO_LOCAL)) {
    return { backlog: interpretarBacklog(''), disponivel: false };
  }
  const md = fs.readFileSync(CAMINHO_LOCAL, 'utf8');
  return { backlog: interpretarBacklog(md), disponivel: true };
}
