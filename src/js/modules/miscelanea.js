export const name = 'MISCELÂNEA';

export function init() {
    console.log('Módulo MISCELÂNEA inicializado com Delegação de Eventos');
    window.renderTemplates = renderTemplates;
    window.renderLimpezaDados = renderLimpezaDados;
    window.limparColecaoFirebase = limparColecaoFirebase;
    
    // Delegação de Eventos (Ouvinte único para os botões de template e exportação)
    const workspace = document.getElementById('workspace');
    if (workspace && !workspace.dataset.miscEventAttached) {
        workspace.addEventListener('click', function(event) {
            const downloadBtn = event.target.closest('.btn-download-tpl');
            if (downloadBtn) {
                const tipo = downloadBtn.dataset.tipo;
                baixarTemplate(tipo);
                return;
            }

            const exportBtn = event.target.closest('.btn-export-col');
            if (exportBtn) {
                const colecao = exportBtn.dataset.col;
                // A função exportarColecaoParaCSV é global e está em relatorios.js
                if (typeof window.exportarColecaoParaCSV === 'function') {
                    window.exportarColecaoParaCSV(colecao);
                } else {
                    console.error('Função de exportação não encontrada.');
                    if(typeof notify === 'function') notify('Erro: Função de exportação indisponível.', 'error');
                }
                return;
            }
        });
        // Trava para garantir que o listener não seja adicionado duas vezes
        workspace.dataset.miscEventAttached = 'true';
    }
}

async function renderTemplates(container) {
    // 1. Busca o conteúdo original do template HTML.
    const templateOriginal = document.getElementById('tpl-miscelanea');
    if (!templateOriginal) {
        container.innerHTML = '<div class="card" style="color:#FF3131;">Erro Crítico: O template HTML "tpl-miscelanea" não foi encontrado.</div>';
        return;
    }
    // 2. Clona o conteúdo para um fragmento de DOM para manipulação em memória.
    const clone = templateOriginal.content.cloneNode(true);

    // 3. Encontra os pontos de injeção para as abas e o conteúdo principal.
    const tabsContainer = clone.querySelector('.props-tabs');
    const mainPropsContainer = clone.querySelector('.props-container');

    // 4. Valida se a estrutura do template original é a esperada.
    if (!tabsContainer || !mainPropsContainer) {
        container.innerHTML = '<div class="card" style="color:#FF3131;">Erro Crítico: A estrutura do template "tpl-miscelanea" é inválida. Faltam as classes .props-tabs ou .props-container.</div>';
        return;
    }

    // 5. Prepara o conteúdo da nova aba "EXPORTAÇÕES".
    const colecoes = [
        { id: 'agendamentos', nome: 'Agendamentos e Ocorrências' },
        { id: 'aditivos', nome: 'Aditivos e Custos Extras' },
        { id: 'benchmark_fretes', nome: 'Benchmark de Fretes' },
        { id: 'bid_lances', nome: 'Lances de BID' },
        { id: 'clientes', nome: 'Clientes (Matriz Operacional)' },
        { id: 'equipamentos', nome: 'Equipamentos (Frota)' },
        { id: 'fornecedores', nome: 'Fornecedores' },
        { id: 'itinerarios', nome: 'Itinerários Geográficos (Malha)' },
        { id: 'logs', nome: 'Logs do Sistema' },
        { id: 'manifestos', nome: 'Manifestos de Carga' },
        { id: 'motoristas', nome: 'Motoristas' },
        { id: 'notificacoes', nome: 'Notificações' },
        { id: 'ordens_embarque_inbound', nome: 'Ordens de Embarque Inbound' },
        { id: 'ordens_embarque_outbound', nome: 'Ordens de Embarque Outbound' },
        { id: 'pedidos_inbound', nome: 'Pedidos Inbound (Recebimento)' },
        { id: 'pedidos_outbound', nome: 'Pedidos Outbound (Expedição)' },
        { id: 'produtos', nome: 'Catálogo de Produtos' },
        { id: 'proprios', nome: 'Matriz de Usuários Próprios' },
        { id: 'tabelas_frete', nome: 'Tabelas de Frete' },
        { id: 'terceiros', nome: 'Matriz de Usuários Terceiros' },
        { id: 'transportadoras', nome: 'Transportadoras' },
        { id: 'usuarios', nome: 'Usuários (Credenciais)' },
        { id: 'viagens', nome: 'Viagens (Torre de Controle)' },
    ].sort((a, b) => a.nome.localeCompare(b.nome));

    let htmlRowsExport = colecoes.map(col => `
        <tr style="border-bottom:1px solid #333;" class="row-hover">
            <td style="padding:15px; color:white; font-weight:bold;">${col.nome}</td>
            <td style="color:#aaa; font-family:monospace;">${col.id}</td>
            <td style="text-align:right;">
                <button data-col="${col.id}" class="mark-btn btn-export-col" style="border-color:var(--eletra-orange); color:var(--eletra-orange);">
                    <i class="fa-solid fa-download"></i> EXPORTAR PARA CSV
                </button>
            </td>
        </tr>
    `).join('');
    
    const conteudoExportacaoHtml = `
        <div class="card" style="margin-top: 15px;">
            <h4 style="color: var(--eletra-orange);"><i class="fa-solid fa-database"></i> Extração de Dados do Firestore</h4>
            <p style="color:#aaa; font-size:0.85rem; margin-bottom:20px;">Selecione uma coleção para baixar todos os seus documentos em formato CSV. A extração pode levar alguns segundos para coleções grandes.</p>
            <div style="overflow-x:auto;">
                <table class="data-table" style="width:100%;">
                    <thead><tr><th>Nome da Coleção</th><th>ID (Banco de Dados)</th><th style="text-align:right;">Ação</th></tr></thead>
                    <tbody>${htmlRowsExport}</tbody>
                </table>
            </div>
        </div>`;

    // 6. Cria e anexa o botão da nova aba ao container de abas.
    const newTabButton = document.createElement('button');
    newTabButton.className = 'tab-btn';
    newTabButton.textContent = 'EXPORTAÇÕES DE COLEÇÕES E BASE DE DADOS';
    newTabButton.setAttribute('onclick', "switchTab('tab-exportacao')");
    tabsContainer.appendChild(newTabButton);

    // 7. Cria e anexa o painel de conteúdo da nova aba ao container principal.
    const newTabContent = document.createElement('div');
    newTabContent.id = 'tab-exportacao';
    newTabContent.className = 'tab-content';
    newTabContent.innerHTML = conteudoExportacaoHtml;
    mainPropsContainer.appendChild(newTabContent);

    // 8. Injeta o clone modificado no DOM de uma só vez, resolvendo o problema de aninhamento.
    container.innerHTML = '';
    container.appendChild(clone);
}

