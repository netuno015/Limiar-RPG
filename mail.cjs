'use strict';

function createMailer(env = process.env) {
  const { LIMIAR_RESEND_KEY: key, LIMIAR_MAIL_FROM: from, LIMIAR_PUBLIC_URL: base } = env;
  if (!key || !from || !base) return null;
  const origin = new URL(base);
  if (origin.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(origin.hostname)) throw new Error('Use HTTPS em LIMIAR_PUBLIC_URL.');
  return async ({ to, purpose, token }) => {
    const url = new URL(origin);
    url.hash = `${purpose === 'confirm' ? 'confirmar' : 'redefinir'}=${token}`;
    const subject = purpose === 'confirm' ? 'Confirme seu e-mail no Limiar' : 'Redefina sua senha no Limiar';
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(9000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text: `${subject}\n\n${url.href}\n\nSe você não fez esta solicitação, ignore esta mensagem.` }),
    });
    if (!response.ok) throw new Error('O provedor de e-mail recusou a entrega.');
  };
}

module.exports = { createMailer };
