const express = require('express');
const { rateLimit } = require('express-rate-limit');
const controller = require('../controllers/authController');
const { exigirAutenticacao } = require('../middlewares/autenticacao');

const router = express.Router();

function limite(max, minutos) {
    return rateLimit({
        windowMs: minutos * 60 * 1000,
        limit: max,
        standardHeaders: true,
        legacyHeaders: false,
        message: { mensagem: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }
    });
}

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

router.post('/login', limite(10, 15), controller.login);
router.get('/me', exigirAutenticacao, controller.meuPerfil);
router.post('/logout', controller.logout);
router.post('/esqueci-senha', limite(5, 15), controller.esqueciSenha);
router.post('/redefinir-senha', limite(10, 15), controller.redefinirSenha);

module.exports = router;
