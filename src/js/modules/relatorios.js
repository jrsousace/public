export const name = 'RELATÓRIOS';

export function init() {
    console.log('Módulo RELATÓRIOS inicializado.');
    window.currentSortConfig = { coluna: 'qtd', direcao: 'desc' };
}

window.loadChartJS = async function() {
    if (window.Chart) return true;
    return new Promise((resolve) => {
        let s = document.createElement('script');
        s.src = "https://cdn.jsdelivr.net/npm/chart.js";
        s.onload = resolve;
        document.head.appendChild(s);
    });
}

window.getRelatorioFiltroValor = function(container, selector, defaultValue) {
    const el = container?.querySelector(selector);
    return el ? el.value : defaultValue;
}

// ============================================================================
// MOTOR EXTRATOR DE DADOS (Unifica Agendamentos e Viagens)
// ============================================================================
window.getUnifiedDataBI = async function(filtroFrete = 'TODOS') {
    try {
        const inboundRaw = await StorageManager.getAppointments();
        const outboundRaw = await StorageManager.getViagens();
        
        // Mapeamento e Normalização Robusta
        // CORREÇÃO: Agrupa os slots de inbound por agendamento (timestamp)
        const groupedInbound = {};
        (inboundRaw || []).forEach(a => {
            if (a.tipoFluxo === 'OUTBOUND') return; // Ignora agendamentos de outbound aqui

            const key = a.timestamp; // Chave de agrupamento correta
            if (!key) return;

            if (!groupedInbound[key]) {
                let rawDate = a.date || a.timestamp || a.dataAgendamento || '';
                let dateStr = rawDate.toString().split('T')[0];
                groupedInbound[key] = {
                    ...a,
                    fluxo: 'INBOUND',
                    date: dateStr,
                    timeStart: a.time,
                    timeEnd: a.time,
                    slots: 1
                };
            } else {
                if (a.time > groupedInbound[key].timeEnd) groupedInbound[key].timeEnd = a.time;
                if (a.time < groupedInbound[key].timeStart) groupedInbound[key].timeStart = a.time;
                groupedInbound[key].slots++;
            }
        });

        // Mapeamento de Outbound
        let outbounds = (outboundRaw || []).map(v => {
            let rawDate = v.dataUltimoStatus || v.dataCriacao || v.timestamp || '';
            let dateStr = rawDate.toString().split('T')[0];
            return {
                ...v,
                fluxo: 'OUTBOUND',
                date: dateStr // Normalizado para YYYY-MM-DD
            };
        });

        // Filtro de Modalidade (Mantendo sua lógica de CIF/FOB)
        let inbounds = Object.values(groupedInbound);
        if (filtroFrete !== 'TODOS') {
            inbounds = inbounds.filter(v => {
                let poFrete = String(v.details?.poFrete || '').trim();
                let poMat = String(v.details?.poMat || '').trim();
                let isFOB = /^\d+$/.test(poFrete) && poFrete !== poMat;
                return (isFOB ? 'FOB' : 'CIF') === filtroFrete;
            });
        }

        return { inbound: inbounds, outbound: outbounds };
    } catch (e) {
        console.error("Erro crítico na extração de dados:", e);
        return { inbound: [], outbound: [] };
    }
}

