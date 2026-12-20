-- Execute no banco nexus já utilizado pelo backend, com usuário administrador.
-- Apenas cria tabelas novas. Não modifica vendas, estoque, pagamentos ou clientes.
CREATE TABLE IF NOT EXISTS wa_controle (
 id TINYINT PRIMARY KEY,
 ativo TINYINT NOT NULL DEFAULT 0,
 ativado_em TIMESTAMP NULL,
 lease_token CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 lease_ate TIMESTAMP NULL,
 ultima_execucao TIMESTAMP NULL
) ENGINE=InnoDB;
INSERT INTO wa_controle(id) VALUES(1) ON DUPLICATE KEY UPDATE id=id;

CREATE TABLE IF NOT EXISTS wa_consentimentos (
 cliente_id INT PRIMARY KEY,
 telefone VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 ativo TINYINT NOT NULL DEFAULT 0,
 autorizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 alterado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 usuario_id INT NULL,
 UNIQUE KEY uq_wa_telefone(telefone)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wa_mensagens (
 chave VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 cliente_id INT NOT NULL,
 venda_id INT NULL,
 telefone VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 tipo VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 dia CHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 estado VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 wamid VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL,
 erro VARCHAR(40) NULL,
 criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_wa_wamid(wamid),
 INDEX idx_wa_dia(dia),
 INDEX idx_wa_cliente(cliente_id,criado_em)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wa_entrada (
 wamid VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 telefone VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 texto VARCHAR(1000) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
 recebido_epoch BIGINT NOT NULL,
 criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_wa_entrada_tel(telefone,recebido_epoch)
) ENGINE=InnoDB;
