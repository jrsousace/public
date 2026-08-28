import * as cadastro from './cadastro.js';
import * as planejamento from './planejamento.js';
import * as transporte from './transporte.js';
import * as monitoramento from './monitoramento.js';
import * as financeiro from './financeiro.js';
import * as usuarios from './usuarios.js';
import * as relatorios from './relatorios.js';
import * as miscelanea from './miscelanea.js';

window.TMS_MODULES = {
    cadastro,
    planejamento,
    transporte,
    monitoramento,
    financeiro,
    usuarios,
    relatorios,
    miscelanea
};

export function initModules() {
    cadastro.init();
    planejamento.init();
    transporte.init();
    monitoramento.init();
    financeiro.init();
    usuarios.init();
    relatorios.init();
    miscelanea.init();
}

// Opcional: inicialização automática quando o módulo é carregado
initModules();