// ============================================================================
// 1. RELATÓRIO: OTD (ON-TIME DELIVERY HÍBRIDO)
// ============================================================================
window.renderRelatorioOTD = async function(container) {
    await loadChartJS();
    let mesFiltro = window.getRelatorioFiltroValor(container, '#sel-mes', String(new Date().getMonth() + 1).padStart(2, '0'));
    let anoFiltro = window.getRelatorioFiltroValor(container, '#sel-ano', String(new Date().getFullYear()));
    let freteFiltro = window.getRelatorioFiltroValor(container, '#sel-frete', 'TODOS');
    let fluxoFiltro = window.getRelatorioFiltroValor(container, '#sel-fluxo', 'AMBOS');
    let prefixo = `${anoFiltro}-${mesFiltro}`;
    container.innerHTML = '<div style="color:white; text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Processando OTD Híbrido...</div>';

    const dataBI = await window.getUnifiedDataBI(freteFiltro);
    let listaFiltrada = [];

    if (fluxoFiltro === 'INBOUND' || fluxoFiltro === 'AMBOS') {
        listaFiltrada = listaFiltrada.concat(dataBI.inbound.filter(v => v.date && v.date.startsWith(prefixo) && v.status === 'FINALIZADO'));
    }
    if (fluxoFiltro === 'OUTBOUND' || fluxoFiltro === 'AMBOS') {
        listaFiltrada = listaFiltrada.concat(dataBI.outbound.filter(v => v.date && v.date.startsWith(prefixo) && ['FINALIZADO', 'POD APROVADO', 'LIBERADO PARA FATURAMENTO'].includes(v.statusTracking)));
    }

    let noPrazo = 0, atrasados = 0, diasMap = {}, ofensoresMap = {}, fornecedorMap = {}, compradorMap = {}, solicitanteMap = {}, agendamentosUrgentes = [];

    listaFiltrada.forEach(v => {
        let dia = v.date.split('-')[2];
        if (!diasMap[dia]) diasMap[dia] = { ok: 0, erro: 0 };

        let isAtraso = false;
        if (v.fluxo === 'INBOUND') {
            if (v.horaChegada && v.horaChegada.split('T')[0] > v.date) isAtraso = true;
        } else {
            if (v.deadlineComparecimento && v.dataUltimoStatus && v.dataUltimoStatus > v.deadlineComparecimento) isAtraso = true;
        }

        // LÓGICA PARA A NOVA ABA: Agendamentos < 12h
        if (v.fluxo === 'INBOUND' && v.timestamp && v.date && v.timeStart) {
            const dataCriacao = new Date(v.timestamp);
            const dataAgendada = new Date(`${v.date}T${v.timeStart}:00`);
            const diffHoras = (dataAgendada - dataCriacao) / (1000 * 60 * 60);

            if (diffHoras >= 0 && diffHoras < 12) {
                agendamentosUrgentes.push({
                    fornecedor: v.details?.fornecedor || 'N/A',
                    comprador: v.details?.comprador || 'N/A',
                    solicitante: v.details?.solicitante || 'N/A',
                    dataCriacao: dataCriacao.toLocaleString('pt-BR'),
                    dataAgendada: dataAgendada.toLocaleString('pt-BR'),
                    intervalo: `${Math.floor(diffHoras)}h ${Math.round((diffHoras % 1) * 60)}m`
                });
            }
        }
        // Para Outbound, a lógica seria diferente e precisaria dos campos corretos.
        // Por enquanto, a aba focará no Inbound, que possui os dados solicitados.
        if (agendamentosUrgentes.length > 0) {
            agendamentosUrgentes.sort((a,b) => new Date(a.dataCriacao) - new Date(b.dataCriacao));
        }

        let ent = v.fluxo === 'INBOUND' ? (v.fornecedor || v.details?.fornecedor) : (v.transportadora || 'N/A');
        ent = ent || 'Não Identificado';

        if (isAtraso) {
            atrasados++; diasMap[dia].erro++;
            ofensoresMap[ent] = (ofensoresMap[ent] || 0) + 1;
            if (v.fluxo === 'INBOUND' && v.details) {
                if (v.details.fornecedor) fornecedorMap[v.details.fornecedor] = (fornecedorMap[v.details.fornecedor] || 0) + 1;
                if (v.details.comprador) compradorMap[v.details.comprador] = (compradorMap[v.details.comprador] || 0) + 1;
                if (v.details.solicitante) solicitanteMap[v.details.solicitante] = (solicitanteMap[v.details.solicitante] || 0) + 1;
            }
        } else {
            noPrazo++; diasMap[dia].ok++;
            if (!ofensoresMap[ent]) ofensoresMap[ent] = 0;
            if (v.fluxo === 'INBOUND' && v.details) {
                if (v.details.fornecedor && !fornecedorMap[v.details.fornecedor]) fornecedorMap[v.details.fornecedor] = 0;
                if (v.details.comprador && !compradorMap[v.details.comprador]) compradorMap[v.details.comprador] = 0;
                if (v.details.solicitante && !solicitanteMap[v.details.solicitante]) solicitanteMap[v.details.solicitante] = 0;
            }
        }
    });

    let total = noPrazo + atrasados;
    let pctGlobal = total > 0 ? ((noPrazo / total) * 100).toFixed(1) : '0.0';

    window.cacheOfensoresFornecedorOTD = Object.keys(fornecedorMap).map(k => ({ nome: k, qtd: fornecedorMap[k] }));
    window.cacheOfensoresCompradorOTD = Object.keys(compradorMap).map(k => ({ nome: k, qtd: compradorMap[k] }));
    window.cacheOfensoresSolicitanteOTD = Object.keys(solicitanteMap).map(k => ({ nome: k, qtd: solicitanteMap[k] }));
    window.cacheAgendamentosUrgentesOTD = agendamentosUrgentes;
    window.dadosAtuaisMesDash = listaFiltrada; // Exposto para o pop-up
    window.contextoAtualDash = 'OTD';

    const template = document.getElementById('tpl-rel-otd');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-rel-otd não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const selMes = clone.querySelector('#sel-mes'); if (selMes) selMes.value = mesFiltro;
    const selAno = clone.querySelector('#sel-ano'); if (selAno) selAno.value = anoFiltro;
    const selFluxo = clone.querySelector('#sel-fluxo'); if (selFluxo) selFluxo.value = fluxoFiltro;
    const selFrete = clone.querySelector('#sel-frete'); if (selFrete) selFrete.value = freteFiltro;

    const kpiTotal = clone.querySelector('.kpi-total'); if (kpiTotal) kpiTotal.textContent = total;
    const kpiNoPrazo = clone.querySelector('.kpi-noprazo'); if (kpiNoPrazo) kpiNoPrazo.textContent = noPrazo;
    const kpiAtrasados = clone.querySelector('.kpi-atrasados'); if (kpiAtrasados) kpiAtrasados.textContent = atrasados;
    const kpiPct = clone.querySelector('.kpi-pct'); if (kpiPct) kpiPct.textContent = pctGlobal + '%';

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);
    
    wrapper.addEventListener('change', function(e) {
        if (e.target.classList.contains('select-filtro-rel')) window.renderRelatorioOTD(document.getElementById('workspace'));
    });
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('.btn-filtrar-rel')) window.renderRelatorioOTD(document.getElementById('workspace'));
        const thSort = e.target.closest('.th-sort-rel');
        if (thSort) window.toggleBIOrder(thSort.getAttribute('data-sort'), thSort.getAttribute('data-context'));
    });

    // Injeta o botão "EXTRAIR" dinamicamente ao lado do botão de filtro
    const filterButtonContainer = container.querySelector('.btn-filtrar-rel')?.parentElement;
    if (filterButtonContainer) {
        const extractButtonHTML = `<button class="mark-btn action btn-extrair-rel" style="border-color:var(--eletra-orange); color:var(--eletra-orange);"><i class="fa-solid fa-download"></i> EXTRAIR DADOS</button>`;
        filterButtonContainer.insertAdjacentHTML('beforeend', extractButtonHTML);
    }

    // --- NOVO PAINEL DE ABAS DE CONSOLIDAÇÃO ---
    const abasContainerHtml = `
        <div id="abas-container-otd">
            <div class="props-tabs" style="margin-bottom:10px;">
                <button class="tab-btn active" onclick="window.renderTabelaSegmentadaOTD('Fornecedor')">Por Fornecedor</button>
                <button class="tab-btn" onclick="window.renderTabelaSegmentadaOTD('Comprador')">Por Comprador</button>
                <button class="tab-btn" onclick="window.renderTabelaSegmentadaOTD('Solicitante')">Por Solicitante</button>
                <button class="tab-btn" onclick="window.renderTabelaSegmentadaOTD('Agendamentos < 12h')">Agendamentos &lt; 12h</button>
            </div>
            <div id="container-tabela-segmentada-otd"></div>
        </div>
    `;
    const tblContainer = wrapper.querySelector('#tbl-otd-container');
    if (tblContainer) tblContainer.innerHTML = abasContainerHtml;

    window.renderTabelaSegmentadaOTD = function(segmento) {
        // CORREÇÃO: Busca a referência do container no momento da execução, garantindo que ele exista.
        const abasContainer = document.getElementById('abas-container-otd');
        if (!abasContainer) return;

        // Troca a aba ativa
        abasContainer.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.innerText.includes(segmento));
        });

        const tabelaContainer = document.getElementById('container-tabela-segmentada-otd');
        if (!tabelaContainer) return;

        // --- LÓGICA UNIFICADA PARA RENDERIZAR TABELAS ---
        if (segmento === 'Agendamentos < 12h') {
            const dadosUrgentes = window.cacheAgendamentosUrgentesOTD || [];
            tabelaContainer.innerHTML = `
                <table class="data-table" style="width:100%; text-align:left; font-size:0.8rem;">
                    <thead>
                        <tr style="color:var(--eletra-orange);">
                            <th>Fornecedor</th><th>Comprador</th><th>Solicitante</th>
                            <th>Data Criação</th><th>Data Agendada</th><th style="text-align:center;">Intervalo</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${dadosUrgentes.map(item => `
                            <tr style="border-bottom:1px solid #222;">
                                <td style="padding:8px;">${item.fornecedor}</td><td>${item.comprador}</td><td>${item.solicitante}</td>
                                <td>${item.dataCriacao}</td><td>${item.dataAgendada}</td>
                                <td style="text-align:center; font-weight:bold; color:#FF8200;">${item.intervalo}</td>
                            </tr>`).join('') || '<tr><td colspan="6" style="text-align:center; padding:20px; color:#888;">Nenhum agendamento urgente neste período.</td></tr>'}
                    </tbody>
                </table>`;
            return;
        }

        let dados;
        switch (segmento) {
            case 'Fornecedor':
                dados = [...window.cacheOfensoresFornecedorOTD];
                break;
            case 'Comprador':
                dados = [...window.cacheOfensoresCompradorOTD];
                break;
            case 'Solicitante':
                dados = [...window.cacheOfensoresSolicitanteOTD];
                break;
            default: dados = [];
        }

        let col = window.currentSortConfig.coluna;
        let dir = window.currentSortConfig.direcao;

        dados.sort((a, b) => {
            let valA = col === 'qtd' ? a.qtd : a.nome.toLowerCase();
            let valB = col === 'qtd' ? b.qtd : b.nome.toLowerCase();
            return dir === 'desc' ? (valB > valA ? 1 : -1) : (valA > valB ? 1 : -1);
        });

        tabelaContainer.innerHTML = `
            <table class="data-table" style="width:100%; text-align:left;">
                <thead>
                    <tr style="cursor:pointer; color:var(--eletra-aqua);">
                        <th class="th-sort-rel" data-sort="nome" data-context="OTD">Nome do ${segmento}${col==='nome'?(dir==='desc'?' ▼':' ▲'):''}</th>
                        <th class="th-sort-rel" data-sort="qtd" data-context="OTD" style="width:180px; text-align:center;">Atrasos${col==='qtd'?(dir==='desc'?' ▼':' ▲'):''}</th>
                    </tr>
                </thead>
                <tbody>
                    ${dados.map(item => `
                        <tr style="border-bottom:1px solid #222;">
                            <td style="color:white; padding:8px;">${item.nome}</td>
                            <td style="text-align:center; font-weight:bold; color:${item.qtd > 0 ? '#FF3131' : '#39FF14'};">${item.qtd}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`;
    };

    let labels = Object.keys(diasMap).sort();
    let sD = labels.map(l => diasMap[l].ok);
    let dD = labels.map(l => diasMap[l].erro);
    let pD = labels.map((l, i) => {
        let subT = labels.slice(0, i + 1);
        let sOk = subT.reduce((acc, cur) => acc + diasMap[cur].ok, 0);
        let sErr = subT.reduce((acc, cur) => acc + diasMap[cur].erro, 0);
        return sOk + sErr > 0 ? ((sOk / (sOk + sErr)) * 100).toFixed(1) : 0;
    });

    container.appendChild(wrapper);
    // CORREÇÃO: Renderiza a tabela e o gráfico apenas DEPOIS que o HTML foi injetado na página.
    window.renderTabelaSegmentadaOTD('Fornecedor');
    window.renderGraficoMisto('canvas-otd', labels, sD, dD, pD, 'Pontual', 'Atrasado', 'OTD Acumulado (%)'); // CORREÇÃO: Chamada movida para após a inserção do wrapper no DOM.
}

// ============================================================================
// 2. RELATÓRIO: EFETIVIDADE
// ============================================================================
window.renderRelatorioEfetividade = async function(container) {
    await loadChartJS();
    let mesFiltro = window.getRelatorioFiltroValor(container, '#sel-mes', String(new Date().getMonth() + 1).padStart(2, '0'));
    let anoFiltro = window.getRelatorioFiltroValor(container, '#sel-ano', String(new Date().getFullYear()));
    let freteFiltro = window.getRelatorioFiltroValor(container, '#sel-frete', 'TODOS');
    let fluxoFiltro = window.getRelatorioFiltroValor(container, '#sel-fluxo', 'AMBOS');
    let prefixo = `${anoFiltro}-${mesFiltro}`;
    container.innerHTML = '<div style="color:white; text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Processando Efetividade...</div>';

    const dataBI = await window.getUnifiedDataBI(freteFiltro);
    let listaFiltrada = [];

    if (fluxoFiltro === 'INBOUND' || fluxoFiltro === 'AMBOS') listaFiltrada = listaFiltrada.concat(dataBI.inbound.filter(v => v.date && v.date.startsWith(prefixo) && (v.status === 'FINALIZADO' || v.anomaliaTratada || v.status === 'CANCELADO')));
    if (fluxoFiltro === 'OUTBOUND' || fluxoFiltro === 'AMBOS') listaFiltrada = listaFiltrada.concat(dataBI.outbound.filter(v => v.date && v.date.startsWith(prefixo)));

    let sucessos = 0, falhas = 0, cancelamentos = 0, diasMap = {}, ofensoresMap = {}, motivosMap = {}, fornecedorMapEft = {}, compradorMapEft = {}, solicitanteMapEft = {};

    listaFiltrada.forEach(v => {
        let dia = v.date.split('-')[2];
        if (!diasMap[dia]) diasMap[dia] = { ok: 0, erro: 0 };

        let isFalha = false;
        let isCancelamento = false;
        let motivo = 'Sem Motivo';

        if (v.fluxo === 'INBOUND') {
            if (v.status === 'CANCELADO') {
                isCancelamento = true;
                motivo = 'Cancelado';
            } else if (v.status === 'ANOMALIA' || v.anomaliaTratada) {
                isFalha = true;
                motivo = v.motivoOcorrencia || 'Anomalia sem motivo';
            }
        } else {
            if (v.statusTracking === 'CANCELADA') {
                isCancelamento = true;
                motivo = 'Cancelado';
            } else if (v.paradas && v.paradas.some(p => p.status === 'ANOMALIA' || p.status === 'CANHOTO REJEITADO')) {
                isFalha = true;
                let parada = v.paradas.find(p => p.status === 'ANOMALIA' || p.status === 'CANHOTO REJEITADO');
                motivo = parada?.motivoAnomalia || parada?.motivoRejeicaoPod || 'Anomalia sem motivo';
            }
        }

        let ent = v.fluxo === 'INBOUND' ? (v.fornecedor || v.details?.fornecedor) : (v.transportadora || 'N/A');
        ent = ent || 'Não Identificado';

        if (isCancelamento) {
            cancelamentos++;
            motivosMap[motivo] = (motivosMap[motivo] || 0) + 1;
            if (!ofensoresMap[ent]) ofensoresMap[ent] = 0;
        } else if (isFalha) {
            falhas++; diasMap[dia].erro++;
            ofensoresMap[ent] = (ofensoresMap[ent] || 0) + 1;
            motivosMap[motivo] = (motivosMap[motivo] || 0) + 1;
            if (v.fluxo === 'INBOUND' && v.details) {
                if (v.details.fornecedor) fornecedorMapEft[v.details.fornecedor] = (fornecedorMapEft[v.details.fornecedor] || 0) + 1;
                if (v.details.comprador) compradorMapEft[v.details.comprador] = (compradorMapEft[v.details.comprador] || 0) + 1;
                if (v.details.solicitante) solicitanteMapEft[v.details.solicitante] = (solicitanteMapEft[v.details.solicitante] || 0) + 1;
            }
        } else {
            sucessos++; diasMap[dia].ok++;
            if (!ofensoresMap[ent]) ofensoresMap[ent] = 0;
            if (v.fluxo === 'INBOUND' && v.details) {
                if (v.details.fornecedor && !fornecedorMapEft[v.details.fornecedor]) fornecedorMapEft[v.details.fornecedor] = 0;
                if (v.details.comprador && !compradorMapEft[v.details.comprador]) compradorMapEft[v.details.comprador] = 0;
                if (v.details.solicitante && !solicitanteMapEft[v.details.solicitante]) solicitanteMapEft[v.details.solicitante] = 0;
            }
        }
    });

    let total = sucessos + falhas;
    let pctGlobal = total > 0 ? ((sucessos / total) * 100).toFixed(1) : '0.0';

    window.cacheOfensoresFornecedorEft = Object.keys(fornecedorMapEft).map(k => ({ nome: k, qtd: fornecedorMapEft[k] }));
    window.cacheOfensoresCompradorEft = Object.keys(compradorMapEft).map(k => ({ nome: k, qtd: compradorMapEft[k] }));
    window.cacheOfensoresSolicitanteEft = Object.keys(solicitanteMapEft).map(k => ({ nome: k, qtd: solicitanteMapEft[k] }));
    window.cacheMotivosEft = Object.keys(motivosMap).map(k => ({ nome: k, qtd: motivosMap[k] }));
    window.dadosAtuaisMesDash = listaFiltrada; 
    window.contextoAtualDash = 'EFT';

    const template = document.getElementById('tpl-rel-eft');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-rel-eft não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const selMes = clone.querySelector('#sel-mes'); if (selMes) selMes.value = mesFiltro;
    const selAno = clone.querySelector('#sel-ano'); if (selAno) selAno.value = anoFiltro;
    const selFluxo = clone.querySelector('#sel-fluxo'); if (selFluxo) selFluxo.value = fluxoFiltro;
    const selFrete = clone.querySelector('#sel-frete'); if (selFrete) selFrete.value = freteFiltro;

    const kpiTotal = clone.querySelector('.kpi-total'); if (kpiTotal) kpiTotal.textContent = total;
    const kpiSucessos = clone.querySelector('.kpi-sucessos'); if (kpiSucessos) kpiSucessos.textContent = sucessos;
    const kpiFalhas = clone.querySelector('.kpi-falhas'); if (kpiFalhas) kpiFalhas.textContent = falhas;
    const kpiCancelamentos = clone.querySelector('.kpi-cancelamentos'); if (kpiCancelamentos) kpiCancelamentos.textContent = cancelamentos;
    const kpiPct = clone.querySelector('.kpi-pct'); if (kpiPct) kpiPct.textContent = pctGlobal + '%';

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);
    
    wrapper.addEventListener('change', function(e) {
        if (e.target.classList.contains('select-filtro-rel')) window.renderRelatorioEfetividade(document.getElementById('workspace'));
    });
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('.btn-filtrar-rel')) window.renderRelatorioEfetividade(document.getElementById('workspace'));
        const thSort = e.target.closest('.th-sort-rel');
        // Adicionado listener para o novo botão de extração
        if (e.target.closest('.btn-extrair-rel')) {
            window.exportarColecaoParaCSV('agendamentos');
            return;
        }
        if (thSort) window.toggleBIOrder(thSort.getAttribute('data-sort'), thSort.getAttribute('data-context'));
    });

    container.appendChild(wrapper);

    const abasContainerEft = wrapper.querySelector('#tbl-eft-container');
    if (abasContainerEft) {
        abasContainerEft.innerHTML = `
            <div class="props-tabs" style="margin-bottom:10px;">
                <button class="tab-btn active" onclick="window.renderTabelaSegmentadaEft('Fornecedor')">Por Fornecedor</button>
                <button class="tab-btn" onclick="window.renderTabelaSegmentadaEft('Comprador')">Por Comprador</button>
                <button class="tab-btn" onclick="window.renderTabelaSegmentadaEft('Solicitante')">Por Solicitante</button>
            </div>
            <div id="container-tabela-segmentada-eft"></div>
        `;
    }

    window.renderTabelaSegmentadaEft = function(segmento) {
        abasContainerEft.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.innerText.includes(segmento));
        });

        let dados;
        if (segmento === 'Fornecedor') dados = [...window.cacheOfensoresFornecedorEft];
        else if (segmento === 'Comprador') dados = [...window.cacheOfensoresCompradorEft];
        else dados = [...window.cacheOfensoresSolicitanteEft];

        let col = window.currentSortConfig.coluna;
        let dir = window.currentSortConfig.direcao;

        dados.sort((a, b) => {
            let valA = col === 'qtd' ? a.qtd : a.nome.toLowerCase();
            let valB = col === 'qtd' ? b.qtd : b.nome.toLowerCase();
            return dir === 'desc' ? (valB > valA ? 1 : -1) : (valA > valB ? 1 : -1);
        });

        document.getElementById('container-tabela-segmentada-eft').innerHTML = `
            <table class="data-table" style="width:100%; text-align:left;">
                <thead>
                    <tr style="cursor:pointer; color:var(--eletra-aqua);">
                        <th class="th-sort-rel" data-sort="nome" data-context="Efetividade">Nome do ${segmento}${col==='nome'?(dir==='desc'?' ▼':' ▲'):''}</th>
                        <th class="th-sort-rel" data-sort="qtd" data-context="Efetividade" style="width:180px; text-align:center;">Falhas${col==='qtd'?(dir==='desc'?' ▼':' ▲'):''}</th>
                    </tr>
                </thead>
                <tbody>
                    ${dados.map(item => `
                        <tr style="border-bottom:1px solid #222;">
                            <td style="color:white; padding:8px;">${item.nome}</td>
                            <td style="text-align:center; font-weight:bold; color:${item.qtd > 0 ? '#FF8200' : '#39FF14'};">${item.qtd}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`;
    };

    // Renderiza a primeira aba por padrão
    window.renderTabelaSegmentadaEft('Fornecedor');

    window.renderTabelaEfetividadeMotivos = function() {
        let dados = [...window.cacheMotivosEft];
        dados.sort((a,b) => b.qtd - a.qtd);
        document.getElementById('tbl-eft-motivos-container').innerHTML = `
            <h4 style="color:white; margin-bottom:15px;"><i class="fa-solid fa-bug"></i> Segmentação por Motivo de Anomalia</h4>
            <table class="data-table" style="width:100%; text-align:left;">
                <thead>
                    <tr style="color:var(--eletra-aqua);">
                        <th>Motivo / Causa Raiz</th>
                        <th style="width:180px; text-align:center;">Ocorrências</th>
                    </tr>
                </thead>
                <tbody>
                    ${dados.map(item => `
                        <tr style="border-bottom:1px solid #222;">
                            <td style="color:white; padding:8px;">${item.nome}</td>
                            <td style="text-align:center; font-weight:bold; color:#FF8200;">${item.qtd}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`;
    };
    window.renderTabelaEfetividadeMotivos();

    let labels = Object.keys(diasMap).sort();
    let sD = labels.map(l => diasMap[l].ok);
    let dD = labels.map(l => diasMap[l].erro);
    let pD = labels.map((l, i) => {
        let subT = labels.slice(0, i + 1);
        let sOk = subT.reduce((acc, cur) => acc + diasMap[cur].ok, 0);
        let sErr = subT.reduce((acc, cur) => acc + diasMap[cur].erro, 0);
        return sOk + sErr > 0 ? ((sOk / (sOk + sErr)) * 100).toFixed(1) : 0;
    });

    window.renderGraficoMisto('canvas-eft', labels, sD, dD, pD, 'Sucesso', 'Anomalias', 'Efetividade (%)');
}

// ============================================================================
// EXPORTADOR UNIVERSAL PARA CSV PT-BR (COM AJUSTE DE FUSO HORÁRIO)
// ============================================================================
window.exportarColecaoParaCSV = async function(nomeColecao) {
    try {
        if(typeof notify === 'function') notify(`Iniciando extração de ${nomeColecao}...`, "info");
        else console.log(`Iniciando extração de ${nomeColecao}...`);

        const snapshot = await db.collection(nomeColecao).get();
        if (snapshot.empty) {
            if(typeof notify === 'function') notify("A coleção está vazia ou não foi encontrada.", "error");
            return;
        }

        const documentos = snapshot.docs.map(doc => ({ ID_FIREBASE: doc.id, ...doc.data() }));
        
        // Função para formatar data e hora para o padrão brasileiro
        const formatarDataHoraBR = (isoString) => {
            if (!isoString || typeof isoString !== 'string' || !isoString.includes('T') || !isoString.endsWith('Z')) {
                return isoString;
            }
            try {
                const data = new Date(isoString);
                const opcoes = {
                    year: 'numeric', month: '2-digit', day: '2-digit',
                    hour: '2-digit', minute: '2-digit', second: '2-digit',
                    timeZone: 'America/Sao_Paulo',
                    hour12: false
                };
                // Retorna no formato "dd/mm/aaaa, HH:mm:ss"
                return new Intl.DateTimeFormat('pt-BR', opcoes).format(data).replace(',', '');
            } catch (e) {
                return isoString; // Retorna o original se a conversão falhar
            }
        };

        let chavesUnicas = new Set();
        documentos.forEach(doc => {
            // Desaninhar o objeto 'details' para colunas de primeiro nível
            if (doc.details && typeof doc.details === 'object') {
                for (const key in doc.details) {
                    chavesUnicas.add(`details_${key}`);
                }
            }
            Object.keys(doc).forEach(key => key !== 'details' && chavesUnicas.add(key));
        });
        const colunas = Array.from(chavesUnicas);

        let csvContent = colunas.join(";") + "\n";
        documentos.forEach(doc => {
            const linha = colunas.map(coluna => {
                let valor = doc[coluna];
                if (coluna.startsWith('details_')) {
                    valor = doc.details ? doc.details[coluna.replace('details_', '')] : '';
                }
                
                if (typeof valor === 'string' && valor.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}.\d{3}Z/)) {
                    valor = formatarDataHoraBR(valor);
                }

                if (valor === undefined || valor === null) valor = "";
                else if (typeof valor === 'object') valor = JSON.stringify(valor);
                else valor = String(valor).replace(/\r?\n|\r/g, " ").replace(/"/g, '""');
                
                return `"${valor}"`;
            });
            csvContent += linha.join(";") + "\n";
        });

        const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const dataAtual = new Date().toISOString().split('T')[0];
        link.setAttribute("href", url);
        link.setAttribute("download", `Exportacao_${nomeColecao}_${dataAtual}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        if(typeof notify === 'function') notify("Extração concluída com sucesso!", "success");
    } catch (error) {
        console.error("Erro ao exportar:", error);
        if(typeof notify === 'function') notify("Erro ao exportar: " + error.message, "error");
    }
}

