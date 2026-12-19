const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const controller = require('../controllers/produtoController');
const { ErroEstoque, LIMITE_FOTO } = require('../utils/estoque');

const router = express.Router();
const limiteAlteracoes = rateLimit({
    windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false,
    message: { mensagem: 'Muitas alterações. Aguarde um minuto.' }
});
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LIMITE_FOTO, files: 1, fields: 10, fieldSize: 4096, parts: 12 },
    fileFilter(req, file, cb) {
        if (!['image/jpeg','image/png','image/webp'].includes(file.mimetype)) {
            return cb(new ErroEstoque('Selecione JPG, PNG ou WebP.'));
        }
        cb(null, true);
    }
}).single('foto');

function executar(fn) {
    return (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);
}

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
router.get('/', executar(controller.listar));
router.get('/resumo', executar(controller.resumo));
router.get('/:id/foto', executar(controller.foto));
router.get('/:id/movimentacoes', executar(controller.historico));
router.post('/', limiteAlteracoes, upload, executar(controller.criar));
router.put('/:id', limiteAlteracoes, upload, executar(controller.editar));
router.post('/:id/movimentacoes', limiteAlteracoes, executar(controller.movimentar));
router.delete('/:id', limiteAlteracoes, executar(controller.arquivar));
router.patch('/:id/restaurar', limiteAlteracoes, executar(controller.restaurar));

// Tratamento apenas dos erros de validacao e upload deste modulo.
router.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ErroEstoque) return res.status(err.status).json({ mensagem: err.message });
    if (err instanceof multer.MulterError) {
        return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
            mensagem: err.code === 'LIMIT_FILE_SIZE' ? 'A foto deve ter até 2 MB.' : 'Envio de imagem inválido.'
        });
    }
    next(err);
});

module.exports = router;
