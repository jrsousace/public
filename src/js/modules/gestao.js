// src/js/modules/gestao.js

export const name = 'GESTAO';

export function init() {
    console.log('Módulo GESTAO (CT-e) inicializado.');
    window.renderImportacaoCTE = renderImportacaoCTE;
}

async function renderImportacaoCTE(container) {
    const template = document.getElementById('tpl-importacao-cte');
    if (!template) {
        container.innerHTML = '<p>Erro: Template de importação de CT-e não encontrado.</p>';
        return;
    }
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    container.appendChild(clone);

    // Initialize the CTE Manager logic now that the DOM is ready
    CteManager.init();
}

const CteManager = {
    parsedCteData: [],
    cteDashboardData: [],

    switchTab(event, tabName) {
        const container = document.getElementById('import-cte-container');
        container.querySelectorAll('.tab-content').forEach(tab => {
            tab.style.display = 'none';
            tab.classList.remove('active');
        });
        container.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.getElementById(tabName).style.display = 'block';
        event.currentTarget.classList.add('active');
    },

    async handleFileSelect(fileInput) {
        const file = fileInput.files[0];
        const previewArea = document.getElementById('cte-preview-area');
        if (!file) {
            previewArea.innerHTML = '<p style="color:#888; text-align:center; padding:20px;">Nenhum arquivo selecionado.</p>';
            return;
        }
        previewArea.innerHTML = '<p style="color:var(--eletra-aqua); text-align:center; padding:20px;"><i class="fa-solid fa-spinner fa-spin"></i> Lendo e processando o arquivo...</p>';
        try {
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data);
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const json = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
            if (json.length === 0) {
                previewArea.innerHTML = '<p style="color:#FF8200; text-align:center; padding:20px;">O arquivo parece estar vazio ou em um formato não suportado.</p>';
                return;
            }
            this.parsedCteData = json;
            this.renderPreviewTable(json, previewArea);
        } catch (error) {
            console.error("Erro ao processar o arquivo de CT-e:", error);
            previewArea.innerHTML = `<p style="color:#FF3131; text-align:center; padding:20px;">Erro ao ler o arquivo: ${error.message}</p>`;
            this.parsedCteData = [];
            document.getElementById('btn-processar-cte').disabled = true;
        }
    },

    renderPreviewTable(data, previewArea) {
        const headers = Object.keys(data[0]);
        const headHtml = `<thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>`;
        const bodyHtml = `<tbody>${data.slice(0, 50).map(row => `<tr>${headers.map(h => `<td>${row[h]}</td>`).join('')}</tr>`).join('')}</tbody>`;
        previewArea.innerHTML = `
            <p style="color:#aaa; font-size:0.8rem; margin-bottom:10px;">Exibindo as primeiras 50 linhas de ${data.length} totais.</p>
            <table class="data-table">${headHtml}${bodyHtml}</table>`;
        document.getElementById('btn-processar-cte').disabled = false;
    },

    async processAndSaveData() {
        if (this.parsedCteData.length === 0) {
            if (typeof notify === 'function') notify("Nenhum dado para importar. Por favor, selecione um arquivo válido.", "error");
            return;
        }
        const anoRef = document.getElementById('cte-ano-ref').value;
        const collectionName = `CTE${anoRef}`;
        if (!confirm(`Você está prestes a importar ${this.parsedCteData.length} registros para a coleção "${collectionName}". Deseja continuar?`)) {
            return;
        }
        const btn = document.getElementById('btn-processar-cte');
        const progressContainer = document.getElementById('import-progress-container');
        const progressBar = document.getElementById('progress-bar');
        const progressText = document.getElementById('progress-text');
        const progressPercent = document.getElementById('progress-percent');
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Importando...';
        progressContainer.style.display = 'block';
        progressText.innerText = 'Preparando lotes...';
        progressPercent.innerText = '0%';
        progressBar.style.width = '0%';
        try {
            // Estratégia Otimizada: Em vez de criar todos os lotes na memória primeiro,
            // criamos e enviamos dinamicamente. Isso reduz o consumo de memória e
            // pode ajudar a contornar limites de stream de escrita do SDK do Firebase.
            let currentBatch = db.batch();
            let writeCount = 0;
            let totalCount = 0;
            const BATCH_SIZE = 100; // Reduzido drasticamente para evitar o estouro da fila de escrita do navegador.
            const DELAY_MS = 750;   // Aumentado ligeiramente para dar mais tempo de "respiro" à conexão.

            for (let i = 0; i < this.parsedCteData.length; i++) {
                const row = this.parsedCteData[i];
                const chaveCteKey = Object.keys(row).find(k => k.toLowerCase().includes('chave ct-e') || k.toLowerCase().includes('chave cte'));
                const docId = chaveCteKey && row[chaveCteKey] ? String(row[chaveCteKey]).replace(/[^0-9]/g, '') : db.collection(collectionName).doc().id;
                
                if (docId) {
                    const dataToSave = { ...row, _importTimestamp: new Date() };
                    const docRef = db.collection(collectionName).doc(docId);
                    currentBatch.set(docRef, dataToSave, { merge: true });
                    writeCount++;
                }

                // Se o lote atingir o tamanho máximo OU for o último item da lista, envia.
                if (writeCount === BATCH_SIZE || i === this.parsedCteData.length - 1) {
                    totalCount += writeCount;
                    progressText.innerText = `Enviando registros ${totalCount - writeCount + 1} a ${totalCount}...`;
                    
                    await currentBatch.commit();

                    const percent = Math.round((totalCount / this.parsedCteData.length) * 100);
                    progressPercent.innerText = `${percent}%`;
                    progressBar.style.width = `${percent}%`;

                    // Reseta o lote para o próximo ciclo.
                    currentBatch = db.batch();
                    writeCount = 0;

                    // Pausa curta para não sobrecarregar o stream de escrita do SDK.
                    await new Promise(resolve => setTimeout(resolve, DELAY_MS));
                }
            }
            if (typeof notify === 'function') notify(`${totalCount} registros de CT-e foram importados com sucesso para ${collectionName}!`, "success");
            this.parsedCteData = [];
            document.getElementById('file-import-cte').value = '';
            document.getElementById('cte-preview-area').innerHTML = '<p style="color:#888; text-align:center; padding:20px;">Importação concluída. Selecione um novo arquivo para começar.</p>';
        } catch (error) {
            console.error("Erro ao salvar dados no Firestore:", error);
            if (typeof notify === 'function') notify(`Erro na importação: ${error.message}`, "error");
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-cogs"></i> PROCESSAR ARQUIVO E IMPORTAR DADOS';
            progressContainer.style.display = 'none';
        }
    },

    async renderDashboard() {
        const anoRef = document.getElementById('dashboard-ano-ref').value;
        const collectionName = `CTE${anoRef}`;
        const kpiArea = document.getElementById('dashboard-kpi-area');
        const tableArea = document.getElementById('cte-data-table-area');

        // Limpa o botão "Carregar Mais" se ele existir de uma renderização anterior
        const existingBtn = document.getElementById('btn-load-all-cte');
        if (existingBtn) existingBtn.parentElement.remove();

        kpiArea.innerHTML = '<p style="color:var(--eletra-orange); text-align:center; grid-column: 1 / -1;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando KPIs...</p>';
        tableArea.innerHTML = '<p style="color:var(--eletra-orange); text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando dados...</p>';
        try {
            // Otimização: Carrega apenas os 50 registros mais recentes para a visualização inicial.
            const snapshot = await db.collection(collectionName).orderBy('_importTimestamp', 'desc').limit(50).get();
            if (snapshot.empty) {
                kpiArea.innerHTML = `
                    <div class="kpi-card"><h3>0</h3><p>CT-es Importados</p></div>
                    <div class="kpi-card"><h3>R$ 0,00</h3><p>Valor Total em Frete</p></div>`;
                tableArea.innerHTML = `<p style="color:#888; text-align:center; padding:20px;">Nenhum dado encontrado para o ano de ${anoRef}.</p>`;
                this.cteDashboardData = [];
                return;
            }
            this.cteDashboardData = snapshot.docs.map(doc => doc.data());
            const kpis = this.calculateKpis(this.cteDashboardData);
            kpiArea.innerHTML = `
                <div class="kpi-card"><h3>${kpis.totalCtes.toLocaleString('pt-BR')}</h3><p>CT-es Importados</p></div>
                <div class="kpi-card"><h3>R$ ${kpis.valorTotalFrete.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</h3><p>Valor Total em Frete</p></div>
                <div class="kpi-card"><h3>${kpis.transportadoras.size}</h3><p>Transportadoras</p></div>`;
            this.renderCteTable(this.cteDashboardData);

            // Se a consulta retornou o limite máximo, é provável que existam mais dados. Oferece um botão para carregar tudo.
            if (snapshot.docs.length === 50) {
                const loadAllButtonHTML = `<div style="text-align:center; margin-top:15px;"><button id="btn-load-all-cte" class="mark-btn action">Carregar todos os dados para filtrar</button></div>`;
                tableArea.insertAdjacentHTML('afterend', loadAllButtonHTML);
                document.getElementById('btn-load-all-cte').addEventListener('click', () => this.loadAllCteData());
            }

        } catch (error) {
            console.error("Erro ao carregar dashboard:", error);
            kpiArea.innerHTML = '';
            tableArea.innerHTML = `<p style="color:#FF3131; text-align:center; padding:20px;">Erro ao carregar dados: ${error.message}</p>`;
        }
    },

    async loadAllCteData() {
        const btn = document.getElementById('btn-load-all-cte');
        if (btn) {
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Carregando todos os dados...';
            btn.disabled = true;
        }

        const anoRef = document.getElementById('dashboard-ano-ref').value;
        const collectionName = `CTE${anoRef}`;
        try {
            const snapshot = await db.collection(collectionName).get();
            this.cteDashboardData = snapshot.docs.map(doc => doc.data());
            
            // Recalcula os KPIs com todos os dados
            const kpis = this.calculateKpis(this.cteDashboardData);
            const kpiArea = document.getElementById('dashboard-kpi-area');
            kpiArea.innerHTML = `
                <div class="kpi-card"><h3>${kpis.totalCtes.toLocaleString('pt-BR')}</h3><p>CT-es Importados</p></div>
                <div class="kpi-card"><h3>R$ ${kpis.valorTotalFrete.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</h3><p>Valor Total em Frete</p></div>
                <div class="kpi-card"><h3>${kpis.transportadoras.size}</h3><p>Transportadoras</p></div>`;
            
            this.renderCteTable(this.cteDashboardData);
            if (typeof notify === 'function') notify("Todos os dados foram carregados. A pesquisa agora abrangerá todo o ano.", "success");
            if (btn) btn.parentElement.remove(); // Remove o container do botão após o carregamento
        } catch (error) {
            console.error("Erro ao carregar todos os dados:", error);
            if (typeof notify === 'function') notify("Falha ao carregar todos os dados.", "error");
            if (btn) { btn.innerHTML = 'Carregar todos os dados para filtrar'; btn.disabled = false; }
        }
    },

    calculateKpis(data) {
        if (!data || data.length === 0) {
            return { totalCtes: 0, valorTotalFrete: 0, transportadoras: new Set() };
        }
        let valorTotalFrete = 0;
        const transportadoras = new Set();
        const valorKey = Object.keys(data[0]).find(k => k.toLowerCase().includes('valor')) || 'Valor Total do Frete';
        const transpKey = Object.keys(data[0]).find(k => k.toLowerCase().includes('transportadora')) || 'Transportadora';
        data.forEach(row => {
            let valor = row[valorKey] || 0;
            if (typeof valor === 'string') {
                valor = parseFloat(valor.replace('R$', '').replace(/\./g, '').replace(',', '.')) || 0;
            }
            valorTotalFrete += valor;
            if (row[transpKey]) transportadoras.add(row[transpKey]);
        });
        return { totalCtes: data.length, valorTotalFrete, transportadoras };
    },

    renderCteTable(data) {
        const tableArea = document.getElementById('cte-data-table-area');
        if (!data || data.length === 0) {
            tableArea.innerHTML = '<p style="color:#888; text-align:center; padding:20px;">Nenhum registro corresponde à sua busca.</p>';
            return;
        }
        const headers = Object.keys(data[0]);
        const importantHeaders = ['Chave CT-e', 'TRANSPORTADORA', 'VALOR TOTAL DO FRETE', 'REMETENTE', 'DESTINATARIO', 'DATA EMISSAO'];
        const sortedHeaders = [...new Set([...importantHeaders.filter(h => headers.find(header => header.toLowerCase() === h.toLowerCase())), ...headers])];
        const headHtml = `<thead><tr>${sortedHeaders.map(h => `<th>${h}</th>`).join('')}</tr></thead>`;
        const bodyHtml = `<tbody>${data.map(row => `<tr>${sortedHeaders.map(h => {
            const key = Object.keys(row).find(k => k.toLowerCase() === h.toLowerCase()) || h;
            return `<td>${row[key] || ''}</td>`;
        }).join('')}</tr>`).join('')}</tbody>`;
        tableArea.innerHTML = `<table class="data-table">${headHtml}${bodyHtml}</table>`;
    },

    filterCteTable() {
        const searchTerm = document.getElementById('cte-search-input').value.toLowerCase();
        if (!searchTerm) {
            this.renderCteTable(this.cteDashboardData);
            return;
        }
        const filteredData = this.cteDashboardData.filter(row => {
            return Object.values(row).some(value => String(value).toLowerCase().includes(searchTerm));
        });
        this.renderCteTable(filteredData);
    },

    async exportAllCteToCsv() {
        if (!confirm("Isso exportará TODOS os dados de CT-e de TODOS os anos disponíveis no seletor. A operação pode ser lenta. Deseja continuar?")) {
            return;
        }

        const btn = document.getElementById('btn-export-cte-csv');
        if (btn) {
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Exportando...';
            btn.disabled = true;
        }

        try {
            const anoOptions = document.querySelectorAll('#dashboard-ano-ref option');
            const anos = Array.from(anoOptions).map(opt => opt.value);
            let allData = [];

            if (typeof notify === 'function') notify(`Iniciando exportação para ${anos.length} ano(s)...`, "info");

            for (const ano of anos) {
                const collectionName = `CTE${ano}`;
                const snapshot = await db.collection(collectionName).get();
                if (!snapshot.empty) {
                    snapshot.forEach(doc => {
                        allData.push(doc.data());
                    });
                }
            }

            if (allData.length === 0) {
                if (typeof notify === 'function') notify("Nenhum dado de CT-e encontrado para exportar.", "warning");
                return;
            }

            const worksheet = XLSX.utils.json_to_sheet(allData);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "CT-es");
            XLSX.writeFile(workbook, "Exportacao_Completa_CTE.csv", { bookType: "csv" });

            if (typeof notify === 'function') notify(`Exportação de ${allData.length} registros concluída!`, "success");

        } catch (error) {
            console.error("Erro ao exportar dados de CT-e:", error);
            if (typeof notify === 'function') notify(`Erro na exportação: ${error.message}`, "error");
        } finally {
            if (btn) {
                btn.innerHTML = '<i class="fa-solid fa-file-csv"></i> EXPORTAR TUDO (CSV)';
                btn.disabled = false;
            }
        }
    },

    init() {
        document.getElementById('file-import-cte')?.addEventListener('change', (e) => this.handleFileSelect(e.target));
        document.getElementById('btn-processar-cte')?.addEventListener('click', () => this.processAndSaveData());
        document.getElementById('btn-refresh-dashboard')?.addEventListener('click', () => this.renderDashboard());
        document.getElementById('cte-search-input')?.addEventListener('keyup', () => this.filterCteTable());
        document.getElementById('btn-export-cte-csv')?.addEventListener('click', () => this.exportAllCteToCsv());
        document.querySelectorAll('#import-cte-container .tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.switchTab(e, e.currentTarget.getAttribute('data-target')));
        });
        const currentYear = new Date().getFullYear();
        [document.getElementById('cte-ano-ref'), document.getElementById('dashboard-ano-ref')].forEach(select => {
            if (select) {
                let hasCurrentYear = Array.from(select.options).some(opt => opt.value == currentYear);
                if (!hasCurrentYear) {
                    const newOption = new Option(currentYear, currentYear);
                    select.add(newOption, 0);
                }
                select.value = currentYear;
            }
        });
        this.renderDashboard();
    }
};

// Auto-inicializa o módulo para garantir que as funções fiquem disponíveis globalmente
init();