// ============================================================================
// MODAL DE DETALHES DIÁRIO (MANTIDO E ADAPTADO PARA INBOUND/OUTBOUND)
// ============================================================================
window.abrirDetalhesDiaDash = function(canvasId, dia) { // MODIFICADO
    let dados = window.dadosAtuaisMesDash || [];
    if(!dados || dados.length === 0) return;

    let filtrados = dados.filter(d => d.date && d.date.split('-')[2] === dia);
    
    let modal = document.getElementById('modal-dash-dia');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-dash-dia';
        modal.style.cssText = "display:none; position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:var(--bg-asfalto); padding:20px; border-radius:8px; border:1px solid var(--eletra-aqua); z-index:9999; width:95%; max-width:950px; box-shadow: 0 10px 30px rgba(0,0,0,0.8); max-height: 85vh; overflow-y: auto;";
        document.body.appendChild(modal);
        
        modal.addEventListener('click', function(e) {
            if (e.target.closest('.btn-fechar-detalhes-dia')) {
                modal.style.display = 'none';
                let backdrop = document.getElementById('modal-backdrop');
                if(backdrop) backdrop.style.display = 'none';
            }
        });
    }

    let linhas = '';
    if(filtrados.length === 0) {
        linhas = '<tr><td colspan="6" style="text-align:center;">Nenhum dado encontrado para este dia.</td></tr>';
    } else {
        linhas = filtrados.map(v => {
            let horaChegada = v.horaChegada || '';
            let solicitante = v.details?.solicitante || '-';
            let comprador = v.details?.comprador || '-';
            let fornecedor = v.details?.fornecedor || '-';
            let fluxo = `[${v.fluxo}]`;

            // CORREÇÃO: Variáveis que faltavam para a lógica de exibição
            let nf = v.nf || (v.details ? v.details.nf : '');
            let poMat = v.details?.poMat || '';
            let poFrete = v.details?.poFrete || '';
            let isFOB = poFrete && /^\d+$/.test(poFrete) && poFrete !== poMat;


            let docRefParts = [];
            if (nf) docRefParts.push(`NF: ${nf}`);
            if (isFOB && poMat) docRefParts.push(`PO Mat: ${poMat}`);
            if (isFOB && poFrete) docRefParts.push(`PO Frete: ${poFrete}`);
            let docRef = docRefParts.length ? docRefParts.join(' | ') : (v.oe ? `OE: ${v.oe}` : 'N/A');
            
            let isErro = false;
            if (window.contextoAtualDash === 'OTD') {
                if (v.fluxo === 'INBOUND') {
                    if (v.horaChegada && v.horaChegada.split('T')[0] > v.date) isErro = true;
                } else {
                    if (v.deadlineComparecimento && v.dataUltimoStatus && v.dataUltimoStatus > v.deadlineComparecimento) isErro = true;
                }
            } else {
                if (v.fluxo === 'INBOUND' && (v.status === 'CANCELADO' || v.anomaliaTratada || v.status === 'ANOMALIA')) isErro = true;
                if (v.fluxo === 'OUTBOUND' && (v.statusTracking === 'CANCELADA' || (v.paradas && v.paradas.some(p => p.status === 'ANOMALIA')))) isErro = true;
            }

            let statusVisor = isErro ? (window.contextoAtualDash === 'OTD' ? 'ATRASADO' : 'FALHA/ANOMALIA') : (window.contextoAtualDash === 'OTD' ? 'PONTUAL' : 'SUCESSO');
            let statusCor = isErro ? '#FF3131' : '#39FF14';

            return `
                <tr style="border-bottom: 1px solid #333;">
                    <td style="font-size:0.75rem; padding:8px; color:#aaa;">${fluxo} ${docRef}</td>
                    <td style="font-size:0.75rem; padding:8px; color:#ccc;">${fornecedor}</td>
                    <td style="font-size:0.75rem; padding:8px; color:#ccc;">${comprador}</td>
                    <td style="font-size:0.75rem; padding:8px; color:#ccc;">${solicitante}</td>
                    <td style="font-weight:bold; color:${statusCor}; font-size:0.75rem; padding:8px;">${statusVisor}</td>
                </tr>
            `;
        }).join('');
    }

    modal.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px; border-bottom:1px solid #333; padding-bottom:10px;">
            <h3 style="color:var(--eletra-aqua);"><i class="fa-solid fa-list-check"></i> Auditoria de Eventos - Dia ${dia}</h3>
            <button class="btn-fechar-detalhes-dia" style="background:none; border:none; color:white; cursor:pointer; font-size:1.2rem;"><i class="fa-solid fa-times"></i></button>
        </div>

        <table class="data-table" style="width:100%; text-align:left;">
            <thead>
                <tr>
                    <th style="padding:8px;">Documento Referência</th>
                    <th style="padding:8px;">Fornecedor</th>
                    <th style="padding:8px;">Comprador</th>
                    <th style="padding:8px;">Solicitante</th>
                    <th style="padding:8px;">Status Final</th>
                </tr>
            </thead>
            <tbody>${linhas}</tbody>
        </table>
    `;

    let backdrop = document.getElementById('modal-backdrop');
    if(backdrop) backdrop.style.display = 'block';
    modal.style.display = 'block';
}

// ============================================================================
// 3. RELATÓRIO: LEAD TIMES
// ============================================================================
window.renderRelatorioLeadTimes = async function(container) {
    let mesFiltro = window.getRelatorioFiltroValor(container, '#sel-mes', String(new Date().getMonth() + 1).padStart(2, '0'));
    let anoFiltro = window.getRelatorioFiltroValor(container, '#sel-ano', String(new Date().getFullYear()));
    let freteFiltro = window.getRelatorioFiltroValor(container, '#sel-frete', 'TODOS');
    let fluxoFiltro = window.getRelatorioFiltroValor(container, '#sel-fluxo', 'AMBOS');
    let prefixo = `${anoFiltro}-${mesFiltro}`;
    container.innerHTML = '<div style="color:white; text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Calculando Lead Times...</div>';

    const dataBI = await window.getUnifiedDataBI(freteFiltro);
    
    let totalEsperaIn = 0, totalDescargaIn = 0, contIn = 0;
    let totalCicloOut = 0, contOut = 0;
    let ofensoresLT = {};

    if (fluxoFiltro === 'INBOUND' || fluxoFiltro === 'AMBOS') {
        dataBI.inbound.filter(v => v.date && v.date.startsWith(prefixo) && v.status === 'FINALIZADO').forEach(v => {
            if(v.horaChegada && v.horaDescarga && v.horaSaida) {
                let mEspera = (new Date(v.horaDescarga) - new Date(v.horaChegada)) / 60000;
                let mDescarga = (new Date(v.horaSaida) - new Date(v.horaDescarga)) / 60000;
                if(mEspera >= 0 && mDescarga >= 0) {
                    totalEsperaIn += mEspera; totalDescargaIn += mDescarga; contIn++;
                    let ent = v.fornecedor || 'Desconhecido';
                    if(!ofensoresLT[ent]) ofensoresLT[ent] = { nome: ent, qtd: mEspera + mDescarga };
                    else ofensoresLT[ent].qtd += mEspera + mDescarga;
                }
            }
        });
    }

    if (fluxoFiltro === 'OUTBOUND' || fluxoFiltro === 'AMBOS') {
        dataBI.outbound.filter(v => v.date && v.date.startsWith(prefixo) && ['FINALIZADO', 'POD APROVADO', 'LIBERADO PARA FATURAMENTO'].includes(v.statusTracking)).forEach(v => {
            if(v.dataCriacao && v.dataUltimoStatus) {
                let mCiclo = (new Date(v.dataUltimoStatus) - new Date(v.dataCriacao)) / 60000;
                if(mCiclo >= 0) {
                    totalCicloOut += mCiclo; contOut++;
                    let ent = v.transportadora || 'Não Identificada';
                    if(!ofensoresLT[ent]) ofensoresLT[ent] = { nome: ent, qtd: mCiclo };
                    else ofensoresLT[ent].qtd += mCiclo;
                }
            }
        });
    }

    let medEspera = contIn > 0 ? Math.round(totalEsperaIn / contIn) : 0;
    let medDescarga = contIn > 0 ? Math.round(totalDescargaIn / contIn) : 0;
    let medCicloOut = contOut > 0 ? Math.round(totalCicloOut / contOut) : 0;

    window.cacheLeadTimes = Object.values(ofensoresLT);

    const template = document.getElementById('tpl-rel-lt');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-rel-lt não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const selMes = clone.querySelector('#sel-mes'); if (selMes) selMes.value = mesFiltro;
    const selAno = clone.querySelector('#sel-ano'); if (selAno) selAno.value = anoFiltro;
    const selFluxo = clone.querySelector('#sel-fluxo'); if (selFluxo) selFluxo.value = fluxoFiltro;
    const selFrete = clone.querySelector('#sel-frete'); if (selFrete) selFrete.value = freteFiltro;

    const kpiEspera = clone.querySelector('.kpi-espera'); if (kpiEspera) kpiEspera.textContent = `${Math.floor(medEspera/60)}h ${medEspera%60}m`;
    const kpiDescarga = clone.querySelector('.kpi-descarga'); if (kpiDescarga) kpiDescarga.textContent = `${Math.floor(medDescarga/60)}h ${medDescarga%60}m`;
    const kpiCiclo = clone.querySelector('.kpi-ciclo'); if (kpiCiclo) kpiCiclo.textContent = `${Math.floor(medCicloOut/60)}h ${medCicloOut%60}m`;
    const kpiTotal = clone.querySelector('.kpi-total'); if (kpiTotal) kpiTotal.textContent = contIn + contOut;

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);
    
    wrapper.addEventListener('change', function(e) {
        if (e.target.classList.contains('select-filtro-rel')) window.renderRelatorioLeadTimes(document.getElementById('workspace'));
    });
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('.btn-filtrar-rel')) window.renderRelatorioLeadTimes(document.getElementById('workspace'));
        const thSort = e.target.closest('.th-sort-rel');
        // Adicionado listener para o novo botão de extração
        if (e.target.closest('.btn-extrair-rel')) {
            window.exportarColecaoParaCSV('agendamentos');
            return;
        }
        if (thSort) window.toggleBIOrder(thSort.getAttribute('data-sort'), thSort.getAttribute('data-context'));
    });

    container.appendChild(wrapper);

    window.renderTabelaLeadTimes = function() {
        let dados = [...window.cacheLeadTimes];
        let col = window.currentSortConfig.coluna;
        let dir = window.currentSortConfig.direcao;

        dados.sort((a, b) => {
            let valA = col === 'qtd' ? a.qtd : a.nome.toLowerCase();
            let valB = col === 'qtd' ? b.qtd : b.nome.toLowerCase();
            return dir === 'desc' ? (valB > valA ? 1 : -1) : (valA > valB ? 1 : -1);
        });

        document.getElementById('tbl-lt-container').innerHTML = `
            <h4 style="color:white; margin-bottom:15px;"><i class="fa-solid fa-stopwatch"></i> Maiores Gargalos de Permanência Interna</h4>
            <table class="data-table" style="width:100%; text-align:left;">
                <thead>
                    <tr style="cursor:pointer; color:var(--eletra-aqua);">
                        <th class="th-sort-rel" data-sort="nome" data-context="LeadTimes">Fornecedor / Origem${col==='nome'?(dir==='desc'?' ▼':' ▲'):''}</th>
                        <th class="th-sort-rel" data-sort="qtd" data-context="LeadTimes" style="width:200px; text-align:center;">Tempo de Ciclo${col==='qtd'?(dir==='desc'?' ▼':' ▲'):''}</th>
                    </tr>
                </thead>
                <tbody>
                    ${dados.map(item => `
                        <tr style="border-bottom:1px solid #222;">
                            <td style="color:white; padding:8px;">${item.nome}</td>
                            <td style="text-align:center; font-weight:bold; color:var(--eletra-orange);">${Math.floor(item.qtd/60)}h ${Math.round(item.qtd%60)}m</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`;
    };
    window.renderTabelaLeadTimes();
}

