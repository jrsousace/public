/**
 * Módulo Qualidade - Arquitetura Vanilla JS
 * Usa templates e delegação de eventos para gerenciar a página
 */

// ============================================================================
// ESTADO CENTRALIZADO
// ============================================================================

const QualidadeState = {
    currentLanguage: 'pt',
    expandedModules: new Set(),
    
    toggleModule: (moduleId) => {
        if (QualidadeState.expandedModules.has(moduleId)) {
            QualidadeState.expandedModules.delete(moduleId);
        } else {
            QualidadeState.expandedModules.add(moduleId);
        }
    },
    
    isModuleExpanded: (moduleId) => {
        return QualidadeState.expandedModules.has(moduleId);
    }
};

// ============================================================================
// TEMPLATES - Funções que retornam HTML como strings
// ============================================================================

const Templates = {
    /**
     * Template para botão de idioma
     */
    langButton: (lang, isActive = false) => {
        const langMap = { pt: 'PT', en: 'EN', 'zh-CN': 'CN' };
        const activeClass = isActive ? 'active' : '';
        return `<button class="lang-btn ${activeClass}" data-action="change-language" data-lang="${lang}">${langMap[lang]}</button>`;
    },

    /**
     * Template para seletor de idiomas (container)
     */
    languageSelector: (currentLang = 'pt') => {
        const langs = ['pt', 'en', 'zh-CN'];
        const buttons = langs.map(lang => Templates.langButton(lang, lang === currentLang)).join('');
        return `<div class="lang-selector">${buttons}</div>`;
    },

    /**
     * Template para item de submenu
     */
    menuItem: (name, pageId, section) => {
        return `<div class="sub-item" data-action="load-page" data-page="${pageId}" data-section="${section}">${name}</div>`;
    },

    /**
     * Template para grupo de módulo (com header e submenu)
     */
    moduleGroup: (moduleId, icon, title, items) => {
        const isExpanded = QualidadeState.isModuleExpanded(moduleId);
        const itemsHtml = items.map(item => Templates.menuItem(item.name, item.pageId, item.section)).join('');
        const activeClass = isExpanded ? 'active' : '';
        
        return `
            <div class="module-group ${activeClass}" data-module-id="${moduleId}">
                <div class="module-header" data-action="toggle-module" data-module="${moduleId}">
                    <span><i class="fa-solid ${icon} main-icon"></i> ${title}</span>
                    <i class="fa-solid fa-chevron-down fa-xs"></i>
                </div>
                <div class="sub-menu" style="display: ${isExpanded ? 'block' : 'none'};">
                    ${itemsHtml}
                </div>
            </div>
        `;
    },

    /**
     * Template para card (conteúdo principal)
     */
    card: (title, description) => {
        return `
            <div class="card">
                <h2>${title}</h2>
                <p>${description}</p>
            </div>
        `;
    },

    /**
     * Template para página inicial (home/overview)
     */
    homePage: () => {
        return `
            ${Templates.card('Visão Geral de Fornecedores', 'Selecione um módulo no menu lateral para iniciar a estruturação lógica das análises e fluxos de aprovação.')}
            ${Templates.card('Status de Auditorias', 'Nenhuma auditoria pendente na rotina atual. Verifique o mapeamento de processos para novas requisições.')}
        `;
    }
};

// ============================================================================
// ESTRUTURA DE DADOS - Módulos e suas páginas
// ============================================================================

const ModulesData = {
    qualificacao: {
        id: 'mod-quali',
        icon: 'fa-check-circle',
        title: 'QUALIFICAÇÃO',
        items: [
            { name: 'Análise de Risco', pageId: 'analise-risco', section: 'QUALIFICACAO' },
            { name: 'Compliance e Integridade', pageId: 'compliance', section: 'QUALIFICACAO' },
            { name: 'Saúde Financeira', pageId: 'financeira', section: 'QUALIFICACAO' },
            { name: 'Mapeamento de Valor', pageId: 'mapeamento', section: 'QUALIFICACAO' },
            { name: 'Customer Value Maps (CVM)', pageId: 'cvm', section: 'QUALIFICACAO' }
        ]
    },
    contratos: {
        id: 'mod-contratos',
        icon: 'fa-file-contract',
        title: 'CONTRATOS',
        items: [
            { name: 'Ciclo de Vida (PMBOK)', pageId: 'ciclo-vida', section: 'CONTRATOS' },
            { name: 'Auditorias e Marcos', pageId: 'auditorias', section: 'CONTRATOS' }
        ]
    },
    templates: {
        id: 'mod-templates',
        icon: 'fa-file-lines',
        title: 'TEMPLATES',
        items: [
            { name: 'Eletra EA', pageId: 'eletra-ea', section: 'TEMPLATES' }
        ]
    }
};

// ============================================================================
// FUNÇÕES DE RENDERIZAÇÃO
// ============================================================================

/**
 * Renderiza o navegador lateral (menu)
 */
