const nodemailer = require('nodemailer');

function modoEmail() {
    return process.env.SMTP_MODE || 'console';
}

function validarEmailConfig() {
    const modo = modoEmail();
    if (!['console', 'smtp'].includes(modo)) {
        throw new Error('SMTP_MODE deve ser console ou smtp.');
    }
    if (modo === 'console' && process.env.NODE_ENV === 'production') {
        throw new Error('Configure SMTP real antes de publicar.');
    }
    if (modo === 'smtp') {
        const campos = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'];
        for (const campo of campos) {
            if (!process.env[campo]) throw new Error('Configure ' + campo + ' no .env.');
        }
        const porta = Number(process.env.SMTP_PORT);
        if (![465, 587].includes(porta)) throw new Error('Use a porta SMTP 465 ou 587.');
    }
}

let transporte;
async function enviarEmail(para, assunto, mensagem) {
    if (modoEmail() === 'console') {
        if (process.env.NODE_ENV === 'production') throw new Error('Modo console bloqueado em producao.');
        console.log('\n[EMAIL DE TESTE LOCAL]');
        console.log('Para:', para);
        console.log('Assunto:', assunto);
        console.log(mensagem);
        return;
    }

    if (!transporte) {
        const port = Number(process.env.SMTP_PORT);
        transporte = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port,
            secure: port === 465,
            requireTLS: port === 587,
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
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

module.exports = { enviarEmail, validarEmailConfig };