// ============================================================================
// 4. RELATÓRIO: FINANCEIRO E CUSTOS LOGÍSTICOS
// ============================================================================
window.dadosConsolidadosFinanceiro = {
    rawData: [],
    filters: {
        classificacao: [],
        origem: '',
        destino: '',
        ufOrigem: '',
        ufDestino: ''
    }
};

window.renderRelatorioFinanceiro = async function(container) {
    container.innerHTML = `
        <div class="props-tabs" style="margin-bottom:10px;">
            <button class="tab-btn active" data-tab="visao-geral">Visão Geral (Frete Outbound)</button>
            <button class="tab-btn" data-tab="importacao">Importação (Consolidado)</button>
        </div>
        <div id="financeiro-content"></div>
    `;

    const tabContainer = container.querySelector('.props-tabs');
    const contentContainer = document.getElementById('financeiro-content');

    const renderTab = async (tabName) => {
        if (tabName === 'visao-geral') {
            await window.renderAbaVisaoGeralFin(contentContainer);
        } else if (tabName === 'importacao') {
            await window.renderAbaImportacaoFin(contentContainer);
        }
    };

    tabContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (btn) {
            tabContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderTab(btn.dataset.tab);
        }
    });

    // Render the default tab
    await renderTab('visao-geral');
}