function renderSidebar() {
    const navContainer = document.getElementById('sidebar-nav');
    
    if (!navContainer) return;
    
    // Renderiza módulos
    const modulesHtml = Object.values(ModulesData)
        .map(module => Templates.moduleGroup(module.id, module.icon, module.title, module.items))
        .join('');
    
    navContainer.innerHTML = modulesHtml;
}

/**
 * Renderiza o seletor de idiomas da topbar
 */
function renderTopbarLanguage() {
    const langContainer = document.getElementById('topbar-lang');
    if (langContainer) {
        langContainer.innerHTML = Templates.languageSelector(QualidadeState.currentLanguage);
    }
}

/**
 * Renderiza conteúdo da workspace
 */
function renderWorkspace(content) {
    const workspace = document.getElementById('workspace');
    if (workspace) {
        workspace.innerHTML = content;
    }
}

/**
 * Atualiza exibição do usuário (após autenticação do app.js)
 */
function updateUserDisplay(userEmail) {
    const userDisplay = document.getElementById('user-display');
    if (userDisplay) {
        userDisplay.textContent = userEmail || 'Usuário';
    }
}

// ============================================================================
// HANDLER DE AÇÕES - Funções que respondem a eventos
// ============================================================================

const ActionHandlers = {
    /**
     * Alterna a expansão de um módulo
     */
    toggleModule: (moduleId) => {
        QualidadeState.toggleModule(moduleId);
        renderSidebar(); // Re-renderiza o sidebar
        attachSidebarEvents(); // Re-anexa listeners
    },

    /**
     * Carrega uma página específica
     */
    loadPage: (pageId, section) => {
        console.log(`Carregando página: ${pageId} da seção: ${section}`);
        
        // Tratamento especial para Eletra EA
        if (section === 'TEMPLATES' && pageId === 'eletra-ea') {
            if (typeof window.initEletraEA === 'function') {
                window.initEletraEA();
            }
            return;
        }
        
        // Tratamento padrão para outras páginas
        const title = pageId.replace('-', ' ').toUpperCase();
        const content = Templates.card(title, `Página de ${section} - ${pageId}`);
        renderWorkspace(content);
    },

    /**
     * Muda de idioma
     */
    changeLanguage: (lang) => {
        QualidadeState.currentLanguage = lang;
        
        // Atualiza seletor de idioma da topbar
        renderTopbarLanguage();
        
        // Re-anexa listeners
        attachLanguageEvents();
        
        // Integra com Google Translate
        const googleSelect = document.querySelector('.goog-te-combo');
        if (googleSelect) {
            googleSelect.value = lang;
            googleSelect.dispatchEvent(new Event('change'));
        }
    },

    /**
     * Faz logout
     */
    logout: () => {
        if (typeof window.doLogout === 'function') {
            window.doLogout();
        }
    },

    /**
     * Vai para home (recarrega página)
     */
    goHome: () => {
        window.location.reload();
    }
};

// ============================================================================
// EVENT DELEGATION - Anexa listeners centralizados
// ============================================================================

/**
 * Delegação de eventos no sidebar
 */
function attachSidebarEvents() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;

    sidebar.addEventListener('click', (event) => {
        const target = event.target.closest('[data-action]');
        if (!target) return;

        const action = target.dataset.action;
        
        switch (action) {
            case 'toggle-module':
                ActionHandlers.toggleModule(target.dataset.module);
                break;
            
            case 'load-page':
                ActionHandlers.loadPage(target.dataset.page, target.dataset.section);
                break;
            
            case 'logout':
                ActionHandlers.logout();
                break;
            
            case 'go-home':
                ActionHandlers.goHome();
                break;
        }
    });
}

/**
 * Delegação de eventos para seletores de idioma
 */
function attachLanguageEvents() {
    // Topbar language selector
    const topbarLang = document.getElementById('topbar-lang');
    if (topbarLang) {
        topbarLang.addEventListener('click', (event) => {
            if (event.target.dataset.action === 'change-language') {
                ActionHandlers.changeLanguage(event.target.dataset.lang);
            }
        });
    }
}

// ============================================================================
// INICIALIZAÇÃO
// ============================================================================

/**
 * Configura Google Translate
 */
function googleTranslateElementInit() {
    if (typeof google !== 'undefined' && google.translate) {
        new google.translate.TranslateElement({
            pageLanguage: 'pt',
            includedLanguages: 'en,zh-CN,pt',
            autoDisplay: false
        }, 'google_translate_element');
    }
}

/**
 * Inicializa o módulo quando o DOM está pronto
 */
document.addEventListener('DOMContentLoaded', () => {
    // Renderiza sidebar e topbar
    renderSidebar();
    renderTopbarLanguage();
    
    // Renderiza conteúdo inicial
    renderWorkspace(Templates.homePage());
    
    // Anexa event listeners
    attachSidebarEvents();
    attachLanguageEvents();
    
    // Inicializa Google Translate
    googleTranslateElementInit();
    
    // Atualiza display de usuário (se disponível do app.js)
    if (typeof window.currentUser !== 'undefined' && window.currentUser) {
        updateUserDisplay(window.currentUser.email);
    }
});

// Expõe função para que app.js possa atualizar usuário após autenticação
window.updateQualidadeUser = updateUserDisplay;