// Lógica isolada para gerar os arquivos diretamente no navegador do usuário
function baixarTemplate(tipo) {
    let cabecalho = "";
    let conteudo = "";
    let nomeArquivo = "";
    let mimeType = "text/csv;charset=utf-8;";

    if (tipo === 'clientes') {
        // Alinhado com handleImportClientes em cadastro.js
        cabecalho = "CNPJ/CPF;Codigo;Loja;Nome;Nome Fantasia;Endereco;Bairro;CEP;Estado;Municipio;DDD;Telefone 1;Telefone 2;Telefone 3;End.Entrega2;End.Entrega3;End.Entrega4;End.Entrega5\n";
        conteudo = "00000000000100;12345;01;CLIENTE EXEMPLO LTDA;FANTASIA;RUA TESTE 123;CENTRO;01001000;SP;SAO PAULO;11;999999999;;;;;;";
        nomeArquivo = "template_importacao_clientes.csv";
    } else if (tipo === 'produtos') {
        // Alinhado com handleImportProdutos em cadastro.js (Uso de _||_)
        const sep = "_||_";
        cabecalho = `CODIGO${sep}DESCRICAO${sep}GRUPO${sep}TIPO${sep}UNIDADE${sep}NCM\n`;
        conteudo = `PRD001${sep}PRODUTO DE TESTE${sep}01${sep}PA${sep}UN${sep}85044090`;
        nomeArquivo = "template_importacao_produtos.txt";
        mimeType = "text/plain;charset=utf-8;";
    } else if (tipo === 'fornecedores') {
        cabecalho = "CNPJ/CPF;Codigo;Loja;Razao Social;Nome Fantasia;Endereco;Bairro;Estado;email\n";
        conteudo = "00000000000100;123456;01;FORNECEDOR EXEMPLO LTDA;FANTASIA EXEMPLO;RUA DAS FLORES 123;DISTRITO INDUSTRIAL;SP;contato@exemplo.com";
        nomeArquivo = "template_importacao_fornecedores.csv";
    }

    // A flag \uFEFF força o BOM para que o Excel abra arquivos UTF-8 com acentuação correta
    const blob = new Blob(["\uFEFF" + cabecalho + conteudo], { type: mimeType }); 
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", nomeArquivo);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

/* ==========================================================================
   PAINEL DEV: DESTRUIÇÃO DE DADOS EM MASSA (EXCLUSIVO MASTER)
   ========================================================================== */
window.renderLimpezaDados = function(container) {
    // Proteção rigorosa: Somente nível 4 (MASTER) tem acesso
    if (ROLE_PERMISSIONS[CURRENT_USER.role].level < 4) {
        container.innerHTML = `<div class="card" style="border-color:#FF3131;"><h3 style="color:#FF3131"><i class="fa-solid fa-lock"></i> Acesso Restrito</h3><p>Apenas administradores de sistema (MASTER) podem acessar a central de limpeza de dados.</p></div>`;
        return;
    }

    const colecoes = [
        { id: 'agendamentos', nome: 'Agendamentos e Ocorrências' },
        { id: 'aditivos', nome: 'Aditivos e Custos Extras' },
        { id: 'benchmark_fretes', nome: 'Benchmark de Fretes' },
        { id: 'bid_lances', nome: 'Lances de BID' },
        { id: 'clientes', nome: 'Clientes (Matriz Operacional)' },
        { id: 'equipamentos', nome: 'Equipamentos (Frota)' },
        { id: 'fornecedores', nome: 'Fornecedores' },
        { id: 'itinerarios', nome: 'Itinerários Geográficos (Malha)' },
        { id: 'logs', nome: 'Logs do Sistema' },
        { id: 'manifestos', nome: 'Manifestos de Carga' },
        { id: 'motoristas', nome: 'Motoristas' },
        { id: 'notificacoes', nome: 'Notificações' },
        { id: 'ordens_embarque_inbound', nome: 'Ordens de Embarque Inbound' },
        { id: 'ordens_embarque_outbound', nome: 'Ordens de Embarque Outbound' },
        { id: 'pedidos_inbound', nome: 'Pedidos Inbound (Recebimento)' },
        { id: 'pedidos_outbound', nome: 'Pedidos Outbound (Expedição)' },
        { id: 'produtos', nome: 'Catálogo de Produtos' },
        { id: 'proprios', nome: 'Matriz de Usuários Próprios' },
        { id: 'tabelas_frete', nome: 'Tabelas de Frete' },
        { id: 'terceiros', nome: 'Matriz de Usuários Terceiros' },
        { id: 'transportadoras', nome: 'Transportadoras' },
        { id: 'usuarios', nome: 'Usuários (Credenciais)' },
        { id: 'viagens', nome: 'Viagens (Torre de Controle)' },
    ].sort((a, b) => a.nome.localeCompare(b.nome));

    let htmlRows = colecoes.map(col => `
        <tr style="border-bottom:1px solid #333;" class="row-hover">
            <td style="padding:15px; color:white; font-weight:bold;">${col.nome}</td>
            <td style="color:#aaa; font-family:monospace;">${col.id}</td>
            <td style="text-align:right;">
                <button id="btn-limpar-${col.id}" data-col="${col.id}" class="mark-btn btn-limpar-col" style="border-color:#FF3131; color:#FF3131; font-weight:bold;">
                    <i class="fa-solid fa-skull-crossbones"></i> EXCLUIR DADOS DA COLEÇÃO
                </button>
            </td>
        </tr>
    `).join('');

    const template = document.getElementById('tpl-limpeza-dados');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-limpeza-dados não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const tbody = clone.getElementById('tbody-limpeza');
    if (tbody) tbody.innerHTML = htmlRows;

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);

    wrapper.addEventListener('click', function(e) {
        const btnLimparCol = e.target.closest('.btn-limpar-col');
        if (btnLimparCol) {
            window.limparColecaoFirebase(btnLimparCol.getAttribute('data-col'));
            return;
        }
        
        const btnLimparCustom = e.target.closest('.btn-limpar-custom');
        if (btnLimparCustom) {
            const inp = document.getElementById('custom-col-name');
            if(inp && inp.value.trim()) {
                window.limparColecaoFirebase(inp.value.trim());
            } else {
                if(typeof notify === 'function') notify('Digite o nome da coleção para excluir.', 'error');
            }
            return;
        }
    });

    container.appendChild(wrapper);
}