window.renderAbaVisaoGeralFin = async function(container) {
    let mesFiltro = window.getRelatorioFiltroValor(container, '#sel-mes', String(new Date().getMonth() + 1).padStart(2, '0'));
    let anoFiltro = window.getRelatorioFiltroValor(container, '#sel-ano', String(new Date().getFullYear()));
    let prefixo = `${anoFiltro}-${mesFiltro}`;
    container.innerHTML = '<div style="color:white; text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Computando Matriz Financeira...</div>';

    const dataBI = await window.getUnifiedDataBI();

    let custoTotal = 0, viagensPagas = 0, nfsCount = 0;
    let mapTransp = {}, mapUF = {}, mapAtividade = { 'INBOUND': 0, 'OUTBOUND': 0 };

    dataBI.outbound.filter(v => ['FINALIZADO', 'POD APROVADO', 'LIBERADO PARA FATURAMENTO'].includes(v.statusTracking) && v.date.startsWith(prefixo)).forEach(v => {
        let valor = parseFloat(v.valorFechado || v.valorAcordado || 0);
        custoTotal += valor;
        viagensPagas++;
        let t = v.transportadora || 'Não Identificada';
        mapTransp[t] = (mapTransp[t] || 0) + valor;
        let uf = v.destinoUF || 'CE';
        mapUF[uf] = (mapUF[uf] || 0) + valor;
        let nat = (v.natureza || '').toUpperCase().includes('SAÍDA') || (v.natureza || '').toUpperCase().includes('VENDA') ? 'OUTBOUND' : 'INBOUND';
        mapAtividade[nat] += valor;
        let countNf = (v.paradas || []).reduce((acc, p) => acc + (p.notaFiscal || p.notasFiscais || '').split(/[,/;-]+/).filter(n=>n.trim()).length, 0);
        nfsCount += (countNf === 0 ? 1 : countNf);
    });

    let formatBRL = (v) => `R$ ${v.toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})}`;
    window.cacheFinanceiro = Object.keys(mapTransp).map(k => ({ nome: k, qtd: mapTransp[k] }));
    const template = document.getElementById('tpl-rel-fin');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-rel-fin não encontrado.</div>';
        return;
    }
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    const selMes = clone.querySelector('#sel-mes'); if (selMes) selMes.value = mesFiltro;
    const selAno = clone.querySelector('#sel-ano'); if (selAno) selAno.value = anoFiltro;
    const kpiCustoTotal = clone.querySelector('.kpi-custo-total'); if (kpiCustoTotal) kpiCustoTotal.textContent = formatBRL(custoTotal);
    const kpiTicket = clone.querySelector('.kpi-ticket'); if (kpiTicket) kpiTicket.textContent = formatBRL(viagensPagas > 0 ? custoTotal/viagensPagas : 0);
    const kpiRelativo = clone.querySelector('.kpi-relativo'); if (kpiRelativo) kpiRelativo.textContent = formatBRL(nfsCount > 0 ? custoTotal/nfsCount : 0);
    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);
    wrapper.addEventListener('change', function(e) {
        if (e.target.classList.contains('select-filtro-rel')) window.renderAbaVisaoGeralFin(document.getElementById('financeiro-content'));
    });
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('.btn-filtrar-rel')) window.renderAbaVisaoGeralFin(document.getElementById('financeiro-content'));
        const thSort = e.target.closest('.th-sort-rel');
        if (thSort) window.toggleBIOrder(thSort.getAttribute('data-sort'), thSort.getAttribute('data-context'));
    });
    container.appendChild(wrapper);
    window.renderTabelaFinanceiro();
}

window.renderTabelaFinanceiro = function() {
    let dados = [...window.cacheFinanceiro];
    let col = window.currentSortConfig.coluna;
    let dir = window.currentSortConfig.direcao;
    let formatBRL = (v) => `R$ ${v.toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})}`;

    dados.sort((a, b) => {
        let valA = col === 'qtd' ? a.qtd : a.nome.toLowerCase();
        let valB = col === 'qtd' ? b.qtd : b.nome.toLowerCase();
        return dir === 'desc' ? (valB > valA ? 1 : -1) : (valA > valB ? 1 : -1);
    });

    const container = document.getElementById('tbl-fin-container');
    if (!container) return;

    container.innerHTML = `
        <table class="data-table" style="width:100%; text-align:left;">
            <thead>
                <tr style="cursor:pointer; color:var(--eletra-aqua);">
                    <th class="th-sort-rel" data-sort="nome" data-context="Financeiro">Transportador Adjudicado${col==='nome'?(dir==='desc'?' ▼':' ▲'):''}</th>
                    <th class="th-sort-rel" data-sort="qtd" data-context="Financeiro" style="width:200px; text-align:right;">Frete Consolidado${col==='qtd'?(dir==='desc'?' ▼':' ▲'):''}</th>
                </tr>
            </thead>
            <tbody>
                ${dados.map(item => `
                    <tr style="border-bottom:1px solid #222;">
                        <td style="color:white; padding:8px;">${item.nome}</td>
                        <td style="text-align:right; font-weight:bold; color:#39FF14;">${formatBRL(item.qtd)}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>`;
};

window.renderAbaImportacaoFin = async function(container) {
    await loadChartJS();

    const html = `
        <div id="fin-import-dashboard" class="card" style="padding: 20px;">
            <div class="import-section" style="margin-bottom: 20px; padding: 15px; border: 1px dashed #444; border-radius: 5px;">
                <h4 style="color: var(--eletra-orange); margin-bottom: 10px;">Importar Arquivo(s) JSON</h4>
                <input type="file" id="json-upload-input" accept=".json" multiple style="background: #0B0E11; border: 1px solid #333; padding: 8px; color: white; width: 100%;">
                <div id="json-upload-status" style="font-size: 0.8rem; color: #888; margin-top: 10px;"></div>
            </div>

            <div id="dashboard-content-fin" style="display: none;">
                <div class="filter-section" id="fin-filters-container" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; margin-bottom: 20px;">
                    <!-- Filters will be generated here -->
                </div>

                <div class="kpi-grid" style="margin-bottom: 20px;">
                    <div class="kpi-card">
                        <h3 class="kpi-faturamento-total">R$ 0,00</h3>
                        <p>Faturamento Total</p>
                    </div>
                    <div class="kpi-card">
                        <h3 class="kpi-custo-total">R$ 0,00</h3>
                        <p>Custo Total</p>
                    </div>
                    <div class="kpi-card">
                        <h3 class="kpi-impacto-total">0.0%</h3>
                        <p>Impacto Total do Frete</p>
                    </div>
                </div>

                <div class="chart-container" style="height: 300px; margin-bottom: 20px;">
                    <canvas id="canvas-fin-consolidado"></canvas>
                </div>

                <div id="table-fin-consolidado-container">
                    <!-- Table will be rendered here -->
                </div>
            </div>
        </div>
    `;
    container.innerHTML = html;

    document.getElementById('json-upload-input').addEventListener('change', window.handleJsonFileUpload);
}

window.handleJsonFileUpload = async function(event) {
    const files = event.target.files;
    const statusDiv = document.getElementById('json-upload-status');
    if (!files.length) {
        statusDiv.innerText = 'Nenhum arquivo selecionado.';
        return;
    }
    statusDiv.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Lendo ${files.length} arquivo(s)...`;

    const readFile = (file) => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    resolve(JSON.parse(e.target.result));
                } catch (err) {
                    reject(new Error(`Erro ao processar o arquivo ${file.name}: ${err.message}`));
                }
            };
            reader.onerror = (err) => reject(new Error(`Erro ao ler o arquivo ${file.name}: ${err.message}`));
            reader.readAsText(file);
        });
    };

    try {
        const allDataArrays = await Promise.all(Array.from(files).map(readFile));
        const combinedData = [].concat(...allDataArrays);

        statusDiv.innerText = `${combinedData.length} registros carregados de ${files.length} arquivo(s).`;
        window.dadosConsolidadosFinanceiro.rawData = combinedData;
        document.getElementById('dashboard-content-fin').style.display = 'block';
        window.processAndRenderConsolidadoDashboard();
    } catch (err) {
        statusDiv.innerText = err.message;
        if(typeof notify === 'function') notify(err.message, 'error');
    }
}

