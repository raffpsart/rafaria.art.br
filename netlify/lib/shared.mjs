// shared bits for the comment functions
export const DAY = 24 * 60 * 60 * 1000;
export const MAX_TEXT = 50, MAX_BY = 20, MAX_LIST = 400;   // the page picks a random 20 of these
export const PLACES = { main: 'fundo da página', name: 'Rafael de Faria', logo: 'logo rfps', wow: 'Wow', pill: 'soluções criativas', cta: 'Bora criar junto', box: 'Entre em contato', port: 'Meu portfólio', insta: 'Instagram' };
// comment keys look like c/<13-digit time>-<random>, so the time can be read without opening the blob
export const keyTime = key => Number((key.split('/')[1] || '').split('-')[0]) || 0;
export const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