window.limparColecaoFirebase = async function(colecao) {
    const confirmText = prompt(`ATENÇÃO: Você está prestes a EXCLUIR TODOS OS DOCUMENTOS da coleção '${colecao}'.\nEsta ação não tem volta.\n\nPara confirmar a exclusão, digite EXCLUIR no campo abaixo:`);
    
    if (confirmText !== 'EXCLUIR') {
        notify("Exclusão cancelada por segurança.", "info");
        return;
    }

    const btn = document.getElementById('btn-limpar-' + colecao);
    if(btn) { btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Apagando dados...'; btn.disabled = true; }

    try {
        const snapshot = await db.collection(colecao).get();
        if (snapshot.empty) {
            notify(`A coleção ${colecao} já está vazia.`, "info");
            if(btn) { btn.innerHTML = '<i class="fa-solid fa-check"></i> Coleção Vazia'; }
            return;
        }

        let batch = db.batch();
        let count = 0;
        let total = 0;

        // Apaga em lotes de 490 para não estourar o limite transacional do Firebase (500)
        for (const doc of snapshot.docs) {
            batch.delete(doc.ref);
            count++;
            total++;
            if (count === 490) {
                await batch.commit();
                batch = db.batch();
                count = 0;
            }
        }
        if (count > 0) { await batch.commit(); }

        notify(`Sucesso: ${total} registros apagados da coleção '${colecao}'.`, "success");
        
        // Grava no log que um Master invocou a destruição de dados
        await db.collection('logs').add({
            timestamp: new Date().toISOString(), user: CURRENT_USER.name,
            action: 'DELEÇÃO EM MASSA (DEV)', details: `Apagou a coleção inteira: ${colecao} (${total} docs).`
        });

        if(btn) { btn.innerHTML = '<i class="fa-solid fa-check"></i> Dados Apagados'; }
        if(document.getElementById('custom-col-name') && document.getElementById('custom-col-name').value.trim() === colecao) {
            document.getElementById('custom-col-name').value = '';
        }
    } catch(e) {
        console.error(e);
        notify(`Erro ao limpar a coleção ${colecao}.`, "error");
        if(btn) { btn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Falhou'; btn.disabled = false; }
    }
}