window.processAndRenderConsolidadoDashboard = function() {
    const data = window.dadosConsolidadosFinanceiro.rawData;
    if (data.length === 0) return;

    const classificacoes = [...new Set(data.map(item => item.Classificação))].filter(Boolean).sort();
    const origens = [...new Set(data.map(item => item.Origem))];
    const destinos = [...new Set(data.map(item => item.Destino))];
    const ufsOrigem = [...new Set(data.map(item => item['UF Origem']))];
    const ufsDestino = [...new Set(data.map(item => item['UF Destino']))];

    const filtersContainer = document.getElementById('fin-filters-container');
    const classificacaoHtml = `
        <div class="form-row-col">
            <label>Classificação</label>
            <div id="classificacao-filter-options" style="max-height: 100px; overflow-y: auto; border: 1px solid #333; padding: 5px; background: #0B0E11;">
                ${classificacoes.map(c => `<label style="display: block; color: white;"><input type="checkbox" class="fin-consolidado-filter" data-filter="classificacao" value="${c}" checked> ${c || 'N/A'}</label>`).join('')}
            </div>
        </div>`;
    
    filtersContainer.innerHTML = `
        ${classificacaoHtml}
        <div class="form-row-col"><label>Origem</label><input type="text" id="fin-origem-filter" class="fin-consolidado-filter" data-filter="origem" list="list-origem"></div>
        <div class="form-row-col"><label>Destino</label><input type="text" id="fin-destino-filter" class="fin-consolidado-filter" data-filter="destino" list="list-destino"></div>
        <div class="form-row-col"><label>UF Origem</label><input type="text" id="fin-uforigem-filter" class="fin-consolidado-filter" data-filter="ufOrigem" list="list-uforigem"></div>
        <div class="form-row-col"><label>UF Destino</label><input type="text" id="fin-ufdestino-filter" class="fin-consolidado-filter" data-filter="ufDestino" list="list-ufdestino"></div>
        <datalist id="list-origem">${origens.map(o => `<option value="${o}"></option>`).join('')}</datalist>
        <datalist id="list-destino">${destinos.map(d => `<option value="${d}"></option>`).join('')}</datalist>
        <datalist id="list-uforigem">${ufsOrigem.map(u => `<option value="${u}"></option>`).join('')}</datalist>
        <datalist id="list-ufdestino">${ufsDestino.map(u => `<option value="${u}"></option>`).join('')}</datalist>
    `;

    document.querySelectorAll('.fin-consolidado-filter').forEach(el => {
        el.addEventListener('change', window.updateConsolidadoDashboard);
        el.addEventListener('keyup', window.updateConsolidadoDashboard);
    });

    window.updateConsolidadoDashboard();
}

window.updateConsolidadoDashboard = function() {
    const filters = window.dadosConsolidadosFinanceiro.filters;
    filters.classificacao = Array.from(document.querySelectorAll('#classificacao-filter-options input:checked')).map(el => el.value);
    filters.origem = document.getElementById('fin-origem-filter').value.toLowerCase();
    filters.destino = document.getElementById('fin-destino-filter').value.toLowerCase();
    filters.ufOrigem = document.getElementById('fin-uforigem-filter').value.toLowerCase();
    filters.ufDestino = document.getElementById('fin-ufdestino-filter').value.toLowerCase();

    const filteredData = window.dadosConsolidadosFinanceiro.rawData.filter(item => {
        const classificacaoMatch = filters.classificacao.length === 0 || filters.classificacao.includes(item.Classificação);
        const origemMatch = !filters.origem || (item.Origem && item.Origem.toLowerCase().includes(filters.origem));
        const destinoMatch = !filters.destino || (item.Destino && item.Destino.toLowerCase().includes(filters.destino));
        const ufOrigemMatch = !filters.ufOrigem || (item['UF Origem'] && item['UF Origem'].toLowerCase().includes(filters.ufOrigem));
        const ufDestinoMatch = !filters.ufDestino || (item['UF Destino'] && item['UF Destino'].toLowerCase().includes(filters.ufDestino));
        return classificacaoMatch && origemMatch && destinoMatch && ufOrigemMatch && ufDestinoMatch;
    });

    let custoTotal = 0;
    let faturamentoTotal = 0;
    filteredData.forEach(item => {
        custoTotal += parseFloat(item['Valor Total do CTE'] || 0);
        faturamentoTotal += parseFloat(item['Valor Total Embarcado'] || 0);
    });
    const impactoTotal = faturamentoTotal > 0 ? (custoTotal / faturamentoTotal) * 100 : 0;
    
    const formatBRL = (v) => `R$ ${v.toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})}`;
    document.querySelector('#fin-import-dashboard .kpi-custo-total').textContent = formatBRL(custoTotal);
    document.querySelector('#fin-import-dashboard .kpi-faturamento-total').textContent = formatBRL(faturamentoTotal);
    document.querySelector('#fin-import-dashboard .kpi-impacto-total').textContent = impactoTotal.toFixed(1) + '%';

    window.renderConsolidadoChart(filteredData);
    window.renderConsolidadoTable(filteredData);
}

window.renderConsolidadoChart = function(data) {
    const monthlyMetrics = {};
    for (let i = 1; i <= 12; i++) {
        monthlyMetrics[i] = { custo: 0, faturamento: 0 };
    }

    data.forEach(item => {
        const mes = item['Mês Emissão'];
        if (mes) {
            const monthIndex = parseInt(mes, 10);
            if (monthIndex >= 1 && monthIndex <= 12) {
                monthlyMetrics[monthIndex].custo += parseFloat(item['Valor Total do CTE'] || 0);
                monthlyMetrics[monthIndex].faturamento += parseFloat(item['Valor Total Embarcado'] || 0);
            }
        }
    });

    const labels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const custoData = [];
    const impactoData = [];

    for (let i = 1; i <= 12; i++) {
        const month = monthlyMetrics[i];
        custoData.push(month.custo);
        const impacto = month.faturamento > 0 ? (month.custo / month.faturamento) * 100 : 0;
        impactoData.push(impacto);
    }

    const datasets = [];
    datasets.push({
        type: 'bar',
        label: 'Custo de Frete (R$)',
        data: custoData,
        backgroundColor: 'rgba(0, 212, 255, 0.7)',
        yAxisID: 'y_custo',
    });
    datasets.push({
        type: 'line',
        label: 'Impacto do Frete (%)',
        data: impactoData,
        borderColor: '#FF8200',
        backgroundColor: 'rgba(255, 130, 0, 0.5)',
        tension: 0.1,
        fill: false,
        yAxisID: 'y_impacto',
    });

    const ctx = document.getElementById('canvas-fin-consolidado');
    if (!ctx) return;
    if (window.chartFinConsolidado) window.chartFinConsolidado.destroy();

    window.chartFinConsolidado = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { 
                legend: { labels: { color: '#aaa' } },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) { label += ': '; }
                            if (context.dataset.yAxisID === 'y_impacto') {
                                label += context.parsed.y.toFixed(2) + '%';
                            } else {
                                label += new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(context.parsed.y);
                            }
                            return label;
                        }
                    }
                }
            },
            scales: {
                y_custo: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: { display: true, text: 'Custo (R$)', color: '#aaa' },
                    ticks: { color: '#aaa' },
                    grid: { color: 'rgba(255,255,255,0.1)' }
                },
                y_impacto: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: { display: true, text: 'Impacto (%)', color: '#aaa' },
                    ticks: { 
                        color: '#aaa',
                        callback: function(value) {
                            return value.toFixed(1) + '%';
                        }
                    },
                    grid: { drawOnChartArea: false },
                },
                x: { ticks: { color: '#aaa' }, grid: { color: 'rgba(255,255,255,0.1)' } }
            }
        }
    });
}

window.renderConsolidadoTable = function(data) {
    const tableContainer = document.getElementById('table-fin-consolidado-container');
    const dataByUf = {};
    const formatBRL = (v) => `R$ ${v.toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})}`;

    const classificacoesFiltroTabela = Array.from(document.querySelectorAll('#classificacao-filter-options input:checked')).map(el => el.value);
    const tableData = data.filter(item => classificacoesFiltroTabela.length === 0 || classificacoesFiltroTabela.includes(item.Classificação));

    tableData.forEach(item => {
        const uf = item['UF Destino'];
        if (!dataByUf[uf]) {
            dataByUf[uf] = { faturamento: 0, custo: 0 };
        }
        dataByUf[uf].faturamento += parseFloat(item['Valor Total Embarcado'] || 0);
        dataByUf[uf].custo += parseFloat(item['Valor Total do CTE'] || 0);
    });

    let tableHtml = `
        <h4 style="color:white; margin-bottom:15px;"><i class="fa-solid fa-map-marker-alt"></i> Custo por UF Destino</h4>
        <table class="data-table" style="width:100%; text-align:left;">
            <thead>
                <tr style="color:var(--eletra-aqua);">
                    <th>UF Destino</th>
                    <th style="text-align:right;">Faturamento</th>
                    <th style="text-align:right;">Custo Frete</th>
                    <th style="text-align:right;">Impacto (%)</th>
                </tr>
            </thead>
            <tbody>
    `;

    if (Object.keys(dataByUf).length === 0) {
        tableHtml += '<tr><td colspan="4" style="text-align:center; padding:20px; color:#888;">Nenhum dado para exibir.</td></tr>';
    } else {
        Object.keys(dataByUf).sort().forEach(uf => {
            const item = dataByUf[uf];
            const impacto = item.faturamento > 0 ? (item.custo / item.faturamento) * 100 : 0;
            tableHtml += `
                <tr style="border-bottom:1px solid #222;">
                    <td style="color:white; padding:8px;">${uf}</td>
                    <td style="text-align:right;">${formatBRL(item.faturamento)}</td>
                    <td style="text-align:right; color:#39FF14;">${formatBRL(item.custo)}</td>
                    <td style="text-align:right; font-weight:bold; color:var(--eletra-orange);">${impacto.toFixed(2)}%</td>
                </tr>
            `;
        });
    }

    tableHtml += `</tbody></table>`;
    tableContainer.innerHTML = tableHtml;
}

