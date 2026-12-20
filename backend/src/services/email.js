const nodemailer = require('nodemailer');

function modoEmail() {
    return process.env.SMTP_MODE || 'console';
}

function validarEmailConfig() {
    const modo = modoEmail();

    if (!['console', 'smtp', 'brevo'].includes(modo)) {
        throw new Error('Modo de e-mail inválido.');
    }

    if (
        modo === 'console' &&
        process.env.NODE_ENV === 'production'
    ) {
        throw new Error('Configure o envio real de e-mails.');
    }

    if (modo === 'brevo') {
        if (!process.env.BREVO_API_KEY) {
            throw new Error('Configure BREVO_API_KEY.');
        }

        if (!process.env.BREVO_FROM_EMAIL) {
            throw new Error('Configure BREVO_FROM_EMAIL.');
        }
    }

    if (modo === 'smtp') {
        const campos = [
            'SMTP_HOST',
            'SMTP_PORT',
            'SMTP_USER',
            'SMTP_PASS',
            'SMTP_FROM'
        ];

        for (const campo of campos) {
            if (!process.env[campo]) {
                throw new Error('Configure ' + campo);
            }
        }

        if (![465, 587].includes(Number(process.env.SMTP_PORT))) {
            throw new Error('Use a porta SMTP 465 ou 587.');
        }
    }
}

async function enviarBrevo(para, assunto, mensagem) {
    const resposta = await fetch(
        'https://api.brevo.com/v3/smtp/email',
        {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'content-type': 'application/json',
                'api-key': process.env.BREVO_API_KEY
            },
            body: JSON.stringify({
                sender: {
                    name: 'Nexus',
                    email: process.env.BREVO_FROM_EMAIL
                },
                to: [{ email: para }],
                subject: assunto,
                textContent: mensagem
            }),
            signal: AbortSignal.timeout(15000)
        }
    );

    if (!resposta.ok) {
        throw new Error(
            'Brevo: erro HTTP ' + resposta.status
        );
    }
}

let transporte;

async function enviarEmail(para, assunto, mensagem) {
    const modo = modoEmail();

    if (modo === 'brevo') {
        return enviarBrevo(para, assunto, mensagem);
    }

    if (modo === 'console') {
        if (process.env.NODE_ENV === 'production') {
            throw new Error(
                'Modo console bloqueado em produção.'
            );
        }

        console.log('[EMAIL DE TESTE LOCAL]');
        console.log('Para:', para);
        console.log('Assunto:', assunto);
        console.log(mensagem);
        return;
    }

    if (modo !== 'smtp') {
        throw new Error('Modo de e-mail inválido.');
    }

    if (!transporte) {
        const port = Number(process.env.SMTP_PORT);

        transporte = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port,
            secure: port === 465,
            requireTLS: port === 587,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000
        });
    }

    await transporte.sendMail({
        from: process.env.SMTP_FROM,
        to: para,
        subject: assunto,
        text: mensagem
    });
}

module.exports = {
    enviarEmail,
    validarEmailConfig
};