// ============================================================================
// 5. RELATÓRIO: ANOMALIAS ATIVAS
// ============================================================================
window.renderRelatorioAnomalias = async function(container) {
    let mesFiltro = window.getRelatorioFiltroValor(container, '#sel-mes', String(new Date().getMonth() + 1).padStart(2, '0'));
    let anoFiltro = window.getRelatorioFiltroValor(container, '#sel-ano', String(new Date().getFullYear()));
    let prefixo = `${anoFiltro}-${mesFiltro}`;
    container.innerHTML = '<div style="color:white; text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Mapeando Ocorrências...</div>';

    const dataBI = await window.getUnifiedDataBI();
    let anomaliasDetectadas = [];

    dataBI.inbound.filter(v => v.date && v.date.startsWith(prefixo) && (v.status === 'ANOMALIA' || v.anomaliaTratada)).forEach(v => {
        anomaliasDetectadas.push({ 
            fluxo: 'INBOUND', 
            doc: v.nf || 'PO: ' + v.pedido, 
            motivo: v.motivoOcorrencia || 'Avaria', 
            entidade: v.details?.fornecedor || 'N/A',
            solicitante: v.details?.solicitante || 'N/A',
            comprador: v.details?.comprador || 'N/A',
            fornecedor: v.details?.fornecedor || 'N/A'
        });
    });

    dataBI.outbound.filter(v => v.date && v.date.startsWith(prefixo)).forEach(v => {
        if(v.paradas) {
            v.paradas.forEach(p => {
                if(p.status === 'ANOMALIA' || p.status === 'CANHOTO REJEITADO') {
                    anomaliasDetectadas.push({ fluxo: 'OUTBOUND', doc: p.notaFiscal || 'OE ' + v.oe, motivo: p.motivoAnomalia || p.motivoRejeicaoPod || 'Glosa', entidade: p.clienteNome || 'Cliente', solicitante: 'N/A', comprador: 'N/A', fornecedor: 'N/A' });
                }
            });
        }
    });

    window.cacheAnomalias = anomaliasDetectadas.map(a => ({ nome: `[${a.fluxo}] ${a.entidade} - Doc: ${a.doc}`, qtd: a.motivo }));

    // Segmentação por Solicitante, Comprador e Fornecedor
    const agruparPor = (campo) => {
        const mapa = {};
        anomaliasDetectadas.forEach(a => {
            if (a.fluxo === 'INBOUND' && a[campo] && a[campo] !== 'N/A') {
                const chave = a[campo];
                if (!mapa[chave]) mapa[chave] = { nome: chave, qtd: 0 };
                mapa[chave].qtd++;
            }
        });
        return Object.values(mapa).sort((a, b) => b.qtd - a.qtd);
    };

    window.cacheAnomaliasSolicitante = agruparPor('solicitante');
    window.cacheAnomaliasComprador = agruparPor('comprador');
    window.cacheAnomaliasFornecedor = agruparPor('fornecedor');


    const template = document.getElementById('tpl-rel-ano');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-rel-ano não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const selMes = clone.querySelector('#sel-mes'); if (selMes) selMes.value = mesFiltro;
    const selAno = clone.querySelector('#sel-ano'); if (selAno) selAno.value = anoFiltro;

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);
    
    wrapper.addEventListener('change', function(e) {
        if (e.target.classList.contains('select-filtro-rel')) window.renderRelatorioAnomalias(document.getElementById('workspace'));
    });
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('.btn-filtrar-rel')) window.renderRelatorioAnomalias(document.getElementById('workspace'));
        const thSort = e.target.closest('.th-sort-rel');
        if (thSort) window.toggleBIOrder(thSort.getAttribute('data-sort'), thSort.getAttribute('data-context'));
    });

    container.appendChild(wrapper);

    // Renderiza as novas tabelas de segmentação
    const renderSegmentacao = (containerId, titulo, dados) => {
        const containerEl = document.getElementById(containerId);
        if (!containerEl) return;

        let html = `<h4 style="color:white; margin-top:20px; margin-bottom:10px;"><i class="fa-solid fa-chart-pie"></i> ${titulo}</h4>`;

        if (dados.length === 0) {
            html += `<p style="color:#888; font-style:italic;">Nenhuma anomalia de Inbound para segmentar.</p>`;
        } else {
            html += `
                <table class="data-table" style="width:100%; text-align:left;">
                    <thead>
                        <tr style="color:var(--eletra-aqua);">
                            <th>Nome</th>
                            <th style="width:150px; text-align:center;">Qtd Ocorrências</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${dados.map(item => `
                            <tr style="border-bottom:1px solid #222;">
                                <td style="color:white; padding:8px;">${item.nome}</td>
                                <td style="text-align:center; font-weight:bold; color:#FF3131;">${item.qtd}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        }
        containerEl.innerHTML = html;
    };

    const segmentacaoContainer = document.getElementById('tbl-anomalias-segmentacao');
    if (segmentacaoContainer) {
        segmentacaoContainer.innerHTML = `
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px;">
                <div id="segmento-solicitante"></div>
                <div id="segmento-comprador"></div>
                <div id="segmento-fornecedor"></div>
            </div>
        `;
        renderSegmentacao('segmento-solicitante', 'Por Solicitante', window.cacheAnomaliasSolicitante);
        renderSegmentacao('segmento-comprador', 'Por Comprador', window.cacheAnomaliasComprador);
        renderSegmentacao('segmento-fornecedor', 'Por Fornecedor', window.cacheAnomaliasFornecedor);
    }






    window.renderTabelaAnomalias = function() {
        let dados = [...window.cacheAnomalias];
        let dir = window.currentSortConfig.direcao;
        dados.sort((a,b) => dir === 'desc' ? (b.nome > a.nome ? 1 : -1) : (a.nome > b.nome ? 1 : -1));

        document.getElementById('tbl-anomalias-container').innerHTML = `
            <table class="data-table" style="width:100%; text-align:left;">
                <thead>
                    <tr style="cursor:pointer; color:var(--eletra-aqua);">
                        <th class="th-sort-rel" data-sort="nome" data-context="Anomalias">Fluxo / Entidade Vinculada${dir==='desc'?' ▼':' ▲'}</th>
                        <th>Causa Raiz da Recusa / Anomalia</th>
                    </tr>
                </thead>
                <tbody>
                    ${dados.map(item => `
                        <tr style="border-bottom:1px solid #222;">
                            <td style="color:white; padding:10px 4px; font-weight:bold;">${item.nome}</td>
                            <td style="color:#FF8200;">${item.qtd}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`;
    };
    window.renderTabelaAnomalias();
}

// ============================================================================
// 6. RELATÓRIO: TRANSPORTADORAS (DESEMPENHO SLA)
// ============================================================================
window.renderRelatorioTransportadoras = async function(container) {
    let mesFiltro = window.getRelatorioFiltroValor(container, '#sel-mes', String(new Date().getMonth() + 1).padStart(2, '0'));
    let anoFiltro = window.getRelatorioFiltroValor(container, '#sel-ano', String(new Date().getFullYear()));
    let transpFiltro = window.getRelatorioFiltroValor(container, '#sel-transp', '').toLowerCase().trim();
    let prefixo = `${anoFiltro}-${mesFiltro}`;

    container.innerHTML = '<div style="color:white; text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Consolidando Transportadoras...</div>';
    const dataBI = await window.getUnifiedDataBI();
    let mapTransp = {};

    // Avaliamos o SLA de Captação, Entregas, Anomalias e Faturamento apenas OUTBOUND e no período
    dataBI.outbound.filter(v => v.date && v.date.startsWith(prefixo)).forEach(v => {
        let t = v.transportadora || 'Não Identificada';
        if (transpFiltro && !t.toLowerCase().includes(transpFiltro)) return;

        if(!mapTransp[t]) {
            mapTransp[t] = { 
                nome: t, 
                viagens: 0, 
                slaOk: 0, 
                entregas: 0, 
                anomalias: 0, 
                faturamento: 0, 
                movimentado: 0 
            };
        }
        
        if(['EM TRÂNSITO', 'FINALIZADO', 'POD APROVADO', 'LIBERADO PARA FATURAMENTO'].includes(v.statusTracking)) {
            mapTransp[t].viagens++;

            // Faturamento (Freight Cost)
            mapTransp[t].faturamento += parseFloat(v.valorFechado || v.valorAcordado || 0);

            // Entregas, Anomalias e Movimentado das paradas
            if (v.paradas && Array.isArray(v.paradas)) {
                v.paradas.forEach(p => {
                    mapTransp[t].entregas++;
                    if (p.status === 'ANOMALIA' || p.status === 'CANHOTO REJEITADO') mapTransp[t].anomalias++;
                    
                    if (p.cargas && Array.isArray(p.cargas)) {
                        p.cargas.forEach(c => mapTransp[t].movimentado += parseFloat(c.valor || 0));
                    }
                });
            }

            // Fallback se faltar dados das cargas detalhadas mas tiver valor global
            if ((!v.paradas || v.paradas.length === 0 || mapTransp[t].movimentado === 0) && v.valorTotalStr) {
                 mapTransp[t].movimentado += parseFloat(String(v.valorTotalStr).replace(/\./g, '').replace(',', '.'));
            }

            let isSlaAtrasado = v.deadlineComparecimento && v.dataUltimoStatus && v.dataUltimoStatus > v.deadlineComparecimento;
            if (v.dataAlocacaoVeiculo && v.deadlineComparecimento) isSlaAtrasado = v.dataAlocacaoVeiculo > v.deadlineComparecimento;
            if(!isSlaAtrasado) { mapTransp[t].slaOk++; }
        }
    });

    window.cacheTransportadoras = Object.values(mapTransp).filter(item => item.viagens > 0).map(item => {
        let impacto = item.movimentado > 0 ? (item.faturamento / item.movimentado) * 100 : 0;
        return {
            nome: item.nome, 
            viagens: item.viagens, 
            entregas: item.entregas,
            anomalias: item.anomalias,
            faturamento: item.faturamento,
            movimentado: item.movimentado,
            impacto: impacto.toFixed(2),
            slaOk: item.slaOk,
            percentual: item.viagens > 0 ? ((item.slaOk / item.viagens) * 100).toFixed(1) : '0.0'
        };
    });

    const template = document.getElementById('tpl-rel-transp');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-rel-transp não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    clone.querySelector('#sel-mes').value = mesFiltro;
    clone.querySelector('#sel-ano').value = anoFiltro;
    clone.querySelector('#sel-transp').value = transpFiltro;
    
    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);
    
    wrapper.addEventListener('change', function(e) {
        if (e.target.classList.contains('select-filtro-rel') && e.target.id !== 'sel-transp') window.renderRelatorioTransportadoras(document.getElementById('workspace'));
    });
    wrapper.addEventListener('keyup', function(e) {
        if (e.target.id === 'sel-transp' && e.key === 'Enter') {
            window.renderRelatorioTransportadoras(document.getElementById('workspace'));
        }
    });
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('.btn-filtrar-rel')) window.renderRelatorioTransportadoras(document.getElementById('workspace'));
        const thSort = e.target.closest('th[data-sort]');
        if (thSort) window.toggleBIOrder(thSort.getAttribute('data-sort'), thSort.getAttribute('data-context'));
    });

    container.appendChild(wrapper);

    window.renderTabelaTransportadoras = function() {
        let dados = [...window.cacheTransportadoras];
        let col = window.currentSortConfig.coluna;
        let dir = window.currentSortConfig.direcao;

        dados.sort((a, b) => {
            let valA, valB;
            if (col === 'percentual') { valA = parseFloat(a.percentual); valB = parseFloat(b.percentual); }
            else if (col === 'nome') { valA = a.nome.toLowerCase(); valB = b.nome.toLowerCase(); }
            else { valA = parseFloat(a[col] || 0); valB = parseFloat(b[col] || 0); }
            return dir === 'desc' ? (valB > valA ? 1 : -1) : (valA > valB ? 1 : -1);
        });

        const formatBRL = (val) => `R$ ${parseFloat(val).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

        document.getElementById('tbl-transp-container').innerHTML = `
            <div style="overflow-x:auto;">
                <table class="data-table" style="width:100%; text-align:left; min-width: 800px;">
                    <thead>
                        <tr style="cursor:pointer; color:var(--eletra-aqua);" title="Clique para ordenar">
                            <th data-sort="nome" data-context="Transportadoras">Parceiro Transportador${col==='nome'?(dir==='desc'?' ▼':' ▲'):''}</th>
                            <th data-sort="viagens" data-context="Transportadoras" style="text-align:center;">Viagens${col==='viagens'?(dir==='desc'?' ▼':' ▲'):''}</th>
                            <th data-sort="entregas" data-context="Transportadoras" style="text-align:center;">Entregas${col==='entregas'?(dir==='desc'?' ▼':' ▲'):''}</th>
                            <th data-sort="anomalias" data-context="Transportadoras" style="text-align:center;">Anomalias${col==='anomalias'?(dir==='desc'?' ▼':' ▲'):''}</th>
                            <th data-sort="faturamento" data-context="Transportadoras" style="text-align:right;">Faturamento${col==='faturamento'?(dir==='desc'?' ▼':' ▲'):''}</th>
                            <th data-sort="movimentado" data-context="Transportadoras" style="text-align:right;">Movimentado${col==='movimentado'?(dir==='desc'?' ▼':' ▲'):''}</th>
                            <th data-sort="impacto" data-context="Transportadoras" style="text-align:center;">Impacto %${col==='impacto'?(dir==='desc'?' ▼':' ▲'):''}</th>
                            <th data-sort="percentual" data-context="Transportadoras" style="text-align:center;">SLA Cumprido (Alocação)${col==='percentual'?(dir==='desc'?' ▼':' ▲'):''}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${dados.map(item => `
                            <tr style="border-bottom:1px solid #222;">
                                <td style="color:white; padding:8px;">${item.nome}</td>
                                <td style="text-align:center;">${item.viagens}</td>
                                <td style="text-align:center;">${item.entregas}</td>
                                <td style="text-align:center; color:${item.anomalias > 0 ? '#FF3131' : '#39FF14'};">${item.anomalias}</td>
                                <td style="text-align:right;">${formatBRL(item.faturamento)}</td>
                                <td style="text-align:right;">${formatBRL(item.movimentado)}</td>
                                <td style="text-align:center;">${item.impacto}%</td>
                                <td style="text-align:center;">
                                    <span style="font-weight:bold; color:${parseFloat(item.percentual)>=90?'#39FF14':'var(--eletra-orange)'};">${item.percentual}%</span>
                                    <br><span style="font-size:0.7rem; color:#aaa;">(${item.slaOk}/${item.viagens})</span>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>`;
    };
    window.renderTabelaTransportadoras();
}

// ============================================================================
// 7. RELATÓRIO: FORNECEDORES (ASSIDUIDADE INBOUND)
// ============================================================================
window.renderRelatorioFornecedores = async function(container) {
    container.innerHTML = '<div style="color:white; text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Avaliando Fornecedores...</div>';
    const dataBI = await window.getUnifiedDataBI();
    let mapFornec = {};

    dataBI.inbound.forEach(v => {
        let f = v.fornecedor || v.details?.fornecedor || 'Não Identificado';
        if(!mapFornec[f]) mapFornec[f] = { nome: f, qtd: 0, pontuais: 0 };
        mapFornec[f].qtd++;

        let isAtraso = v.horaChegada && v.horaChegada.split('T')[0] > v.date;
        if(!isAtraso && v.status === 'FINALIZADO') { mapFornec[f].pontuais++; }
    });

    window.cacheFornecedores = Object.values(mapFornec).map(item => ({
        nome: item.nome, qtd: item.qtd, percentual: item.qtd > 0 ? ((item.pontuais / item.qtd) * 100).toFixed(1) : '0.0'
    }));

    const template = document.getElementById('tpl-rel-fornec');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-rel-fornec não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);
    
    wrapper.addEventListener('click', function(e) {
        const thSort = e.target.closest('.th-sort-rel');
        if (thSort) window.toggleBIOrder(thSort.getAttribute('data-sort'), thSort.getAttribute('data-context'));
    });

    container.appendChild(wrapper);

    window.renderTabelaFornecedores = function() {
        let dados = [...window.cacheFornecedores];
        let col = window.currentSortConfig.coluna;
        let dir = window.currentSortConfig.direcao;

        dados.sort((a, b) => {
            let valA = col === 'qtd' ? a.qtd : parseFloat(a.percentual);
            let valB = col === 'qtd' ? b.qtd : parseFloat(b.percentual);
            return dir === 'desc' ? (valB > valA ? 1 : -1) : (valA > valB ? 1 : -1);
        });

        document.getElementById('tbl-fornec-container').innerHTML = `
            <table class="data-table" style="width:100%; text-align:left;">
                <thead>
                    <tr style="cursor:pointer; color:var(--eletra-aqua);">
                        <th>Fornecedor Homologado</th>
                        <th class="th-sort-rel" data-sort="qtd" data-context="Fornecedores" style="text-align:center;">Entregas${col==='qtd'?(dir==='desc'?' ▼':' ▲'):''}</th>
                        <th class="th-sort-rel" data-sort="percentual" data-context="Fornecedores" style="text-align:center;">Pontualidade Real${col==='percentual'?(dir==='desc'?' ▼':' ▲'):''}</th>
                    </tr>
                </thead>
                <tbody>
                    ${dados.map(item => `
                        <tr style="border-bottom:1px solid #222;">
                            <td style="color:white; padding:8px;">${item.nome}</td>
                            <td style="text-align:center;">${item.qtd}</td>
                            <td style="text-align:center; font-weight:bold; color:${parseFloat(item.percentual)>=85?'#39FF14':'#FF3131'};">${item.percentual}%</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`;
    };
    window.renderTabelaFornecedores();
}

// ============================================================================
// FUNÇÕES AUXILIARES (ORDENAÇÃO E GRÁFICOS MISTOS)
// ============================================================================
window.toggleBIOrder = function(colunaClicada, tabContexto) {
    if (window.currentSortConfig.coluna === colunaClicada) {
        window.currentSortConfig.direcao = window.currentSortConfig.direcao === 'desc' ? 'asc' : 'desc';
    } else {
        window.currentSortConfig.coluna = colunaClicada;
        window.currentSortConfig.direcao = 'desc';
    }

    if (tabContexto === 'OTD') window.renderTabelaOfensoresOTD();
    if (tabContexto === 'Efetividade') window.renderTabelaEfetividade();
    if (tabContexto === 'LeadTimes') window.renderTabelaLeadTimes();
    if (tabContexto === 'Financeiro') window.renderTabelaFinanceiro();
    if (tabContexto === 'Anomalias') window.renderTabelaAnomalias();
    if (tabContexto === 'Transportadoras') window.renderTabelaTransportadoras();
    if (tabContexto === 'Fornecedores') window.renderTabelaFornecedores();
}

window.renderGraficoMisto = function(canvasId, labels, bars1, bars2, lines, lblB1, lblB2, lblLine) {
    let ctx = document.getElementById(canvasId);
    if (!ctx) return;
    if (window['chart_' + canvasId]) window['chart_' + canvasId].destroy();

    let colorB2 = lblB2 === 'Anomalias' ? 'rgba(255, 130, 0, 0.7)' : 'rgba(255, 49, 49, 0.7)';

    window['chart_' + canvasId] = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                { type: 'line', label: lblLine, data: lines, borderColor: '#00D4FF', borderWidth: 2, yAxisID: 'y_pct', tension: 0.3 },
                { type: 'bar', label: lblB1, data: bars1, backgroundColor: 'rgba(57, 255, 20, 0.7)', stacked: true, yAxisID: 'y_abs' },
                { type: 'bar', label: lblB2, data: bars2, backgroundColor: colorB2, stacked: true, yAxisID: 'y_abs' }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            // A MÁGICA RECUPERADA: Evento onClick para chamar o Modal!
            onClick: (e, activeElements) => {
                if(activeElements.length > 0) {
                    let dataIndex = activeElements[0].index;
                    let diaClicado = labels[dataIndex];
                    if(typeof window.abrirDetalhesDiaDash === 'function') {
                        window.abrirDetalhesDiaDash(canvasId, diaClicado);
                    }
                }
            },
            onHover: (e, activeElements) => {
                e.native.target.style.cursor = activeElements.length > 0 ? 'pointer' : 'default';
            },
            scales: {
                x: { stacked: true },
                y_abs: { type: 'linear', display: true, position: 'left', stacked: true },
                y_pct: { type: 'linear', display: true, position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false } }
            },
            plugins: { legend: { labels: { color: '#aaa' } } }
        }
    });
}

// ============================================================================
// EXPORTADOR UNIVERSAL PARA CSV PT-BR (MANTIDO INTACTO)
// ============================================================================
window.exportarColecaoParaCSV = async function(nomeColecao) {
    try {
        if(typeof notify === 'function') notify(`A iniciar exportação de ${nomeColecao}...`, "info");
        else console.log(`A iniciar exportação de ${nomeColecao}...`);

        const snapshot = await db.collection(nomeColecao).get();
        if (snapshot.empty) {
            if(typeof notify === 'function') notify("Coleção vazia ou não encontrada.", "error");
            return;
        }

        const documentos = snapshot.docs.map(doc => ({ ID_FIREBASE: doc.id, ...doc.data() }));
        let chavesUnicas = new Set();
        documentos.forEach(doc => Object.keys(doc).forEach(key => chavesUnicas.add(key)));
        const colunas = Array.from(chavesUnicas);

        let csvContent = colunas.join(";") + "\n";
        documentos.forEach(doc => {
            const linha = colunas.map(coluna => {
                let valor = doc[coluna];
                if (valor === undefined || valor === null) valor = "";
                else if (typeof valor === 'object') valor = JSON.stringify(valor);
                else valor = String(valor);

                valor = valor.replace(/\r?\n|\r/g, " ");
                valor = valor.replace(/"/g, '""'); 
                return `"${valor}"`;
            });
            csvContent += linha.join(";") + "\n";
        });

        const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const dataAtual = new Date().toISOString().split('T')[0];
        link.setAttribute("href", url);
        link.setAttribute("download", `Exportacao_${nomeColecao}_${dataAtual}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        if(typeof notify === 'function') notify("Exportação concluída com sucesso!", "success");
    } catch (error) {
        console.error("Erro ao exportar:", error);
    }
}